# OpenDataScore CH

How fresh, linked and openly licensed are the datasets on opendata.swiss?
I check the portal weekly and score every dataset and organisation.

## What it measures
Freshness, Links, Licence, Completeness (weights and reasons: docs/decisions.md).
This measures metadata and links, not the quality of the data itself.

## Findings (first run, 13 December 2026)
- 16,141 datasets checked from 155 publishers; 97 publishers have 5+ datasets
- 37% declare an update frequency; 54% of those (with a date) are past their next expected update
- 599 of 16,077 sampled links (3.7%) failed the first check; they count as broken only if they
  fail again in the next weekly run
- Licences: 39% open use, 56% name the source, 5% need permission for commercial use, 0.3% missing

## How it works

```
opendata.swiss API ──> crawler/crawl.py ──> raw.package_pages (jsonb, one row per page, per run)
                                                   │
                                     dbt staging: stg_datasets, stg_resources
                                                   │
                       crawler/links.py ──> raw.link_checks (one link per dataset)
                                                   │
       crawler/score.py + scoring.py ──> marts.dataset_scores (one row per dataset per run)
                                                   │
                             dbt marts: org_scores, run_summary
                                                   │
                              FastAPI (api/) ──> Next.js + Three.js (web/)
```

- **Extract, load, then transform.** The crawler stores the API's answers untouched; all field
  parsing happens afterwards in SQL (dbt), so a parsing mistake can be fixed and re-run without
  crawling again.
- **Runs.** Every crawl gets a new `run_id`. Re-running a step for the same run replaces its rows,
  so steps can be repeated safely. An unfinished crawl is ignored downstream.
- **Polite crawling.** A custom User-Agent, one API request per second, at most five link checks
  at a time per host with a pause after each, retries with back-off, and each shared URL checked
  only once. The API refuses paging past 10,000 results, so the crawl goes one organisation at a time.

## Run it

Needs Python 3.12 (via [uv](https://docs.astral.sh/uv/)), Node 20+ and PostgreSQL 16+.

```bash
cp .env.example .env        # then put your contact address in USER_AGENT
make setup                  # Python and website dependencies
make up                     # Postgres in Docker (or: make db, for a local PostgreSQL install)
make pipeline               # crawl, stage, check links, score, aggregate (about 20 minutes)
make web                    # build the website
make serve                  # open http://localhost:8000
```

`make test` runs the Python tests, `make lint` runs ruff. The API is documented at
http://localhost:8000/api/docs.

## The website
- **The four scores**: how datasets spread from 0 to 100 on each score, with the headline finding.
- **Publishers as a city**: one 3D block per publisher, coloured by any score, with a week slider.
- **Publisher profile**: each score explained in a sentence from that publisher's own numbers,
  compared with the typical publisher, plus the datasets to improve first and what each one lacks.
  Profiles can be linked directly, e.g. `/#org=bfs`.
- **All publishers**: a sortable, searchable table that downloads as CSV.

## Weekly run

`.github/workflows/weekly.yml` runs the pipeline every Monday against a hosted Postgres and
publishes the site to GitHub Pages as static files. It stays idle until the repository
variables `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_DB`, `USER_AGENT` and the
secret `POSTGRES_PASSWORD` are set, and Pages is switched to "GitHub Actions".

## Limits
One link sampled per dataset. Harvested datasets are not in the publisher's hands.
Scores are a view, not a verdict.

## Credits
Data: opendata.swiss. Method inspired by the EU metadata quality assessment.
Non-commercial project.
