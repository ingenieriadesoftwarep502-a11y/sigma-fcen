"""Read-side queries of the administrative metrics (FASE-09, HU-10, RF-090 to RF-092).

ADR-013, confirmed 2026-12-02. A session or reservation is in scope by its slot: the subject,
the term and the local start day. Compliance (M6) always covers the whole term (RN-010.5).
Every figure is a database aggregate, and the number of queries is fixed whatever the data
size (RNF-PER-002). Nothing here writes (RN-010.3).
"""

from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any

from django.conf import settings
from django.db.models import (
    Avg,
    Count,
    DurationField,
    Exists,
    ExpressionWrapper,
    F,
    FloatField,
    IntegerField,
    OuterRef,
    Q,
    QuerySet,
    Subquery,
    Sum,
    Value,
)
from django.db.models.functions import Coalesce, ExtractHour, ExtractIsoWeekDay
from django.utils import timezone

from apps.academics.models import AcademicTerm, MonitorAssignment, Subject
from apps.accounts.models import User
from apps.analytics.domain.metrics import (
    MINUTES_PER_HOUR,
    ComplianceStatus,
    attendance_rate,
    compliance,
    local_weekday,
    percentage,
    term_progress,
)
from apps.analytics.domain.rules import local_day_bounds
from apps.availability.domain.rules import LOCAL_TZ, SlotStatus
from apps.availability.models import AvailabilitySlot
from apps.evaluations.domain.rules import published_average
from apps.evaluations.models import Evaluation
from apps.reservations.domain.rules import ReservationStatus
from apps.reservations.models import Reservation
from apps.tutoring_sessions.domain.rules import AttendanceStatus
from apps.tutoring_sessions.models import SessionAttendance, TutoringSession

ATTENDED = AttendanceStatus.ATTENDED.value
CANCELLED = ReservationStatus.CANCELLED.value
CONFIRMED = ReservationStatus.CONFIRMED.value
COMPLETED = ReservationStatus.COMPLETED.value
NO_SHOW = ReservationStatus.NO_SHOW.value
SLOT_CANCELLED = SlotStatus.CANCELLED.value


# --- Scope -----------------------------------------------------------------------------------


@dataclass(frozen=True)
class MetricsScope:
    """What one request covers. Without a term there is nothing to read: every figure is 0."""

    term: AcademicTerm | None
    subject: Subject | None = None
    date_from: date | None = None
    date_to: date | None = None
    today: date = field(default_factory=lambda: timezone.localdate(timezone=LOCAL_TZ))

    @property
    def progress(self) -> float:
        if self.term is None:
            return 0.0
        return term_progress(self.term.start_date, self.term.end_date, self.today)

    def slots(self, prefix: str = "") -> Q:
        """The slots in scope, seen from a model that reaches them through `prefix`."""
        start, end = local_day_bounds(self.date_from, self.date_to)
        condition = Q(**{f"{prefix}term": self.term})
        if self.subject is not None:
            condition &= Q(**{f"{prefix}subject": self.subject})
        if start is not None:
            condition &= Q(**{f"{prefix}starts_at__gte": start})
        if end is not None:
            condition &= Q(**{f"{prefix}starts_at__lt": end})
        return condition


def _sessions(scope: MetricsScope) -> QuerySet[TutoringSession]:
    if scope.term is None:
        return TutoringSession.objects.none()
    return TutoringSession.objects.filter(scope.slots("slot__"))


def _reservations(scope: MetricsScope) -> QuerySet[Reservation]:
    if scope.term is None:
        return Reservation.objects.none()
    return Reservation.objects.filter(scope.slots("slot__"))


def _attendances(scope: MetricsScope) -> QuerySet[SessionAttendance]:
    if scope.term is None:
        return SessionAttendance.objects.none()
    return SessionAttendance.objects.filter(scope.slots("session__slot__"), attendance=ATTENDED)


def _assignments(scope: MetricsScope) -> QuerySet[MonitorAssignment]:
    if scope.term is None:
        return MonitorAssignment.objects.none()
    assignments = MonitorAssignment.objects.filter(term=scope.term)
    if scope.subject is not None:
        assignments = assignments.filter(subject=scope.subject)
    return assignments


def _status_counts() -> dict[str, Any]:
    """M3 breakdown: demand is every reservation that was not cancelled in time."""
    return {
        "demand": Count("pk", filter=~Q(status=CANCELLED)),
        "confirmed": Count("pk", filter=Q(status=CONFIRMED)),
        "completed": Count("pk", filter=Q(status=COMPLETED)),
        "no_show": Count("pk", filter=Q(status=NO_SHOW)),
        "cancelled": Count("pk", filter=Q(status=CANCELLED)),
    }


# --- Ratings (M5) ----------------------------------------------------------------------------


@dataclass(frozen=True)
class Rating:
    average: float | None
    count: int

    @property
    def sufficient(self) -> bool:
        return self.average is not None


def _rating(average: float | None, count: int) -> Rating:
    rounded = round(average, 2) if average is not None else None
    minimum = settings.EVALUATION_MIN_TO_PUBLISH
    return Rating(average=published_average(rounded, count, minimum=minimum), count=count)


# --- Compliance per monitor (M6) -------------------------------------------------------------


@dataclass(frozen=True)
class MonitorCompliance:
    assignment: MonitorAssignment
    committed_hours: int
    fulfilled_minutes: int
    fulfilled_hours: float
    remaining_hours: float
    expected_hours: float
    scheduled_hours: float
    compliance_pct: float
    status: ComplianceStatus
    session_count: int
    students_attended: int
    unrecorded_slots: int
    rating: Rating


def _correlated(rows: QuerySet[Any], group_by: str, aggregate: Any, output: Any) -> Subquery:
    """One aggregate over the rows correlated to the outer assignment."""
    total = rows.order_by().values(group_by).annotate(total=aggregate).values("total")
    return Subquery(total, output_field=output)


def _same_assignment(prefix: str) -> dict[str, Any]:
    return {
        f"{prefix}monitor_id": OuterRef("monitor_id"),
        f"{prefix}subject_id": OuterRef("subject_id"),
        f"{prefix}term_id": OuterRef("term_id"),
    }


def _annotated_assignments(
    scope: MetricsScope, now: datetime, monitor: User | None = None
) -> QuerySet[MonitorAssignment]:
    sessions = TutoringSession.objects.filter(**_same_assignment("slot__"))
    attended = SessionAttendance.objects.filter(
        attendance=ATTENDED, **_same_assignment("session__slot__")
    )
    evaluations = Evaluation.objects.filter(**_same_assignment("session__slot__"))
    own_slots = AvailabilitySlot.objects.filter(**_same_assignment("")).exclude(
        status=SLOT_CANCELLED
    )
    length = ExpressionWrapper(F("ends_at") - F("starts_at"), output_field=DurationField())
    live_seat = Reservation.objects.filter(slot=OuterRef("pk"), status=CONFIRMED)
    unrecorded = own_slots.filter(ends_at__lte=now, tutoring_session__isnull=True).filter(
        Exists(live_seat)
    )
    integer, duration = IntegerField(), DurationField()
    assignments = _assignments(scope)
    if monitor is not None:
        assignments = assignments.filter(monitor=monitor)
    return assignments.select_related("monitor", "subject", "term").annotate(
        fulfilled_minutes=Coalesce(
            _correlated(sessions, "slot__term_id", Sum("duration_minutes"), integer), 0
        ),
        session_count=Coalesce(_correlated(sessions, "slot__term_id", Count("pk"), integer), 0),
        students_attended=Coalesce(
            _correlated(
                attended,
                "session__slot__term_id",
                Count("reservation__student_id", distinct=True),
                integer,
            ),
            0,
        ),
        scheduled=Coalesce(
            _correlated(own_slots.filter(starts_at__gt=now), "term_id", Sum(length), duration),
            Value(timedelta(0)),
        ),
        unrecorded_slots=Coalesce(_correlated(unrecorded, "term_id", Count("pk"), integer), 0),
        rating_average=_correlated(
            evaluations, "session__slot__term_id", Avg("rating"), FloatField()
        ),
        rating_count=Coalesce(
            _correlated(evaluations, "session__slot__term_id", Count("pk"), integer), 0
        ),
    )


def _full_name(assignment: MonitorAssignment) -> str:
    monitor = assignment.monitor
    return f"{monitor.first_name} {monitor.last_name}".strip()


def monitor_compliance(
    scope: MetricsScope,
    *,
    status: ComplianceStatus | None = None,
    now: datetime | None = None,
    monitor: User | None = None,
) -> list[MonitorCompliance]:
    """M6 for every assignment of the term (and subject), lowest compliance first.

    With `monitor`, only that monitor's assignments (RF-093): the same formula they and the
    administrator read, so both always see the same figures.
    """
    now = now or timezone.now()
    progress = scope.progress
    rows = []
    for assignment in _annotated_assignments(scope, now, monitor):
        figures: Any = assignment
        result = compliance(
            committed_hours=assignment.committed_hours,
            fulfilled_minutes=figures.fulfilled_minutes,
            progress=progress,
        )
        rows.append(
            MonitorCompliance(
                assignment=assignment,
                committed_hours=result.committed_hours,
                fulfilled_minutes=figures.fulfilled_minutes,
                fulfilled_hours=result.fulfilled_hours,
                remaining_hours=result.remaining_hours,
                expected_hours=result.expected_hours,
                scheduled_hours=round(figures.scheduled / timedelta(hours=1), 2),
                compliance_pct=result.compliance_pct,
                status=result.status,
                session_count=figures.session_count,
                students_attended=figures.students_attended,
                unrecorded_slots=figures.unrecorded_slots,
                rating=_rating(figures.rating_average, figures.rating_count),
            )
        )
    if status is not None:
        rows = [row for row in rows if row.status is status]
    return sorted(
        rows,
        key=lambda row: (
            row.compliance_pct,
            row.assignment.subject.name,
            _full_name(row.assignment),
            row.assignment.pk,
        ),
    )


@dataclass(frozen=True)
class HoursSummary:
    committed: int
    fulfilled: float
    remaining: float
    expected: float
    scheduled: float
    compliance_pct: float
    unrecorded_slots: int
    monitors: dict[str, int]


def hours_summary(rows: Iterable[MonitorCompliance], progress: float) -> HoursSummary:
    """Totals of M6. Remaining hours add each monitor's gap, so no one hides another's."""
    rows = list(rows)
    committed = sum(row.committed_hours for row in rows)
    fulfilled_minutes = sum(row.fulfilled_minutes for row in rows)
    remaining_minutes = sum(
        max(row.committed_hours * MINUTES_PER_HOUR - row.fulfilled_minutes, 0) for row in rows
    )
    return HoursSummary(
        committed=committed,
        fulfilled=round(fulfilled_minutes / MINUTES_PER_HOUR, 2),
        remaining=round(remaining_minutes / MINUTES_PER_HOUR, 2),
        expected=round(committed * progress, 2),
        scheduled=round(sum(row.scheduled_hours for row in rows), 2),
        compliance_pct=percentage(fulfilled_minutes, committed * MINUTES_PER_HOUR),
        unrecorded_slots=sum(row.unrecorded_slots for row in rows),
        monitors={
            "total": len(rows),
            "completed": sum(row.status is ComplianceStatus.COMPLETED for row in rows),
            "on_track": sum(row.status is ComplianceStatus.ON_TRACK for row in rows),
            "behind": sum(row.status is ComplianceStatus.BEHIND for row in rows),
        },
    )


# --- Dashboard (M1 to M5) --------------------------------------------------------------------


def sessions_held(scope: MetricsScope) -> dict[str, int]:
    """M1: every recorded session, split by whether anybody attended."""
    attended = SessionAttendance.objects.filter(session=OuterRef("pk"), attendance=ATTENDED)
    totals = (
        _sessions(scope)
        .annotate(has_attended=Exists(attended))
        .aggregate(total=Count("pk"), with_attendance=Count("pk", filter=Q(has_attended=True)))
    )
    total, with_attendance = totals["total"] or 0, totals["with_attendance"] or 0
    return {
        "total": total,
        "with_attendance": with_attendance,
        "only_no_show": total - with_attendance,
    }


def students_attended(scope: MetricsScope) -> int:
    """M2: distinct students with at least one ATTENDED mark."""
    totals = _attendances(scope).aggregate(total=Count("reservation__student_id", distinct=True))
    return int(totals["total"] or 0)


def reservation_breakdown(scope: MetricsScope) -> dict[str, Any]:
    """M3 overall, with the attendance rate of the closed reservations."""
    totals = {
        key: value or 0 for key, value in _reservations(scope).aggregate(**_status_counts()).items()
    }
    totals["attendance_rate"] = attendance_rate(
        completed=totals["completed"], no_show=totals["no_show"]
    )
    return totals


def overall_rating(scope: MetricsScope) -> Rating:
    """M5 over the sessions in scope."""
    if scope.term is None:
        return _rating(None, 0)
    totals = Evaluation.objects.filter(scope.slots("session__slot__")).aggregate(
        average=Avg("rating"), count=Count("pk")
    )
    return _rating(totals["average"], totals["count"] or 0)


def demand_by_subject(scope: MetricsScope) -> list[dict[str, Any]]:
    """M3 per subject, plus the sessions, students and monitors that answered it.

    Subjects with monitors assigned but no demand are listed too: they show idle capacity.
    """
    by_subject = (
        _reservations(scope).order_by().values("slot__subject_id").annotate(**_status_counts())
    )
    reservations: dict[int, dict[str, Any]] = {}
    for row in by_subject:
        counts: dict[str, Any] = dict(row)
        reservations[counts.pop("slot__subject_id")] = counts
    sessions = dict(
        _sessions(scope)
        .order_by()
        .values("slot__subject_id")
        .annotate(total=Count("pk"))
        .values_list("slot__subject_id", "total")
    )
    students = dict(
        _attendances(scope)
        .order_by()
        .values("session__slot__subject_id")
        .annotate(total=Count("reservation__student_id", distinct=True))
        .values_list("session__slot__subject_id", "total")
    )
    monitors = dict(
        _assignments(scope)
        .order_by()
        .values("subject_id")
        .annotate(total=Count("pk"))
        .values_list("subject_id", "total")
    )
    keys = set(reservations) | set(sessions) | set(monitors)
    empty = {"demand": 0, "confirmed": 0, "completed": 0, "no_show": 0, "cancelled": 0}
    subjects = Subject.objects.filter(pk__in=keys) if keys else Subject.objects.none()
    rows = [
        {
            "subject": subject,
            **reservations.get(subject.pk, empty),
            "sessions": sessions.get(subject.pk, 0),
            "students_attended": students.get(subject.pk, 0),
            "monitors": monitors.get(subject.pk, 0),
        }
        for subject in subjects
    ]
    return sorted(rows, key=lambda row: (-row["demand"], row["subject"].name, row["subject"].code))


def peak_hours(scope: MetricsScope) -> list[dict[str, int]]:
    """M4: demand by local weekday (Monday = 0) and start hour, busiest first."""
    starts = "slot__starts_at"
    rows = (
        _reservations(scope)
        .exclude(status=CANCELLED)
        .annotate(
            iso_weekday=ExtractIsoWeekDay(starts, tzinfo=LOCAL_TZ),
            hour=ExtractHour(starts, tzinfo=LOCAL_TZ),
        )
        .order_by()
        .values("iso_weekday", "hour")
        .annotate(demand=Count("pk"))
        .order_by("-demand", "iso_weekday", "hour")
    )
    return [
        {"weekday": local_weekday(row["iso_weekday"]), "hour": row["hour"], "demand": row["demand"]}
        for row in rows
    ]


@dataclass(frozen=True)
class Dashboard:
    scope: MetricsScope
    sessions: dict[str, int]
    students_attended: int
    reservations: dict[str, Any]
    rating: Rating
    hours: HoursSummary
    demand_by_subject: list[dict[str, Any]]
    peak_hours: list[dict[str, int]]
    compliance: list[MonitorCompliance]


def dashboard(scope: MetricsScope) -> Dashboard:
    """The six metrics of ADR-013 for one scope."""
    rows = monitor_compliance(scope)
    return Dashboard(
        scope=scope,
        sessions=sessions_held(scope),
        students_attended=students_attended(scope),
        reservations=reservation_breakdown(scope),
        rating=overall_rating(scope),
        hours=hours_summary(rows, scope.progress),
        demand_by_subject=demand_by_subject(scope),
        peak_hours=peak_hours(scope),
        compliance=rows,
    )
