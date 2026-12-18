import asyncio

import httpx
import pytest

from crawler import links


@pytest.fixture(autouse=True)
def fast(monkeypatch):
    monkeypatch.setenv("USER_AGENT", "test-agent")
    monkeypatch.setattr(links, "HOST_PAUSE", 0)
    monkeypatch.setattr(links, "RETRY_WAIT", 0)


def run(urls, handler):
    return asyncio.run(links.check_all(urls, httpx.MockTransport(handler)))


def test_ok_link():
    assert run(["https://a.ch/file.csv"], lambda r: httpx.Response(200)) == {
        "https://a.ch/file.csv": (200, None)
    }


def test_falls_back_to_get_when_head_is_refused():
    def handler(request):
        return httpx.Response(405 if request.method == "HEAD" else 200)

    assert run(["https://a.ch/x"], handler)["https://a.ch/x"] == (200, None)


def test_follows_redirects():
    def handler(request):
        if request.url.path == "/old":
            return httpx.Response(301, headers={"Location": "https://a.ch/new"})
        return httpx.Response(200)

    assert run(["https://a.ch/old"], handler)["https://a.ch/old"] == (200, None)


def test_retries_once_after_server_error():
    # HEAD and GET of the first try fail, the retry's HEAD succeeds.
    answers = iter([503, 503, 200])
    result = run(["https://a.ch/x"], lambda r: httpx.Response(next(answers)))
    assert result["https://a.ch/x"] == (200, None)


def test_connection_error_is_recorded_not_raised():
    def handler(request):
        raise httpx.ConnectError("refused", request=request)

    assert run(["https://down.ch/x"], handler)["https://down.ch/x"] == (
        None,
        "ConnectError",
    )


def test_at_most_five_requests_per_host_at_once():
    in_flight, peak = 0, 0

    async def handler(request):
        nonlocal in_flight, peak
        in_flight += 1
        peak = max(peak, in_flight)
        await asyncio.sleep(0.01)
        in_flight -= 1
        return httpx.Response(200)

    run([f"https://a.ch/{n}" for n in range(20)], handler)
    assert peak == links.PER_HOST


def test_is_ok():
    assert links.is_ok(200) and links.is_ok(302)
    assert not links.is_ok(404) and not links.is_ok(None)


def test_fragment_is_not_sent():
    seen = []

    def handler(request):
        seen.append(str(request.url))
        return httpx.Response(200)

    run(["https://a.ch/sparql#query=DESCRIBE%0A"], handler)
    assert seen == ["https://a.ch/sparql"]
