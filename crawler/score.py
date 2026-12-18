"""Score every dataset of the latest run with crawler/scoring.py and write marts.dataset_scores."""

import pandas as pd
from psycopg.rows import dict_row

from crawler import scoring
from crawler.db import connect, create_schema

DATASETS_SQL = """
with licences as (
    select dataset_id, array_agg(distinct licence) as licences
    from staging.stg_resources
    where licence is not null
    group by dataset_id
),
earlier_checks as (
    -- The most recent check of each link before this run.
    select distinct on (dataset_id, url) dataset_id, url, ok
    from raw.link_checks
    where run_id < (select max(run_id) from staging.stg_datasets)
    order by dataset_id, url, run_id desc
)
select
    d.*,
    runs.started_at::date as run_date,
    coalesce(d.modified_date, d.issued_date) as last_change,
    licences.licences,
    now_check.ok as ok_now,
    before_check.ok as ok_before
from staging.stg_datasets d
join raw.runs using (run_id)
left join licences using (dataset_id)
left join raw.link_checks now_check
    on now_check.run_id = d.run_id and now_check.dataset_id = d.dataset_id
left join earlier_checks before_check
    on before_check.dataset_id = d.dataset_id and before_check.url = now_check.url
"""

COLUMNS = [
    "run_id", "dataset_id", "dataset_name", "title", "org_slug", "org_title", "political_level",
    "expected_days", "last_change", "link_status", "licence_terms",
    "fresh", "links", "licence", "completeness", "overall", "missing",
]  # fmt: skip


def least_open(licences: list[str] | None) -> str | None:
    # A dataset is only as open as its most restricted resource.
    return min(licences or [None], key=scoring.licence_score)


def score_dataset(row: dict) -> dict:
    days = scoring.expected_days(row["frequency"])
    status = scoring.link_status(row["ok_now"], row["ok_before"])
    terms = least_open(row["licences"])
    meta = {
        "description": row["has_description"],
        "keywords": row["has_keywords"],
        "theme": row["has_theme"],
        "geography": row["has_spatial"],
        "time_coverage": row["has_temporal"],
        "contact": row["has_contact"],
        "format": row["has_format"],
    }
    # The run date, not today's date, so re-scoring an old run gives the same numbers.
    fresh = scoring.freshness(row["last_change"], days, row["run_date"])
    links = scoring.link_score(int(status == "ok"), int(status in ("ok", "broken")))
    licence = scoring.licence_score(terms)
    comp = scoring.completeness(meta)
    return row | {
        "expected_days": days,
        "link_status": status,
        "licence_terms": terms,
        "fresh": fresh,
        "links": links,
        "licence": licence,
        "completeness": comp,
        "overall": scoring.overall(fresh, links, licence, comp),
        "missing": scoring.missing_fields(meta),
    }


def save(conn, scored: list[dict]) -> None:
    run_id = scored[0]["run_id"]
    with conn.transaction():
        conn.execute("delete from marts.dataset_scores where run_id = %s", (run_id,))
        with conn.cursor().copy(
            f"copy marts.dataset_scores ({', '.join(COLUMNS)}) from stdin"
        ) as copy:
            for row in scored:
                copy.write_row([row[column] for column in COLUMNS])


def main() -> None:
    with connect(row_factory=dict_row) as conn:
        create_schema(conn)
        scored = [score_dataset(row) for row in conn.execute(DATASETS_SQL)]
        save(conn, scored)
    scores = pd.DataFrame(scored)[
        ["fresh", "links", "licence", "completeness", "overall"]
    ]
    print(f"run {scored[0]['run_id']}: scored {len(scored)} datasets")
    print(scores.describe().round(1).to_string())


if __name__ == "__main__":
    main()
