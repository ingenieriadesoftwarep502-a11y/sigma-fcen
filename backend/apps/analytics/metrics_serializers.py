"""Request and response shapes of the administrative metrics API (FASE-09, ADR-013).

Responses describe the dataclasses of `apps.analytics.metrics`; every number is defined in
ADR-013 and documented field by field, so the OpenAPI schema is also the formula reference.
"""

from typing import Any

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.academics.models import AcademicTerm, Subject
from apps.academics.serializers import UNKNOWN_TERM_MESSAGE, SubjectReferenceSerializer
from apps.analytics.domain.metrics import ComplianceStatus

UNKNOWN_SUBJECT_MESSAGE = "La asignatura no existe."

# --- Query strings ---------------------------------------------------------------------------


class _ScopeFilterSerializer(serializers.Serializer[dict[str, Any]]):
    term = serializers.SlugRelatedField(
        slug_field="code",
        queryset=AcademicTerm.objects.all(),
        required=False,
        error_messages={"does_not_exist": UNKNOWN_TERM_MESSAGE},
        help_text="Código del período; por defecto, el actual.",
    )
    subject = serializers.PrimaryKeyRelatedField(
        queryset=Subject.objects.all(),
        required=False,
        error_messages={"does_not_exist": UNKNOWN_SUBJECT_MESSAGE},
        help_text="Id de la asignatura; si se omite, todas.",
    )


class MetricsFilterSerializer(_ScopeFilterSerializer):
    date_from = serializers.DateField(
        required=False, help_text="Desde este día (hora de Bogotá), incluido."
    )
    date_to = serializers.DateField(
        required=False, help_text="Hasta este día (hora de Bogotá), incluido."
    )


class ComplianceFilterSerializer(_ScopeFilterSerializer):
    status = serializers.ChoiceField(
        choices=[status.value for status in ComplianceStatus],
        required=False,
        help_text="COMPLETED cumplido · ON_TRACK al día · BEHIND atrasado.",
    )


# --- Shared pieces ---------------------------------------------------------------------------


class RatingSerializer(serializers.Serializer[Any]):
    average = serializers.FloatField(
        allow_null=True,
        help_text="Promedio 1-5 con 2 decimales; null = sin datos suficientes (< 2 evaluaciones).",
    )
    count = serializers.IntegerField(help_text="Evaluaciones recibidas.")
    sufficient = serializers.BooleanField(help_text="Hay evaluaciones suficientes para publicar.")


class MonitorIdentitySerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField(source="monitor.id")
    full_name = serializers.SerializerMethodField()
    email = serializers.EmailField(source="monitor.email")

    def get_full_name(self, assignment: Any) -> str:
        monitor = assignment.monitor
        return f"{monitor.first_name} {monitor.last_name}".strip()


# --- Compliance (M6) -------------------------------------------------------------------------


class MonitorComplianceSerializer(serializers.Serializer[Any]):
    monitor = MonitorIdentitySerializer(source="assignment")
    subject = SubjectReferenceSerializer(source="assignment.subject")
    term = serializers.CharField(source="assignment.term.code")
    committed_hours = serializers.IntegerField(help_text="Horas comprometidas en el período.")
    fulfilled_hours = serializers.FloatField(
        help_text="Σ duración de las sesiones registradas / 60."
    )
    remaining_hours = serializers.FloatField(help_text="máx(comprometidas - cumplidas, 0).")
    expected_hours = serializers.FloatField(help_text="comprometidas x avance del período a hoy.")
    scheduled_hours = serializers.FloatField(help_text="Horas de franjas futuras no canceladas.")
    compliance_pct = serializers.FloatField(help_text="cumplidas / comprometidas x 100.")
    status = serializers.ChoiceField(choices=[status.value for status in ComplianceStatus])
    session_count = serializers.IntegerField(help_text="Sesiones registradas.")
    students_attended = serializers.IntegerField(help_text="Estudiantes distintos que asistieron.")
    unrecorded_slots = serializers.IntegerField(
        help_text="Franjas terminadas con reservas confirmadas y sin sesión registrada."
    )
    rating = RatingSerializer()


class OwnComplianceFilterSerializer(serializers.Serializer[dict[str, Any]]):
    term = serializers.SlugRelatedField(
        slug_field="code",
        queryset=AcademicTerm.objects.all(),
        required=False,
        error_messages={"does_not_exist": UNKNOWN_TERM_MESSAGE},
        help_text="Código del período; por defecto, el actual.",
    )


class OwnComplianceSerializer(serializers.Serializer[Any]):
    """RF-093: a monitor's own compliance. No rating (RF-062) and no identity: it is theirs."""

    assignment_id = serializers.IntegerField(source="assignment.pk")
    subject = SubjectReferenceSerializer(source="assignment.subject")
    term = serializers.CharField(source="assignment.term.code")
    committed_hours = serializers.IntegerField(help_text="Horas comprometidas en el período.")
    fulfilled_hours = serializers.FloatField(
        help_text="Σ duración de las sesiones registradas / 60."
    )
    remaining_hours = serializers.FloatField(help_text="máx(comprometidas - cumplidas, 0).")
    expected_hours = serializers.FloatField(help_text="Horas que deberías llevar a hoy.")
    scheduled_hours = serializers.FloatField(help_text="Horas de franjas futuras no canceladas.")
    compliance_pct = serializers.FloatField(help_text="cumplidas / comprometidas x 100.")
    status = serializers.ChoiceField(choices=[status.value for status in ComplianceStatus])
    session_count = serializers.IntegerField(help_text="Sesiones registradas.")
    students_attended = serializers.IntegerField(help_text="Estudiantes distintos que asistieron.")
    unrecorded_slots = serializers.IntegerField(
        help_text="Franjas terminadas con reservas confirmadas y sin sesión registrada."
    )


# --- Dashboard (M1 to M6) --------------------------------------------------------------------


class TermProgressSerializer(serializers.Serializer[Any]):
    code = serializers.CharField()
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    progress = serializers.FloatField(help_text="Fracción del período transcurrida, 0 a 1.")


class SessionsHeldSerializer(serializers.Serializer[Any]):
    total = serializers.IntegerField(help_text="M1: sesiones registradas.")
    with_attendance = serializers.IntegerField(help_text="Con al menos un estudiante presente.")
    only_no_show = serializers.IntegerField(help_text="Solo con inasistencias.")


class ReservationBreakdownSerializer(serializers.Serializer[Any]):
    demand = serializers.IntegerField(help_text="M3: reservas no canceladas.")
    confirmed = serializers.IntegerField()
    completed = serializers.IntegerField()
    no_show = serializers.IntegerField()
    cancelled = serializers.IntegerField(help_text="Informativo: no suma a la demanda.")
    attendance_rate = serializers.FloatField(help_text="completed / (completed + no_show) x 100.")


class MonitorStatusCountSerializer(serializers.Serializer[Any]):
    total = serializers.IntegerField()
    completed = serializers.IntegerField()
    on_track = serializers.IntegerField()
    behind = serializers.IntegerField()


class HoursSummarySerializer(serializers.Serializer[Any]):
    committed = serializers.IntegerField()
    fulfilled = serializers.FloatField()
    remaining = serializers.FloatField(help_text="Suma de la brecha de cada monitor.")
    expected = serializers.FloatField()
    scheduled = serializers.FloatField()
    compliance_pct = serializers.FloatField()
    unrecorded_slots = serializers.IntegerField()
    monitors = MonitorStatusCountSerializer()


class SubjectDemandSerializer(serializers.Serializer[Any]):
    subject = SubjectReferenceSerializer()
    demand = serializers.IntegerField()
    confirmed = serializers.IntegerField()
    completed = serializers.IntegerField()
    no_show = serializers.IntegerField()
    cancelled = serializers.IntegerField()
    sessions = serializers.IntegerField()
    students_attended = serializers.IntegerField()
    monitors = serializers.IntegerField(help_text="Monitores asignados en el período.")


class PeakHourSerializer(serializers.Serializer[Any]):
    weekday = serializers.IntegerField(help_text="0 = lunes … 6 = domingo (hora de Bogotá).")
    hour = serializers.IntegerField(help_text="Hora local de inicio de la franja, 0-23.")
    demand = serializers.IntegerField()


class DashboardSerializer(serializers.Serializer[Any]):
    term = serializers.SerializerMethodField()
    subject = serializers.SerializerMethodField()
    date_from = serializers.DateField(source="scope.date_from", allow_null=True)
    date_to = serializers.DateField(source="scope.date_to", allow_null=True)
    sessions = SessionsHeldSerializer()
    students_attended = serializers.IntegerField(help_text="M2.")
    reservations = ReservationBreakdownSerializer()
    rating = RatingSerializer(help_text="M5.")
    hours = HoursSummarySerializer(help_text="M6, siempre sobre el período completo.")
    demand_by_subject = SubjectDemandSerializer(many=True)
    peak_hours = PeakHourSerializer(many=True, help_text="M4, de mayor a menor demanda.")

    @extend_schema_field(TermProgressSerializer(allow_null=True))
    def get_term(self, dashboard: Any) -> dict[str, Any] | None:
        term = dashboard.scope.term
        if term is None:
            return None
        return dict(
            TermProgressSerializer(
                {
                    "code": term.code,
                    "start_date": term.start_date,
                    "end_date": term.end_date,
                    "progress": round(dashboard.scope.progress, 4),
                }
            ).data
        )

    @extend_schema_field(SubjectReferenceSerializer(allow_null=True))
    def get_subject(self, dashboard: Any) -> dict[str, Any] | None:
        subject = dashboard.scope.subject
        return None if subject is None else dict(SubjectReferenceSerializer(subject).data)
