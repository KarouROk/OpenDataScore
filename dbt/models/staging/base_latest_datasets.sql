{{ config(materialized='ephemeral') }}

-- One jsonb document per dataset from the latest finished run.
-- Unfinished runs (a crash halfway) are ignored, and a dataset that shows up on two pages
-- because the catalogue changed during the crawl is kept once.
with latest_run as (
    select max(run_id) as run_id
    from {{ source('raw', 'runs') }}
    where finished_at is not null
)

select distinct on (dataset->>'id')
    pages.run_id,
    dataset
from {{ source('raw', 'package_pages') }} as pages
join latest_run using (run_id)
cross join jsonb_array_elements(pages.payload->'result'->'results') as dataset
order by dataset->>'id', pages.page_no
