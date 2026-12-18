-- Tables written by Python. dbt builds everything in the staging schema and the rest of marts.
create schema if not exists raw;
create schema if not exists marts;

create table if not exists raw.runs (
    run_id        bigint generated always as identity primary key,
    started_at    timestamptz not null default now(),
    finished_at   timestamptz,
    dataset_count integer
);

create table if not exists raw.package_pages (
    run_id     bigint not null references raw.runs,
    page_no    integer not null,
    query      text not null,
    fetched_at timestamptz not null default now(),
    payload    jsonb not null,
    primary key (run_id, page_no)
);

create table if not exists raw.link_checks (
    run_id      bigint not null references raw.runs,
    dataset_id  text not null,
    url         text not null,
    status_code integer,
    ok          boolean not null,
    error       text,
    checked_at  timestamptz not null default now(),
    primary key (run_id, dataset_id)
);

create table if not exists marts.dataset_scores (
    run_id          bigint not null references raw.runs,
    dataset_id      text not null,
    dataset_name    text not null,
    title           text,
    org_slug        text not null,
    org_title       text,
    political_level text,
    expected_days   integer,
    last_change     date,
    link_status     text,
    licence_terms   text,
    fresh           real,
    links           real,
    licence         real not null,
    completeness    real not null,
    overall         real not null,
    missing         text[] not null default '{}',
    primary key (run_id, dataset_id)
);

-- Added after the first runs; lets older databases catch up.
alter table marts.dataset_scores add column if not exists missing text[] not null default '{}';
