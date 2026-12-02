"""Pure rules of the administrative metrics (FASE-09, ADR-013 confirmed 2026-12-02, RN-010).

Every expected value below is computed by hand from the formulas of ADR-013.
"""

from datetime import date

import pytest

from apps.analytics.domain.metrics import (
    ComplianceStatus,
    attendance_rate,
    compliance,
    local_weekday,
    term_progress,
)

START = date(2026, 8, 3)
END = date(2026, 8, 12)  # 10 days, both included

# --- M6 · term progress -----------------------------------------------------------------------


def test_m6_progress_counts_today_as_elapsed() -> None:
    # Day 3 of 10 → 3/10.
    assert term_progress(START, END, date(2026, 8, 5)) == pytest.approx(0.3)


def test_m6_progress_is_zero_before_the_term() -> None:
    assert term_progress(START, END, date(2026, 7, 1)) == 0.0


def test_m6_progress_is_one_after_the_term() -> None:
    assert term_progress(START, END, date(2026, 12, 1)) == 1.0


# --- M6 · compliance of one assignment -------------------------------------------------------


def test_m6_fulfilled_remaining_and_percentage_by_hand() -> None:
    # 10 h committed, 270 min recorded = 4.5 h → 5.5 h missing, 45 %.
    result = compliance(committed_hours=10, fulfilled_minutes=270, progress=0.3)

    assert result.committed_hours == 10
    assert result.fulfilled_hours == 4.5
    assert result.remaining_hours == 5.5
    assert result.expected_hours == 3.0
    assert result.compliance_pct == 45.0
    # 4.5 h ≥ 3 h expected at 30 % of the term.
    assert result.status is ComplianceStatus.ON_TRACK


def test_m6_behind_when_below_the_expected_hours() -> None:
    # 60 % of the term → 6 h expected; only 2 h recorded.
    result = compliance(committed_hours=10, fulfilled_minutes=120, progress=0.6)

    assert result.expected_hours == 6.0
    assert result.status is ComplianceStatus.BEHIND


def test_m6_completed_and_never_negative_remaining() -> None:
    # 12 h recorded over 10 committed: 120 %, nothing missing.
    result = compliance(committed_hours=10, fulfilled_minutes=720, progress=0.5)

    assert result.remaining_hours == 0.0
    assert result.compliance_pct == 120.0
    assert result.status is ComplianceStatus.COMPLETED


def test_m6_exactly_the_expected_hours_is_on_track() -> None:
    result = compliance(committed_hours=10, fulfilled_minutes=300, progress=0.5)

    assert result.status is ComplianceStatus.ON_TRACK


def test_m6_nothing_recorded_before_the_term_is_on_track() -> None:
    result = compliance(committed_hours=8, fulfilled_minutes=0, progress=0.0)

    assert (result.fulfilled_hours, result.remaining_hours, result.compliance_pct) == (0, 8, 0)
    assert result.status is ComplianceStatus.ON_TRACK


def test_m6_hours_are_rounded_to_two_decimals() -> None:
    # 50 min = 0.8333… h.
    result = compliance(committed_hours=1, fulfilled_minutes=50, progress=1.0)

    assert result.fulfilled_hours == 0.83
    assert result.remaining_hours == 0.17
    assert result.compliance_pct == 83.3
    assert result.status is ComplianceStatus.BEHIND


# --- Attendance rate and weekday -------------------------------------------------------------


def test_attendance_rate_by_hand() -> None:
    # 3 attended, 1 no-show → 75 %.
    assert attendance_rate(completed=3, no_show=1) == 75.0


def test_rn_010_2_attendance_rate_without_data_is_zero_not_null() -> None:
    assert attendance_rate(completed=0, no_show=0) == 0.0


@pytest.mark.parametrize(("iso", "expected"), [(1, 0), (5, 4), (7, 6)])
def test_iso_weekday_maps_to_monday_zero(iso: int, expected: int) -> None:
    # Same convention as SlotTemplate.weekday.
    assert local_weekday(iso) == expected
