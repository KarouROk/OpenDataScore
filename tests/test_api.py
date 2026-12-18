from fastapi.testclient import TestClient

from api import main

ORG_ROWS = [
    {
        "slug": "bfs",
        "run_id": 1,
        "fresh": 50,
        "links": 100,
        "licence": 75,
        "completeness": 80,
        "overall": 70,
    },
    {
        "slug": "bfs",
        "run_id": 2,
        "fresh": 60,
        "links": 100,
        "licence": 75,
        "completeness": 80,
        "overall": 73,
    },
]
RUN_ROWS = [{"run_id": 1, "overall": 70}, {"run_id": 2, "overall": 73}]


def fake_fetch_all(sql, params=None):
    return [dict(row) for row in (ORG_ROWS if "org_scores" in sql else RUN_ROWS)]


def test_history_groups_scores_by_organisation(monkeypatch):
    monkeypatch.setattr(main, "fetch_all", fake_fetch_all)
    body = TestClient(main.app).get("/api/history").json()
    assert body["runs"] == RUN_ROWS
    assert [row["overall"] for row in body["orgs"]["bfs"]] == [70, 73]
    assert "slug" not in body["orgs"]["bfs"][0]


def test_summary_is_404_before_the_first_run(monkeypatch):
    monkeypatch.setattr(main, "fetch_all", lambda sql, params=None: [])
    assert TestClient(main.app).get("/api/summary").status_code == 404


def test_distribution_fills_empty_bands_with_zero(monkeypatch):
    rows = [{"metric": "overall", "band": 9, "n_datasets": 40}]
    monkeypatch.setattr(main, "fetch_all", lambda sql, params=None: rows)
    body = TestClient(main.app).get("/api/distribution").json()
    assert body == {"overall": [0, 0, 0, 0, 0, 0, 0, 0, 0, 40]}


def test_unknown_publisher_is_404(monkeypatch):
    monkeypatch.setattr(main, "fetch_all", lambda sql, params=None: [{"n_datasets": 0}])
    assert TestClient(main.app).get("/api/orgs/nobody").status_code == 404
