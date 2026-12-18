-- One row per organisation per run, for organisations with 5 or more datasets.
-- Medians, so one unusual dataset does not move an organisation's score much.
select
    run_id,
    org_slug,
    max(org_title) as org_title,
    max(political_level) as political_level,
    count(*) as n_datasets,
    count(fresh) as n_fresh,
    count(links) as n_links,
    round(percentile_cont(0.5) within group (order by fresh)::numeric, 1)::float as fresh,
    round(percentile_cont(0.5) within group (order by links)::numeric, 1)::float as links,
    round(percentile_cont(0.5) within group (order by licence)::numeric, 1)::float as licence,
    round(percentile_cont(0.5) within group (order by completeness)::numeric, 1)::float as completeness,
    round(percentile_cont(0.5) within group (order by overall)::numeric, 1)::float as overall
from {{ source('scored', 'dataset_scores') }}
group by run_id, org_slug
having count(*) >= 5
