"""Administrative metrics HTTP API (FASE-09, HU-10, RF-090 to RF-092, CA-HU10-1 to CA-HU10-5).

ADR-013, confirmed 2026-12-02. Every figure asserted here is computed by hand from the
scenario in `world`; the comments show the arithmetic so anyone can audit it.
"""

import io
from datetime import date, datetime, time, timedelta
from typing import Any

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from openpyxl import load_workbook

from apps.academics.models import AcademicTerm, MonitorAssignment, Subject
from apps.accounts.models import Role, User
from apps.availability.domain.rules import LOCAL_TZ
from apps.availability.models import AvailabilitySlot
from apps.reservations.domain.rules import ReservationStatus
from apps.tutoring_sessions.domain.rules import AttendanceStatus
from apps.tutoring_sessions.models import TutoringSession
from tests.availability_data import SLOT_START, make_slot
from tests.catalog_data import client_for, make_assignment, make_subject, make_term, make_user
from tests.evaluation_data import attend, make_evaluation
from tests.reservation_data import make_reservation, make_student
from tests.session_data import make_session, make_started_slot

pytestmark = pytest.mark.django_db

BASE = "/api/v1/analytics"
DASHBOARD_URL = f"{BASE}/dashboard/"
COMPLIANCE_URL = f"{BASE}/compliance/"
EXPORT_URL = f"{BASE}/export/"
URLS = [DASHBOARD_URL, COMPLIANCE_URL, EXPORT_URL]

ATTENDED, MISSED = AttendanceStatus.ATTENDED, AttendanceStatus.NO_SHOW


def named(email: str, role: str, first: str, last: str) -> User:
    return make_user(email, role, first_name=first, last_name=last)


def held(
    monitor: User,
    subject: Subject,
    term: AcademicTerm,
    hours_ago: int,
    attendees: list[tuple[User, AttendanceStatus]],
    *,
    minutes: int = 60,
) -> TutoringSession:
    """A recorded session lasting `minutes`, with the attendance of each student."""
    slot = make_started_slot(monitor, subject, term, hours_ago, capacity=5)
    session = make_session(slot, duration_minutes=minutes)
    for student, attendance in attendees:
        attend(session, make_reservation(slot, student), attendance)
    return session


@pytest.fixture
def world() -> dict[str, Any]:
    """The current term is 100 days long and today is its 30th day: progress 0.3.

    | Monitor | Subject  | Committed | Recorded                  | Status    |
    |---------|----------|-----------|---------------------------|-----------|
    | Sofía   | Cálculo  | 10 h      | 60 + 45 + 60 = 165 min    | BEHIND    |
    | Juan    | Álgebra  | 2 h       | 60 min                    | ON_TRACK  |
    | Pablo   | Física   | 1 h       | 60 min                    | COMPLETED |
    | Rosa    | Química  | 6 h       | nothing                   | BEHIND    |
    """
    today = timezone.localdate(timezone=LOCAL_TZ)
    term = make_term("2026-2", today - timedelta(days=29), today + timedelta(days=70))
    previous = make_term("2026-1", today - timedelta(days=200), today - timedelta(days=100))
    calculo = make_subject("1000004", "Cálculo Diferencial")
    algebra = make_subject("1000003", "Álgebra Lineal")
    fisica = make_subject("1000019", "Física Mecánica")
    quimica = make_subject("1000024", "Química General")

    admin = named("admin@unal.edu.co", Role.Code.ADMIN, "Ada", "Admin")
    sofia = named("sofia.diaz@unal.edu.co", Role.Code.MONITOR, "Sofía", "Díaz")
    juan = named("juan.ruiz@unal.edu.co", Role.Code.MONITOR, "Juan", "Ruiz")
    pablo = named("pablo.leon@unal.edu.co", Role.Code.MONITOR, "Pablo", "León")
    rosa = named("rosa.mejia@unal.edu.co", Role.Code.MONITOR, "Rosa", "Mejía")
    make_assignment(sofia, calculo, term, committed_hours=10)
    make_assignment(juan, algebra, term, committed_hours=2)
    make_assignment(pablo, fisica, term, committed_hours=1)
    make_assignment(rosa, quimica, term, committed_hours=6)
    make_assignment(juan, fisica, previous, committed_hours=3)

    ana = make_student("ana.perez@unal.edu.co", first_name="Ana", last_name="Pérez")
    luis = make_student("luis.gomez@unal.edu.co", first_name="Luis", last_name="Gómez")
    marta = make_student("marta.rios@unal.edu.co", first_name="Marta", last_name="Ríos")
    carlos = make_student("carlos.vega@unal.edu.co", first_name="Carlos", last_name="Vega")

    s1 = held(sofia, calculo, term, 2, [(ana, ATTENDED), (luis, ATTENDED)])
    held(sofia, calculo, term, 26, [(ana, ATTENDED), (marta, MISSED)], minutes=45)
    held(sofia, calculo, term, 50, [(marta, MISSED)])  # only no-show, still 60 min fulfilled
    s4 = held(juan, algebra, term, 3, [(carlos, ATTENDED)])
    held(pablo, fisica, term, 4, [(carlos, ATTENDED)])
    make_evaluation(s1, ana, rating=5)
    make_evaluation(s1, luis, rating=4)
    make_evaluation(s4, carlos, rating=3)  # Juan has one evaluation: not enough data

    # A future Cálculo slot: one live seat (demand) and one cancelled in time (not demand).
    upcoming = make_slot(sofia, calculo, term, capacity=5)
    make_reservation(upcoming, luis)
    make_reservation(upcoming, carlos, status=ReservationStatus.CANCELLED.value)
    # An Álgebra slot that ended 4 h ago with a live reservation and no session recorded.
    unrecorded = make_started_slot(juan, algebra, term, 5)
    make_reservation(unrecorded, carlos)

    # A previous-term session that no current figure may count.
    held(juan, fisica, previous, 24 * 120, [(ana, ATTENDED)])

    return {
        "term": term,
        "previous": previous,
        "calculo": calculo,
        "algebra": algebra,
        "fisica": fisica,
        "quimica": quimica,
        "admin": admin,
        "sofia": sofia,
        "juan": juan,
        "ana": ana,
    }


def get(user: User, url: str, params: dict[str, Any] | None = None) -> Any:
    return client_for(user).get(url, params or {})


def ok(response: Any) -> Any:
    assert response.status_code == 200, response.content
    return response.json()


# --- CA-HU10-4 · administrators only (T-09.2) ---------------------------------------------


@pytest.mark.parametrize("url", URLS)
def test_rnf_sec_metrics_require_authentication(world: dict[str, Any], url: str) -> None:
    from rest_framework.test import APIClient

    assert APIClient().get(url).status_code == 401


@pytest.mark.parametrize("url", URLS)
@pytest.mark.parametrize("role", [Role.Code.STUDENT, Role.Code.MONITOR, Role.Code.TEACHER])
def test_ca_hu10_4_non_admin_roles_get_403(world: dict[str, Any], url: str, role: str) -> None:
    user = make_user(f"{role.lower()}.x@unal.edu.co", role)

    assert get(user, url).status_code == 403


@pytest.mark.parametrize("url", [DASHBOARD_URL, COMPLIANCE_URL])
def test_rn_010_3_metrics_are_read_only(world: dict[str, Any], url: str) -> None:
    assert client_for(world["admin"]).post(url, {}).status_code == 405


# --- CA-HU10-1 · the six metrics with known data (T-09.3, T-09.4, T-09.7, T-09.11, T-09.13) --


def test_ca_hu10_1_dashboard_defaults_to_the_current_term(world: dict[str, Any]) -> None:
    body = ok(get(world["admin"], DASHBOARD_URL))

    assert body["term"]["code"] == "2026-2"
    assert body["term"]["progress"] == 0.3
    assert body["subject"] is None


def test_t_09_3_sessions_held_count_every_recorded_session(world: dict[str, Any]) -> None:
    body = ok(get(world["admin"], DASHBOARD_URL))

    # 5 sessions this term: 4 with someone attending, 1 where the only student missed.
    assert body["sessions"] == {"total": 5, "with_attendance": 4, "only_no_show": 1}


def test_t_09_4_students_attended_are_distinct(world: dict[str, Any]) -> None:
    body = ok(get(world["admin"], DASHBOARD_URL))

    # Ana (2 sessions), Luis, Carlos (2 sessions); Marta never attended → 3, not 6.
    assert body["students_attended"] == 3


def test_m3_reservation_breakdown_and_demand(world: dict[str, Any]) -> None:
    body = ok(get(world["admin"], DASHBOARD_URL))

    # COMPLETED: Anax2, Luis, Carlosx2 = 5 · NO_SHOW: Martax2 = 2 · CONFIRMED: Luis (future),
    # Carlos (unrecorded) = 2 · CANCELLED: 1, not demand → demand 5 + 2 + 2 = 9.
    assert body["reservations"] == {
        "demand": 9,
        "confirmed": 2,
        "completed": 5,
        "no_show": 2,
        "cancelled": 1,
        "attendance_rate": 71.4,  # 5 / (5 + 2)
    }


def test_t_09_11_overall_rating(world: dict[str, Any]) -> None:
    body = ok(get(world["admin"], DASHBOARD_URL))

    # (5 + 4 + 3) / 3 = 4.0
    assert body["rating"] == {"average": 4.0, "count": 3, "sufficient": True}


def test_t_09_13_hours_summary(world: dict[str, Any]) -> None:
    body = ok(get(world["admin"], DASHBOARD_URL))

    assert body["hours"] == {
        "committed": 19,  # 10 + 2 + 1 + 6
        "fulfilled": 4.75,  # 2.75 + 1 + 1 + 0
        "remaining": 14.25,  # 7.25 + 1 + 0 + 6: an over-achiever never hides another's gap
        "expected": 5.7,  # 0.3 x 19
        "scheduled": 1.0,  # Sofía's future slot
        "compliance_pct": 25.0,  # 4.75 / 19
        "unrecorded_slots": 1,
        "monitors": {"total": 4, "completed": 1, "on_track": 1, "behind": 2},
    }


def test_t_09_7_demand_by_subject(world: dict[str, Any]) -> None:
    body = ok(get(world["admin"], DASHBOARD_URL))

    rows = {row["subject"]["code"]: row for row in body["demand_by_subject"]}
    assert [row["subject"]["code"] for row in body["demand_by_subject"]] == [
        "1000004",  # 6
        "1000003",  # 2
        "1000019",  # 1
        "1000024",  # 0: monitors assigned but nobody asked for them
    ]
    assert rows["1000004"] == {
        "subject": {"id": world["calculo"].pk, "code": "1000004", "name": "Cálculo Diferencial"},
        "demand": 6,
        "confirmed": 1,
        "completed": 3,
        "no_show": 2,
        "cancelled": 1,
        "sessions": 3,
        "students_attended": 2,
        "monitors": 1,
    }
    assert rows["1000024"]["demand"] == 0
    assert rows["1000024"]["monitors"] == 1


def test_t_09_13_compliance_per_monitor(world: dict[str, Any]) -> None:
    rows = ok(get(world["admin"], COMPLIANCE_URL))

    # Lowest compliance first: who needs attention comes on top.
    assert [(r["monitor"]["full_name"], r["compliance_pct"]) for r in rows] == [
        ("Rosa Mejía", 0.0),
        ("Sofía Díaz", 27.5),
        ("Juan Ruiz", 50.0),
        ("Pablo León", 100.0),
    ]
    sofia = rows[1]
    assert sofia == {
        "monitor": {
            "id": str(world["sofia"].pk),
            "full_name": "Sofía Díaz",
            "email": "sofia.diaz@unal.edu.co",
        },
        "subject": {"id": world["calculo"].pk, "code": "1000004", "name": "Cálculo Diferencial"},
        "term": "2026-2",
        "committed_hours": 10,
        "fulfilled_hours": 2.75,  # 165 min
        "remaining_hours": 7.25,
        "expected_hours": 3.0,  # 0.3 x 10
        "scheduled_hours": 1.0,
        "compliance_pct": 27.5,
        "status": "BEHIND",
        "session_count": 3,
        "students_attended": 2,
        "unrecorded_slots": 0,
        "rating": {"average": 4.5, "count": 2, "sufficient": True},
    }
    juan = rows[2]
    assert (juan["status"], juan["remaining_hours"], juan["unrecorded_slots"]) == (
        "ON_TRACK",
        1.0,
        1,
    )
    assert rows[3]["status"] == "COMPLETED"


def test_ca_hu10_5_rating_below_minimum_is_not_enough_data(world: dict[str, Any]) -> None:
    rows = ok(get(world["admin"], COMPLIANCE_URL))

    by_name = {row["monitor"]["full_name"]: row for row in rows}
    assert by_name["Juan Ruiz"]["rating"] == {"average": None, "count": 1, "sufficient": False}
    assert by_name["Pablo León"]["rating"] == {"average": None, "count": 0, "sufficient": False}


def test_compliance_filters_by_status(world: dict[str, Any]) -> None:
    rows = ok(get(world["admin"], COMPLIANCE_URL, {"status": "BEHIND"}))

    assert [row["monitor"]["full_name"] for row in rows] == ["Rosa Mejía", "Sofía Díaz"]


def test_a_previous_term_is_read_on_request(world: dict[str, Any]) -> None:
    rows = ok(get(world["admin"], COMPLIANCE_URL, {"term": "2026-1"}))

    assert [(r["monitor"]["full_name"], r["fulfilled_hours"], r["status"]) for r in rows] == [
        ("Juan Ruiz", 1.0, "BEHIND")  # the term is over: 3 h expected, 1 h recorded
    ]


# --- CA-HU10-2 · subject filter (T-09.9) --------------------------------------------------


def test_ca_hu10_2_every_metric_is_recomputed_for_the_subject(world: dict[str, Any]) -> None:
    body = ok(get(world["admin"], DASHBOARD_URL, {"subject": world["calculo"].pk}))

    assert body["subject"]["code"] == "1000004"
    assert body["sessions"] == {"total": 3, "with_attendance": 2, "only_no_show": 1}
    assert body["students_attended"] == 2
    assert body["reservations"]["demand"] == 6
    assert body["rating"] == {"average": 4.5, "count": 2, "sufficient": True}
    assert body["hours"]["committed"] == 10
    assert body["hours"]["fulfilled"] == 2.75
    assert [row["subject"]["code"] for row in body["demand_by_subject"]] == ["1000004"]
    rows = ok(get(world["admin"], COMPLIANCE_URL, {"subject": world["calculo"].pk}))
    assert [row["monitor"]["full_name"] for row in rows] == ["Sofía Díaz"]


# --- CA-HU10-3 · a period without data (T-09.5) -------------------------------------------


def test_ca_hu10_3_empty_period_returns_explicit_zeros(world: dict[str, Any]) -> None:
    make_term("2025-2", date(2025, 8, 4), date(2025, 12, 5))

    body = ok(get(world["admin"], DASHBOARD_URL, {"term": "2025-2"}))

    assert body["sessions"] == {"total": 0, "with_attendance": 0, "only_no_show": 0}
    assert body["students_attended"] == 0
    assert body["reservations"] == {
        "demand": 0,
        "confirmed": 0,
        "completed": 0,
        "no_show": 0,
        "cancelled": 0,
        "attendance_rate": 0.0,
    }
    assert body["rating"] == {"average": None, "count": 0, "sufficient": False}
    assert body["hours"]["committed"] == 0
    assert body["hours"]["compliance_pct"] == 0.0
    assert body["demand_by_subject"] == []
    assert body["peak_hours"] == []
    assert ok(get(world["admin"], COMPLIANCE_URL, {"term": "2025-2"})) == []


def test_ca_hu10_3_no_term_at_all_answers_zeros() -> None:
    admin = make_user("admin@unal.edu.co", Role.Code.ADMIN)

    body = ok(get(admin, DASHBOARD_URL))

    assert body["term"] is None
    assert body["sessions"]["total"] == 0
    assert body["hours"]["committed"] == 0


# --- Date range and peak hours with fixed dates (T-09.1, T-09.8) --------------------------


def at(day: date, hour: int) -> datetime:
    return datetime.combine(day, time(hour, 0), tzinfo=LOCAL_TZ)


@pytest.fixture
def fixed() -> dict[str, Any]:
    """A past term with slots on known local days and hours (Bogotá).

    Mon 2026-02-02 10:00 · 2 live seats · Wed 2026-02-04 14:00 · 1 live seat
    Mon 2026-02-09 10:00 · 1 live + 1 cancelled · Fri 2026-02-20 08:00 · 1 live seat
    """
    term = make_term("2026-1", date(2026, 2, 2), date(2026, 6, 5))
    subject = make_subject()
    monitor = make_user("m@unal.edu.co", Role.Code.MONITOR, first_name="Mía", last_name="Paz")
    make_assignment(monitor, subject, term, committed_hours=4)
    students = [make_student(f"s{n}@unal.edu.co") for n in range(3)]

    def slot(starts: datetime, *seats: User, cancelled: User | None = None) -> AvailabilitySlot:
        made = make_slot(monitor, subject, term, starts_at=starts, capacity=5)
        session = make_session(made)
        for student in seats:
            attend(session, make_reservation(made, student))
        if cancelled is not None:
            make_reservation(made, cancelled, status=ReservationStatus.CANCELLED.value)
        return made

    slot(at(date(2026, 2, 2), 10), students[0], students[1])
    slot(at(date(2026, 2, 4), 14), students[2])
    slot(at(date(2026, 2, 9), 10), students[0], cancelled=students[1])
    slot(at(date(2026, 2, 20), 8), students[1])
    admin = make_user("admin@unal.edu.co", Role.Code.ADMIN)
    return {"term": term, "admin": admin}


def test_t_09_8_peak_hours_group_by_local_weekday_and_hour(fixed: dict[str, Any]) -> None:
    body = ok(get(fixed["admin"], DASHBOARD_URL, {"term": "2026-1"}))

    # Mondays 10:00 → 2 + 1 = 3 (the cancelled seat does not count); then by weekday and hour.
    assert body["peak_hours"] == [
        {"weekday": 0, "hour": 10, "demand": 3},
        {"weekday": 2, "hour": 14, "demand": 1},
        {"weekday": 4, "hour": 8, "demand": 1},
    ]


def test_t_09_1_date_range_covers_whole_local_days(fixed: dict[str, Any]) -> None:
    params = {"term": "2026-1", "date_from": "2026-02-04", "date_to": "2026-02-09"}

    body = ok(get(fixed["admin"], DASHBOARD_URL, params))

    # Wed 04 and Mon 09 are inside (the 9th is included whole); 02 and 20 are outside.
    assert body["date_from"] == "2026-02-04"
    assert body["date_to"] == "2026-02-09"
    assert body["sessions"]["total"] == 2
    assert body["reservations"]["demand"] == 2
    assert body["reservations"]["cancelled"] == 1
    # RN-010.5: compliance always covers the whole term, whatever the range.
    assert body["hours"]["fulfilled"] == 4.0


# --- Input errors -------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("params", "field"),
    [
        ({"term": "1999-9"}, "term"),
        ({"subject": 999999}, "subject"),
        ({"date_from": "2026-02-10", "date_to": "2026-02-01"}, "date_to"),
        ({"status": "LATE"}, "status"),
    ],
)
def test_invalid_filters_answer_400(
    world: dict[str, Any], params: dict[str, Any], field: str
) -> None:
    url = COMPLIANCE_URL if "status" in params else DASHBOARD_URL

    response = get(world["admin"], url, params)

    assert response.status_code == 400
    assert field in str(response.json())


# --- RNF-PER-002 · bounded queries (T-09.14) ----------------------------------------------


@pytest.mark.parametrize("url", [DASHBOARD_URL, COMPLIANCE_URL])
def test_t_09_14_query_count_does_not_grow_with_data(world: dict[str, Any], url: str) -> None:
    admin = world["admin"]
    with CaptureQueriesContext(connection) as before:
        ok(get(admin, url))
    for n in range(4):
        subject = make_subject(f"200000{n}", f"Asignatura {n}")
        monitor = make_user(f"extra{n}@unal.edu.co", Role.Code.MONITOR)
        make_assignment(monitor, subject, world["term"], committed_hours=3)
        held(monitor, subject, world["term"], 6 + n, [(world["ana"], ATTENDED)])

    with CaptureQueriesContext(connection) as after:
        ok(get(admin, url))

    assert len(after) == len(before)


# --- RF-092 · Excel export ----------------------------------------------------------------


def test_rf_092_export_is_an_xlsx_with_one_sheet_per_block(world: dict[str, Any]) -> None:
    response = get(world["admin"], EXPORT_URL)

    assert response.status_code == 200
    assert response["Content-Type"] == (
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    assert 'filename="metricas-2026-2-' in response["Content-Disposition"]
    workbook = load_workbook(io.BytesIO(response.content))
    assert workbook.sheetnames == [
        "Resumen",
        "Cumplimiento",
        "Demanda por asignatura",
        "Horarios",
    ]
    compliance = workbook["Cumplimiento"]
    header = [cell.value for cell in compliance[1]]
    sofia = next(
        [cell.value for cell in row]
        for row in compliance.iter_rows(min_row=2)
        if row[0].value == "Sofía Díaz"
    )
    assert sofia[header.index("Horas comprometidas")] == 10
    assert sofia[header.index("Horas cumplidas")] == 2.75
    assert sofia[header.index("Horas faltantes")] == 7.25
    assert sofia[header.index("Estado")] == "Atrasado"
    demand = workbook["Demanda por asignatura"]
    assert demand.max_row == 5  # header + 4 subjects


def test_rf_092_export_neutralizes_formulas(world: dict[str, Any]) -> None:
    world["sofia"].first_name = "=HYPERLINK(1)"
    world["sofia"].save(update_fields=["first_name"])

    workbook = load_workbook(io.BytesIO(get(world["admin"], EXPORT_URL).content))

    names = [row[0].value for row in workbook["Cumplimiento"].iter_rows(min_row=2)]
    assert "'=HYPERLINK(1) Díaz" in names


def test_upcoming_slot_is_in_the_future(world: dict[str, Any]) -> None:
    # Guard of the scenario: the "scheduled" figure depends on it.
    assert timezone.now() < SLOT_START


# --- RF-093 · a monitor's own compliance (confirmed 2026-12-06) ---------------------------

MINE_URL = f"{BASE}/compliance/mine/"
OWN_KEYS = {
    "assignment_id",
    "subject",
    "term",
    "committed_hours",
    "fulfilled_hours",
    "remaining_hours",
    "expected_hours",
    "scheduled_hours",
    "compliance_pct",
    "status",
    "session_count",
    "students_attended",
    "unrecorded_slots",
}


def test_rf_093_a_monitor_reads_only_their_own_compliance(world: dict[str, Any]) -> None:
    rows = ok(get(world["sofia"], MINE_URL))

    assert [row["subject"]["code"] for row in rows] == ["1000004"]
    # The same figures the administrator reads (computed by hand in `world`).
    assert rows[0] == {
        "assignment_id": MonitorAssignment.objects.get(monitor=world["sofia"]).pk,
        "subject": {"id": world["calculo"].pk, "code": "1000004", "name": "Cálculo Diferencial"},
        "term": "2026-2",
        "committed_hours": 10,
        "fulfilled_hours": 2.75,
        "remaining_hours": 7.25,
        "expected_hours": 3.0,
        "scheduled_hours": 1.0,
        "compliance_pct": 27.5,
        "status": "BEHIND",
        "session_count": 3,
        "students_attended": 2,
        "unrecorded_slots": 0,
    }


def test_rf_093_own_rows_carry_no_rating_nor_identity(world: dict[str, Any]) -> None:
    # RF-062: ratings sliced by subject could expose a single evaluation; they stay out.
    rows = ok(get(world["juan"], MINE_URL))

    assert set(rows[0]) == OWN_KEYS
    assert (rows[0]["status"], rows[0]["unrecorded_slots"]) == ("ON_TRACK", 1)


def test_rf_093_defaults_to_the_current_term_and_reads_another_on_request(
    world: dict[str, Any],
) -> None:
    current = ok(get(world["juan"], MINE_URL))
    previous = ok(get(world["juan"], MINE_URL, {"term": "2026-1"}))

    assert [row["subject"]["code"] for row in current] == ["1000003"]
    assert [(row["subject"]["code"], row["fulfilled_hours"]) for row in previous] == [
        ("1000019", 1.0)
    ]


def test_rf_093_a_monitor_without_assignments_gets_an_empty_list(world: dict[str, Any]) -> None:
    newcomer = make_user("nuevo.monitor@unal.edu.co", Role.Code.MONITOR)

    assert ok(get(newcomer, MINE_URL)) == []


@pytest.mark.parametrize("role", [Role.Code.STUDENT, Role.Code.TEACHER, Role.Code.ADMIN])
def test_rf_093_only_monitors_read_their_compliance(world: dict[str, Any], role: str) -> None:
    user = make_user(f"{role.lower()}.y@unal.edu.co", role)

    assert get(user, MINE_URL).status_code == 403


def test_rf_093_unknown_term_answers_400(world: dict[str, Any]) -> None:
    response = get(world["sofia"], MINE_URL, {"term": "1999-9"})

    assert response.status_code == 400
    assert "term" in str(response.json())


def test_rf_093_query_count_does_not_grow_with_assignments(world: dict[str, Any]) -> None:
    sofia = world["sofia"]
    with CaptureQueriesContext(connection) as before:
        ok(get(sofia, MINE_URL))
    for n in range(3):
        subject = make_subject(f"300000{n}", f"Otra {n}")
        make_assignment(sofia, subject, world["term"], committed_hours=2)
        held(sofia, subject, world["term"], 70 + n, [(world["ana"], ATTENDED)])

    with CaptureQueriesContext(connection) as after:
        rows = ok(get(sofia, MINE_URL))

    assert len(rows) == 4
    assert len(after) == len(before)
