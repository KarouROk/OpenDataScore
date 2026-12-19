<h1 align="center">OpenDataScore CH</h1>

<p align="center">
  <b>How well kept is Switzerland's open data?</b><br>
  A weekly health check of every dataset on <a href="https://opendata.swiss">opendata.swiss</a>:
  is it up to date, does the link work, can you reuse it, is it described well?
</p>

<p align="center">
  <a href="https://github.com/KarouROk/OpenDataScore/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/KarouROk/OpenDataScore/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Python 3.12" src="https://img.shields.io/badge/python-3.12-3776AB">
  <img alt="PostgreSQL 16" src="https://img.shields.io/badge/postgres-16-4169E1">
  <img alt="dbt" src="https://img.shields.io/badge/dbt-models-FF694B">
  <img alt="Next.js" src="https://img.shields.io/badge/next.js-three.js-111111">
</p>

<p align="center">
  <img src="docs/images/home.png" alt="Home page of the OpenDataScore CH website" width="900">
</p>

> Scores measure metadata and link health only, never the quality of the data itself.
> They are a view, not a verdict.

## First run in numbers

Checked on 13 December 2026.

| | |
|---|---|
| **16,141** | datasets checked, from 155 publishers (97 with five or more datasets) |
| **90 / 100** | median overall score of a dataset |
| **37%** | declare how often they are updated; **54%** of those (with a date) are past their next expected update |
| **3.7%** | of sampled download links failed the first check (599 of 16,077), counted as broken only if they fail again the next week |
| **39%** | can be reused with no conditions; 56% ask you to name the source, 5% need permission for commercial use, 0.3% give no licence |

## The four scores

<img src="docs/images/scores.png" alt="Distribution of the four scores across all datasets" width="900">

Every dataset gets four scores from 0 to 100. The overall score is a weighted average, and a
publisher's score is the median of its datasets.

| Score | Question | Weight |
|---|---|---|
| Freshness | Is the dataset as up to date as it promises? | 30% |
| Links | Does the download link work? | 30% |
| Licence | How freely can the data be reused? | 20% |
| Completeness | Is it described well enough to find and use? | 20% |

When a part cannot be scored (for example, no update schedule), the other weights are scaled up
to fill the gap. The reasons behind each choice are in [docs/decisions.md](docs/decisions.md).

## Publishers in 3D

<img src="docs/images/publishers.png" alt="3D view with one block per publisher, grouped by level" width="900">

One block per publisher, grouped into Confederation, cantons, communes and others. Taller blocks
publish more datasets; darker blocks score higher. Colour by any of the four scores, step through
past weeks, or click a block to open that publisher's profile.

The website also has:

- **Publisher profiles**: each score explained in a sentence from that publisher's own numbers,
  next to the typical publisher, plus the datasets to improve first and what each one lacks.
  Profiles can be linked directly, e.g. `/#org=bfs`.
- **All publishers**: a sortable, searchable table that downloads as CSV.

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

### Built with

| Part | Tools |
|---|---|
| Crawler | Python 3.12, httpx (async) |
| Storage | PostgreSQL 16, raw responses as jsonb |
| Transform | dbt (staging and mart models) |
| Scoring | Pure Python functions, tested with pytest |
| API | FastAPI |
| Website | Next.js, React, Three.js, exported as static files |
| Quality | ruff, pytest, GitHub Actions |

## Run it locally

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

## Weekly run

`.github/workflows/weekly.yml` runs the pipeline every Monday against a hosted Postgres and
publishes the site to GitHub Pages as static files. It stays idle until the repository
variables `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_DB`, `USER_AGENT` and the
secret `POSTGRES_PASSWORD` are set, and Pages is switched to "GitHub Actions".

## Limits

- One link is sampled per dataset, so a dataset with several files is judged by one of them.
- Harvested datasets are copied from other catalogues and are not always in the publisher's hands.
- A score says how well a dataset is described and linked, not whether the data is right.

## Credits

Data from [opendata.swiss](https://opendata.swiss), the Swiss open government data portal.
Method inspired by the EU metadata quality assessment (MQA) of data.europa.eu.
Non-commercial project.
