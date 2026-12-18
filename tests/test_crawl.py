import httpx
import pytest

from crawler import crawl


@pytest.fixture(autouse=True)
def no_waiting(monkeypatch):
    monkeypatch.setenv("USER_AGENT", "test-agent")
    monkeypatch.setattr(crawl.time, "sleep", lambda seconds: None)


def client_with(handler) -> httpx.Client:
    return crawl.make_client(httpx.MockTransport(handler))


def test_fetch_page_sends_user_agent_and_paging_params():
    seen = []

    def handler(request):
        seen.append(request)
        return httpx.Response(200, text='{"result": {"count": 0, "results": []}}')

    crawl.fetch_page(client_with(handler), org="bfs", start=2000)
    params = seen[0].url.params
    assert seen[0].headers["User-Agent"] == "test-agent"
    assert params["fq"] == 'organization:"bfs"'
    assert (params["start"], params["rows"], params["sort"]) == (
        "2000",
        "1000",
        "id asc",
    )


def test_list_organisations_reads_the_facet_counts():
    body = '{"result": {"count": 7, "facets": {"organization": {"bfs": 5, "zh": 2}}}}'
    client = client_with(lambda request: httpx.Response(200, text=body))
    assert crawl.list_organisations(client) == (7, {"bfs": 5, "zh": 2})


def test_get_retries_after_server_error():
    answers = iter([httpx.Response(503), httpx.Response(200, text="ok")])
    assert crawl.get(client_with(lambda request: next(answers)), {}) == "ok"


def test_get_gives_up_after_all_retries():
    with pytest.raises(httpx.HTTPStatusError):
        crawl.get(client_with(lambda request: httpx.Response(500)), {})


def test_429_waits_for_retry_after():
    response = httpx.Response(
        429, headers={"Retry-After": "30"}, request=httpx.Request("GET", "http://x")
    )
    error = httpx.HTTPStatusError(
        "slow down", request=response.request, response=response
    )
    assert crawl.wait_seconds(error, attempt=1) == 30
