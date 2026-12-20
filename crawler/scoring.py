"""Pure scoring functions. No database, no network.
Rules: see "The four scores" in the README. Every function returns 0-100, or None when it cannot be scored."""

from datetime import date

# Days between updates for each EU frequency code. Anything faster than daily counts as daily,
# because the portal only gives us a date. IRREG, UNKNOWN, OTHER and NEVER promise no schedule.
EXPECTED_DAYS = {
    "CONT": 1, "UPDATE_CONT": 1, "1MIN": 1, "5MIN": 1, "10MIN": 1, "15MIN": 1, "30MIN": 1,
    "HOURLY": 1, "BIHOURLY": 1, "TRIHOURLY": 1, "12HRS": 1, "DAILY": 1, "DAILY_2": 1,
    "WEEKLY_3": 3, "WEEKLY_2": 4, "WEEKLY": 7, "BIWEEKLY": 14,
    "MONTHLY_3": 10, "MONTHLY_2": 15, "MONTHLY": 31, "BIMONTHLY": 61, "QUARTERLY": 92,
    "ANNUAL_3": 122, "ANNUAL_2": 183, "ANNUAL": 365, "BIENNIAL": 730, "TRIENNIAL": 1096,
    "QUADRENNIAL": 1461, "QUINQUENNIAL": 1826, "DECENNIAL": 3652, "BIDECENNIAL": 7305,
    "TRIDECENNIAL": 10957,
}  # fmt: skip

# Each restriction costs points: attribution 25, permission for commercial use 50.
LICENCE_POINTS = {
    "terms_open": 100,
    "terms_by": 75,
    "terms_ask": 50,
    "terms_by_ask": 25,
}

COMPLETENESS_WEIGHTS = {
    "description": 20,
    "keywords": 15,
    "theme": 15,
    "geography": 10,
    "time_coverage": 10,
    "contact": 15,
    "format": 15,
}

OVERALL_WEIGHTS = (30, 30, 20, 20)  # freshness, links, licence, completeness


def expected_days(frequency: str | None) -> int | None:
    return EXPECTED_DAYS.get(frequency or "")


def freshness(
    last_modified: date | None, expected_days: int | None, today: date
) -> float | None:
    """100 if age <= expected interval, 0 if age >= 3x interval, linear between.
    None if no date or no declared frequency (undeclared is not zero)."""
    if last_modified is None or expected_days is None:
        return None
    age = (today - last_modified).days
    if age <= expected_days:  # also covers dates in the future
        return 100.0
    if age >= 3 * expected_days:
        return 0.0
    return 100 * (3 * expected_days - age) / (2 * expected_days)


def link_status(ok_now: bool | None, ok_before: bool | None) -> str | None:
    """ok, failed_once or broken. Broken only after failing in two consecutive runs."""
    if ok_now is None:
        return None
    if ok_now:
        return "ok"
    return "broken" if ok_before is False else "failed_once"


def link_score(ok: int, checked: int) -> float | None:
    """Share of checked resources that responded OK. None if nothing was checked."""
    if checked == 0:
        return None
    return 100 * ok / checked


def licence_score(terms: str | None) -> float:
    """Ordinal scale: fully open > attribution required > permission needed > missing."""
    return float(LICENCE_POINTS.get(terms or "", 0))


def completeness(meta: dict) -> float:
    """Weighted checklist: description, keywords, theme, geography, time coverage, contact, format."""
    return float(
        sum(weight for key, weight in COMPLETENESS_WEIGHTS.items() if meta.get(key))
    )


def missing_fields(meta: dict) -> list[str]:
    """The checklist items a dataset lacks, in checklist order."""
    return [key for key in COMPLETENESS_WEIGHTS if not meta.get(key)]


def overall(
    fresh: float | None, links: float | None, licence: float, comp: float
) -> float:
    """Weighted mean, ignoring None parts (re-normalise the weights)."""
    parts = [
        (score, weight)
        for score, weight in zip((fresh, links, licence, comp), OVERALL_WEIGHTS)
        if score is not None
    ]
    return sum(score * weight for score, weight in parts) / sum(
        weight for _, weight in parts
    )
