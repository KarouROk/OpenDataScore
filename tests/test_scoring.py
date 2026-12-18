from datetime import date

import pytest

from crawler.scoring import (
    completeness,
    expected_days,
    freshness,
    licence_score,
    link_score,
    link_status,
    missing_fields,
    overall,
)

TODAY = date(2026, 12, 14)


def test_freshness_within_interval_is_100():
    assert freshness(date(2026, 12, 10), 30, TODAY) == 100


def test_freshness_three_times_overdue_is_0():
    assert freshness(date(2026, 6, 1), 30, TODAY) == 0


def test_freshness_undeclared_is_none_not_zero():
    assert freshness(date(2020, 1, 1), None, TODAY) is None


def test_freshness_missing_date_is_none():
    assert freshness(None, 30, TODAY) is None


def test_freshness_future_date_counts_as_fresh():
    assert freshness(date(2027, 3, 1), 30, TODAY) == 100


def test_freshness_is_linear_between_one_and_three_intervals():
    # 60 days old with a 30-day interval is halfway between 30 and 90.
    assert freshness(date(2026, 10, 15), 30, TODAY) == 50


def test_expected_days_for_known_and_unscheduled_frequencies():
    assert expected_days("ANNUAL") == 365
    assert expected_days("IRREG") is None
    assert expected_days(None) is None


def test_link_status_needs_two_failures_to_be_broken():
    assert link_status(True, False) == "ok"
    assert link_status(False, None) == "failed_once"
    assert link_status(False, True) == "failed_once"
    assert link_status(False, False) == "broken"
    assert link_status(None, False) is None


def test_link_score_with_nothing_checked_is_none():
    assert link_score(0, 0) is None


def test_link_score_all_and_half_ok():
    assert link_score(4, 4) == 100
    assert link_score(1, 2) == 50


@pytest.mark.parametrize(
    ("terms", "score"),
    [
        ("terms_open", 100),
        ("terms_by", 75),
        ("terms_ask", 50),
        ("terms_by_ask", 25),
        (None, 0),
    ],
)
def test_licence_scale_is_ordered(terms, score):
    assert licence_score(terms) == score


def test_unknown_licence_counts_as_missing():
    assert licence_score("something_new") == 0


def test_completeness_adds_weights_of_present_fields():
    assert completeness({}) == 0
    assert completeness({"description": True, "contact": True, "theme": False}) == 35
    all_fields = [
        "description",
        "keywords",
        "theme",
        "geography",
        "time_coverage",
        "contact",
        "format",
    ]
    assert completeness(dict.fromkeys(all_fields, True)) == 100


def test_overall_uses_all_weights_when_everything_is_scored():
    assert overall(100, 0, 100, 0) == 50


def test_overall_ignores_none_and_renormalises_weights():
    # Only licence and completeness are known, each with weight 20.
    assert overall(None, None, 100, 50) == 75


def test_missing_fields_lists_absent_items_in_checklist_order():
    meta = {"description": True, "keywords": False, "contact": True}
    assert missing_fields(meta) == [
        "keywords",
        "theme",
        "geography",
        "time_coverage",
        "format",
    ]
