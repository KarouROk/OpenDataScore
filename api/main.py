"""Read-only JSON API over the marts, plus the built website when web/out exists."""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from psycopg.rows import dict_row

from crawler.db import connect

WEB_OUT = Path(__file__).parent.parent / "web" / "out"

SUMMARY_SQL = "select * from marts.run_summary order by run_id desc limit 1"

ORGS_SQL = """
select org_slug as slug, org_title as name, political_level, n_datasets, n_fresh, n_links,
       fresh, links, licence, completeness, overall
from marts.org_scores
where run_id = (select max(run_id) from marts.run_summary)
order by name
"""

RUNS_SQL = "select run_id, run_date, n_datasets, n_orgs, overall from marts.run_summary order by run_id"

ORG_HISTORY_SQL = """
select org_slug as slug, run_id, n_datasets, fresh, links, licence, completeness, overall
from marts.org_scores
order by org_slug, run_id
"""

LATEST_RUN = "(select max(run_id) from marts.run_summary)"

DISTRIBUTION_SQL = f"""
select metric, band, n_datasets from marts.score_distribution
where run_id = {LATEST_RUN}
"""

ORG_ISSUES_SQL = f"""
select
    count(*) as n_datasets,
    count(*) filter (where expected_days is null) as no_schedule,
    count(*) filter (where fresh < 100) as overdue,
    count(*) filter (where link_status = 'failed_once') as link_failed_once,
    count(*) filter (where link_status = 'broken') as link_broken,
    count(*) filter (where licence_terms in ('terms_ask', 'terms_by_ask')) as needs_permission,
    count(*) filter (where licence = 0) as no_licence
from marts.dataset_scores
where run_id = {LATEST_RUN} and org_slug = %(slug)s
"""

ORG_MISSING_SQL = f"""
select field, count(*) as n_datasets
from marts.dataset_scores, unnest(missing) as field
where run_id = {LATEST_RUN} and org_slug = %(slug)s
group by field
"""

# The datasets with the lowest overall score first: where a publisher can start.
ORG_DATASETS_SQL = f"""
select dataset_name as name, title, overall, fresh, links, licence, completeness,
       expected_days, last_change, link_status, licence_terms, missing
from marts.dataset_scores
where run_id = {LATEST_RUN} and org_slug = %(slug)s
order by overall, title
limit 25
"""

app = FastAPI(
    title="OpenDataScore CH", docs_url="/api/docs", openapi_url="/api/openapi.json"
)


def fetch_all(sql: str, params: dict | None = None) -> list[dict]:
    with connect(row_factory=dict_row) as conn:
        return conn.execute(sql, params).fetchall()


@app.get("/api/summary")
def summary() -> dict:
    rows = fetch_all(SUMMARY_SQL)
    if not rows:
        raise HTTPException(404, "No scored run yet. Run the pipeline first.")
    return rows[0]


@app.get("/api/orgs")
def orgs() -> list[dict]:
    return fetch_all(ORGS_SQL)


@app.get("/api/history")
def history() -> dict:
    by_org: dict[str, list[dict]] = {}
    for row in fetch_all(ORG_HISTORY_SQL):
        by_org.setdefault(row.pop("slug"), []).append(row)
    return {"runs": fetch_all(RUNS_SQL), "orgs": by_org}


@app.get("/api/distribution")
def distribution() -> dict[str, list[int]]:
    """Datasets per 10-point band (0-9 ... 90-100) for each score."""
    bands: dict[str, list[int]] = {}
    for row in fetch_all(DISTRIBUTION_SQL):
        bands.setdefault(row["metric"], [0] * 10)[row["band"]] = row["n_datasets"]
    return bands


@app.get("/api/orgs/{slug}")
def org_detail(slug: str) -> dict:
    params = {"slug": slug}
    issues = fetch_all(ORG_ISSUES_SQL, params)[0]
    if issues["n_datasets"] == 0:
        raise HTTPException(404, f"No publisher called {slug} in the latest run.")
    missing = {
        row["field"]: row["n_datasets"] for row in fetch_all(ORG_MISSING_SQL, params)
    }
    return {
        "issues": issues,
        "missing": missing,
        "datasets": fetch_all(ORG_DATASETS_SQL, params),
    }


# Mounted last so the /api routes above take precedence.
if WEB_OUT.exists():
    app.mount("/", StaticFiles(directory=WEB_OUT, html=True), name="web")
