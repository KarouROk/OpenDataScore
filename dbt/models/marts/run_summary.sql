-- One row per run: the headline numbers for the README and the website.
with orgs as (
    select run_id, count(*) as n_orgs
    from {{ ref('org_scores') }}
    group by run_id
)

select
    scores.run_id,
    runs.started_at::date as run_date,
    count(*) as n_datasets,
    max(orgs.n_orgs) as n_orgs,
    round(100.0 * count(*) filter (where expected_days is not null) / count(*), 1)::float as pct_declared,
    round(100.0 * count(*) filter (where fresh < 100) / nullif(count(fresh), 0), 1)::float as pct_overdue,
    count(*) filter (where link_status in ('ok', 'broken')) as links_confirmed,
    count(*) filter (where link_status = 'failed_once') as links_failed_once,
    round(
        100.0 * count(*) filter (where link_status = 'broken')
        / nullif(count(*) filter (where link_status in ('ok', 'broken')), 0), 1
    )::float as pct_broken,
    round(100.0 * count(*) filter (where licence_terms = 'terms_open') / count(*), 1)::float as pct_open,
    round(100.0 * count(*) filter (where licence_terms = 'terms_by') / count(*), 1)::float as pct_by,
    round(100.0 * count(*) filter (where licence_terms in ('terms_ask', 'terms_by_ask')) / count(*), 1)::float
        as pct_ask,
    round(100.0 * count(*) filter (where licence = 0) / count(*), 1)::float as pct_missing,
    round(percentile_cont(0.5) within group (order by overall)::numeric, 1)::float as overall
from {{ source('scored', 'dataset_scores') }} as scores
join {{ source('raw', 'runs') }} as runs using (run_id)
left join orgs using (run_id)
group by scores.run_id, runs.started_at
