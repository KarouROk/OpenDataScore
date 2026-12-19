"""Check one resource link per dataset of the latest run and store results in raw.link_checks."""

import asyncio
import os
from collections import defaultdict
from urllib.parse import urldefrag, urlsplit

import httpx

from crawler.db import connect

PER_HOST = 5  # at most 5 requests in flight per host
HOST_PAUSE = (
    1.0  # each slot rests 1 s after a request, so one host sees at most 5 requests/s
)
TIMEOUT = 10.0
RETRY_WAIT = 2.0

# Prefer a direct download over an access page, then the first resource in the list.
TARGETS_SQL = """
select distinct on (dataset_id)
    run_id, dataset_id, coalesce(download_url, url) as url
from staging.stg_resources
where coalesce(download_url, url) ~* '^https?://'
order by dataset_id, download_url is null, position
"""


def make_client(transport: httpx.AsyncBaseTransport | None = None) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        headers={"User-Agent": os.environ["USER_AGENT"]},
        # pool=None: waiting for a free connection is not the remote server's fault.
        timeout=httpx.Timeout(TIMEOUT, pool=None),
        limits=httpx.Limits(max_connections=50),
        follow_redirects=True,
        transport=transport,
    )


async def request_status(client: httpx.AsyncClient, url: str) -> int:
    # A #fragment never reaches the server, and httpx fails on some when following redirects.
    url = urldefrag(url).url
    response = await client.head(url)
    if response.status_code >= 400:
        # Some servers refuse HEAD but answer GET. Streaming stops after the headers,
        # so the file itself is never downloaded.
        async with client.stream("GET", url) as response:
            pass
    return response.status_code


async def check(client: httpx.AsyncClient, url: str) -> tuple[int | None, str | None]:
    """Return (status code, error name), with one retry for errors and 5xx answers."""
    for attempt in range(2):
        try:
            status = await request_status(client, url)
            if status < 500 or attempt == 1:
                return status, None
        # InvalidURL and ValueError come from malformed links; they are results, not crashes.
        except (httpx.HTTPError, httpx.InvalidURL, ValueError) as error:
            if attempt == 1:
                return None, type(error).__name__
        await asyncio.sleep(RETRY_WAIT)


async def check_politely(
    client, slots: dict, url: str
) -> tuple[int | None, str | None]:
    async with slots[urlsplit(url).hostname]:
        result = await check(client, url)
        await asyncio.sleep(HOST_PAUSE)
    return result


async def check_all(
    urls: list[str], transport=None
) -> dict[str, tuple[int | None, str | None]]:
    slots = defaultdict(lambda: asyncio.Semaphore(PER_HOST))
    done = 0

    async def check_and_count(client, url):
        nonlocal done
        result = await check_politely(client, slots, url)
        done += 1
        if done % 1000 == 0:
            print(f"  {done} of {len(urls)} checked")
        return result

    async with make_client(transport) as client:
        results = await asyncio.gather(*(check_and_count(client, url) for url in urls))
    return dict(zip(urls, results))


def is_ok(status: int | None) -> bool:
    return status is not None and status < 400


def save(conn, targets: list[tuple], results: dict) -> None:
    run_id = targets[0][0]
    with conn.transaction():
        # Deleting first makes a re-run of the same run replace its rows instead of failing.
        conn.execute("delete from raw.link_checks where run_id = %s", (run_id,))
        with conn.cursor().copy(
            "copy raw.link_checks (run_id, dataset_id, url, status_code, ok, error) from stdin"
        ) as copy:
            for run_id, dataset_id, url in targets:
                status, error = results[url]
                copy.write_row((run_id, dataset_id, url, status, is_ok(status), error))


def main() -> None:
    with connect() as conn:
        targets = conn.execute(TARGETS_SQL).fetchall()
    # Several datasets can share a URL: check each URL once.
    urls = sorted({url for _, _, url in targets})
    hosts = {urlsplit(url).hostname for url in urls}
    print(
        f"checking {len(urls)} links on {len(hosts)} hosts for {len(targets)} datasets"
    )
    results = asyncio.run(check_all(urls))
    # A fresh connection: hosted databases drop one left idle during the long check.
    with connect() as conn:
        save(conn, targets, results)
    failed = sum(not is_ok(status) for status, _ in results.values())
    print(f"run {targets[0][0]}: {len(urls) - failed} ok, {failed} failed")


if __name__ == "__main__":
    main()
