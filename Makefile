# Settings come from .env, so make, Python and dbt all read the same values.
-include .env
export

PY := .venv/bin/python
DBT := cd dbt && ../.venv/bin/dbt
PG_BIN ?= /Library/PostgreSQL/18/bin

.PHONY: setup up down db db-stop crawl staging links score marts pipeline web serve test lint inspect

setup:
	uv venv --python 3.12 .venv
	uv pip install --python $(PY) -r requirements.txt
	cd web && npm install

# Database option 1: Docker.
up:
	docker compose up -d
down:
	docker compose down

# Database option 2: a private Postgres in .pgdata, using an installed PostgreSQL (no Docker).
db:
	@test -d .pgdata || $(PG_BIN)/initdb -D .pgdata -U $(POSTGRES_USER) --auth=trust -E UTF8 --locale=C
	@$(PG_BIN)/pg_ctl -D .pgdata status >/dev/null || \
		$(PG_BIN)/pg_ctl -D .pgdata -o "-p $(POSTGRES_PORT) -k /tmp" -l .pgdata/server.log start
	@$(PG_BIN)/createdb -h localhost -p $(POSTGRES_PORT) -U $(POSTGRES_USER) $(POSTGRES_DB) 2>/dev/null || true
db-stop:
	$(PG_BIN)/pg_ctl -D .pgdata stop

# The weekly pipeline, in order.
crawl:
	$(PY) -m crawler.crawl
staging:
	$(DBT) build --select staging --profiles-dir .
links:
	$(PY) -m crawler.links
score:
	$(PY) -m crawler.score
marts:
	$(DBT) build --select marts --profiles-dir .
pipeline: crawl staging links score marts

# The website: build it once, then the API serves it on http://localhost:8000
web:
	cd web && npm run build
serve:
	$(PY) -m uvicorn api.main:app --port 8000

test:
	$(PY) -m pytest -q
lint:
	$(PY) -m ruff check . && $(PY) -m ruff format --check .
inspect:
	$(PY) scripts/inspect_api.py
