"""Pure rules of the administrative metrics, free of Django and HTTP (FASE-09, RN-010).

ADR-013, confirmed 2026-12-02. `committed_hours` is the total for the whole term. Fulfilled
hours are the minutes the monitor recorded in their sessions, even when nobody came. The
expected hours are the committed ones times the share of the term already elapsed.
"""

from dataclasses import dataclass
from datetime import date
from enum import StrEnum

MINUTES_PER_HOUR = 60


class ComplianceStatus(StrEnum):
    """Where a monitor stands against their commitment (ADR-013, M6)."""

    COMPLETED = "COMPLETED"
    ON_TRACK = "ON_TRACK"
    BEHIND = "BEHIND"


@dataclass(frozen=True)
class Compliance:
    committed_hours: int
    fulfilled_hours: float
    remaining_hours: float
    expected_hours: float
    compliance_pct: float
    status: ComplianceStatus


def term_progress(start: date, end: date, today: date) -> float:
    """Elapsed share of the term, counting today, between 0 and 1."""
    total = (end - start).days + 1
    elapsed = (today - start).days + 1
    return min(max(elapsed / total, 0.0), 1.0)


def _hours(minutes: float) -> float:
    return round(minutes / MINUTES_PER_HOUR, 2)


def compliance(*, committed_hours: int, fulfilled_minutes: int, progress: float) -> Compliance:
    """M6 for one assignment. Compared in minutes so rounding never changes the status."""
    committed_minutes = committed_hours * MINUTES_PER_HOUR
    expected_minutes = committed_minutes * progress
    if fulfilled_minutes >= committed_minutes:
        status = ComplianceStatus.COMPLETED
    elif fulfilled_minutes >= expected_minutes:
        status = ComplianceStatus.ON_TRACK
    else:
        status = ComplianceStatus.BEHIND
    return Compliance(
        committed_hours=committed_hours,
        fulfilled_hours=_hours(fulfilled_minutes),
        remaining_hours=_hours(max(committed_minutes - fulfilled_minutes, 0)),
        expected_hours=_hours(expected_minutes),
        compliance_pct=round(fulfilled_minutes / committed_minutes * 100, 1),
        status=status,
    )


def percentage(part: float, whole: float) -> float:
    """part / whole as a percentage with 1 decimal; 0 without data (RN-010.2)."""
    return round(part / whole * 100, 1) if whole else 0.0


def attendance_rate(*, completed: int, no_show: int) -> float:
    """Share of closed reservations whose student came."""
    return percentage(completed, completed + no_show)


def local_weekday(iso_weekday: int) -> int:
    """ISO weekday (Monday = 1) to the project's convention (Monday = 0, SlotTemplate)."""
    return iso_weekday - 1
