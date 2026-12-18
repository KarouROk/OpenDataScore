"""Page through package_search and store every response untouched in raw.package_pages."""

import json
import os
import time

import httpx

from crawler.db import connect, create_schema

API = "https://ckan.opendata.swiss/api/3/action/package_search"
ROWS = 1000  # the portal caps rows at 1000 per request
MAX_START = (
    10_000  # the portal refuses start >= 10000, so we crawl one organisation at a time
)
PAUSE = 1.0  # seconds between requests
RETRIES = 5
RETRY_WAIT = 10.0

UNIQUE_SQL = """
select count(distinct d->>'id')
from raw.package_pages, jsonb_array_elements(payload->'result'->'results') d
where run_id = %s
"""


def make_client(transport: httpx.BaseTransport | None = None) -> httpx.Client:
    return httpx.Client(
        headers={"User-Agent": os.environ["USER_AGENT"]},
        timeout=60,
        follow_redirects=True,
        transport=transport,
    )


def wait_seconds(error: httpx.HTTPError, attempt: int) -> float:
    # 429 means "slow down": honour Retry-After if the server sends it, else wait a minute.
    if isinstance(error, httpx.HTTPStatusError) and error.response.status_code == 429:
        retry_after = error.response.headers.get("Retry-After", "")
        return float(retry_after) if retry_after.isdigit() else 60.0
    return RETRY_WAIT * attempt


def get(client: httpx.Client, params: dict) -> str:
    for attempt in range(1, RETRIES + 1):
        try:
            response = client.get(API, params=params)
            response.raise_for_status()
            return response.text
        except httpx.HTTPError as error:
            if attempt == RETRIES:
                raise
            wait = wait_seconds(error, attempt)
            print(
                f"  attempt {attempt} failed ({type(error).__name__}), waiting {wait:.0f} s"
            )
            time.sleep(wait)


def list_organisations(client: httpx.Client) -> tuple[int, dict[str, int]]:
    """Total dataset count and the number of datasets per organisation."""
    params = {"rows": 0, "facet.field": '["organization"]', "facet.limit": -1}
    result = json.loads(get(client, params))["result"]
    return result["count"], result["facets"]["organization"]


def org_filter(org: str) -> str:
    return f'organization:"{org}"'


def fetch_page(client: httpx.Client, org: str, start: int) -> str:
    # Sorting by id keeps page boundaries stable while we page through.
    return get(
        client, {"fq": org_filter(org), "rows": ROWS, "start": start, "sort": "id asc"}
    )


def start_run(conn) -> int:
    run_id = conn.execute(
        "insert into raw.runs default values returning run_id"
    ).fetchone()[0]
    conn.commit()
    return run_id


def save_page(conn, run_id: int, page_no: int, query: str, text: str) -> None:
    conn.execute(
        """insert into raw.package_pages (run_id, page_no, query, payload)
           values (%s, %s, %s, %s::jsonb)
           on conflict (run_id, page_no) do nothing""",
        (run_id, page_no, query, text),
    )
    conn.commit()


def finish_run(conn, run_id: int, count: int) -> None:
    conn.execute(
        "update raw.runs set finished_at = now(), dataset_count = %s where run_id = %s",
        (count, run_id),
    )
    conn.commit()


def crawl(conn, client: httpx.Client) -> tuple[int, int]:
    run_id = start_run(conn)
    count, orgs = list_organisations(client)
    too_big = [org for org, n in orgs.items() if n > MAX_START]
    if too_big:
        raise SystemExit(
            f"organisations over the paging limit, split them further: {too_big}"
        )
    print(f"run {run_id}: {count} datasets in {len(orgs)} organisations")
    page_no = 0
    for org, expected in sorted(orgs.items()):
        for start in range(0, expected, ROWS):
            time.sleep(PAUSE)
            save_page(
                conn, run_id, page_no, org_filter(org), fetch_page(client, org, start)
            )
            page_no += 1
            if page_no % 25 == 0:
                print(f"  {page_no} pages stored")
    finish_run(conn, run_id, count)
    return run_id, count


def prune_raw(conn, keep: int) -> None:
    # One run is about 80 MB of raw pages. A small hosted database keeps only the latest
    # runs' pages; scores and link checks of every run stay.
    conn.execute(
        """delete from raw.package_pages where run_id not in (
               select run_id from raw.runs where finished_at is not null
               order by run_id desc limit %s)""",
        (keep,),
    )
    conn.commit()


def main() -> None:
    with connect() as conn, make_client() as client:
        create_schema(conn)
        run_id, count = crawl(conn, client)
        unique = conn.execute(UNIQUE_SQL, (run_id,)).fetchone()[0]
        print(f"run {run_id}: {unique} unique datasets stored, API reported {count}")
        if os.getenv("KEEP_RAW_RUNS"):
            prune_raw(conn, int(os.environ["KEEP_RAW_RUNS"]))


if __name__ == "__main__":
    main()
