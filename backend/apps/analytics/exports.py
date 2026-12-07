"""Excel export of the administrative metrics (RF-092, ADR-013 confirmed 2026-12-02).

One sheet per block of the panel, with the same scope as the request. Text cells go through
`neutralize_formula` so a name can never run as a spreadsheet formula.
"""

import io
from collections.abc import Sequence
from typing import Any, cast

from django.utils import timezone
from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

from apps.accounts.exports import neutralize_formula
from apps.analytics.domain.metrics import ComplianceStatus
from apps.analytics.metrics import Dashboard, MonitorCompliance, Rating

WEEKDAYS = ("Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo")
STATUS_LABELS = {
    ComplianceStatus.COMPLETED: "Cumplido",
    ComplianceStatus.ON_TRACK: "Al día",
    ComplianceStatus.BEHIND: "Atrasado",
}
NOT_ENOUGH_DATA = "Sin datos suficientes"
MIN_COLUMN_WIDTH = 10
MAX_COLUMN_WIDTH = 45


def export_filename(dashboard: Dashboard) -> str:
    term = dashboard.scope.term
    prefix = f"metricas-{term.code}" if term is not None else "metricas"
    return f"{prefix}-{timezone.localdate():%Y%m%d}.xlsx"


def _cell(value: Any) -> Any:
    return neutralize_formula(value) if isinstance(value, str) else value


def _rating_value(rating: Rating) -> Any:
    return rating.average if rating.sufficient else NOT_ENOUGH_DATA


def _sheet(workbook: Workbook, title: str, headers: Sequence[str], rows: list[list[Any]]) -> None:
    """Bold frozen header, autofilter and widths sized to the content."""
    sheet = workbook.create_sheet(title)
    sheet.append(list(headers))
    for cell in sheet[1]:
        cell.font = Font(bold=True)
    widths = [len(header) for header in headers]
    for row in rows:
        values = [_cell(value) for value in row]
        sheet.append(values)
        widths = [max(width, len(str(value))) for width, value in zip(widths, values, strict=True)]
    for index, width in enumerate(widths, start=1):
        sheet.column_dimensions[get_column_letter(index)].width = min(
            max(width + 2, MIN_COLUMN_WIDTH), MAX_COLUMN_WIDTH
        )
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions


def _summary_rows(dashboard: Dashboard) -> list[list[Any]]:
    scope, hours = dashboard.scope, dashboard.hours
    sessions, reservations = dashboard.sessions, dashboard.reservations
    subject = scope.subject
    return [
        ["Período", scope.term.code if scope.term else "—"],
        ["Asignatura", f"{subject.code} · {subject.name}" if subject else "Todas"],
        ["Desde", scope.date_from or "Inicio del período"],
        ["Hasta", scope.date_to or "Fin del período"],
        ["Monitorías realizadas", sessions["total"]],
        ["  con asistencia", sessions["with_attendance"]],
        ["  solo inasistencia", sessions["only_no_show"]],
        ["Estudiantes atendidos", dashboard.students_attended],
        ["Demanda (reservas no canceladas)", reservations["demand"]],
        ["  confirmadas", reservations["confirmed"]],
        ["  atendidas", reservations["completed"]],
        ["  inasistencias", reservations["no_show"]],
        ["Canceladas (no suman a la demanda)", reservations["cancelled"]],
        ["Tasa de asistencia (%)", reservations["attendance_rate"]],
        ["Valoración promedio (1-5)", _rating_value(dashboard.rating)],
        ["Evaluaciones", dashboard.rating.count],
        ["Horas comprometidas (período completo)", hours.committed],
        ["Horas cumplidas", hours.fulfilled],
        ["Horas faltantes", hours.remaining],
        ["Horas esperadas a la fecha", hours.expected],
        ["Horas programadas", hours.scheduled],
        ["Cumplimiento (%)", hours.compliance_pct],
        ["Franjas por registrar", hours.unrecorded_slots],
        ["Monitores cumplidos", hours.monitors["completed"]],
        ["Monitores al día", hours.monitors["on_track"]],
        ["Monitores atrasados", hours.monitors["behind"]],
    ]


COMPLIANCE_HEADERS = (
    "Monitor",
    "Correo",
    "Código",
    "Asignatura",
    "Período",
    "Horas comprometidas",
    "Horas cumplidas",
    "Horas faltantes",
    "Horas esperadas a la fecha",
    "Horas programadas",
    "Cumplimiento (%)",
    "Estado",
    "Sesiones",
    "Estudiantes atendidos",
    "Franjas por registrar",
    "Valoración",
    "Evaluaciones",
)


def _compliance_row(row: MonitorCompliance) -> list[Any]:
    assignment = row.assignment
    monitor, subject = assignment.monitor, assignment.subject
    return [
        f"{monitor.first_name} {monitor.last_name}".strip(),
        monitor.email,
        subject.code,
        subject.name,
        assignment.term.code,
        row.committed_hours,
        row.fulfilled_hours,
        row.remaining_hours,
        row.expected_hours,
        row.scheduled_hours,
        row.compliance_pct,
        STATUS_LABELS[row.status],
        row.session_count,
        row.students_attended,
        row.unrecorded_slots,
        _rating_value(row.rating),
        row.rating.count,
    ]


DEMAND_HEADERS = (
    "Código",
    "Asignatura",
    "Demanda",
    "Confirmadas",
    "Atendidas",
    "Inasistencias",
    "Canceladas",
    "Sesiones",
    "Estudiantes atendidos",
    "Monitores",
)


def _demand_row(row: dict[str, Any]) -> list[Any]:
    subject = row["subject"]
    keys = ("demand", "confirmed", "completed", "no_show", "cancelled", "sessions")
    return [
        subject.code,
        subject.name,
        *(row[key] for key in keys),
        row["students_attended"],
        row["monitors"],
    ]


def build_metrics_workbook(dashboard: Dashboard) -> bytes:
    workbook = Workbook()
    workbook.remove(cast(Worksheet, workbook.active))
    _sheet(workbook, "Resumen", ("Indicador", "Valor"), _summary_rows(dashboard))
    _sheet(
        workbook,
        "Cumplimiento",
        COMPLIANCE_HEADERS,
        [_compliance_row(row) for row in dashboard.compliance],
    )
    _sheet(
        workbook,
        "Demanda por asignatura",
        DEMAND_HEADERS,
        [_demand_row(row) for row in dashboard.demand_by_subject],
    )
    _sheet(
        workbook,
        "Horarios",
        ("Día", "Hora", "Demanda"),
        [
            [WEEKDAYS[row["weekday"]], f"{row['hour']:02d}:00", row["demand"]]
            for row in dashboard.peak_hours
        ],
    )
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()
