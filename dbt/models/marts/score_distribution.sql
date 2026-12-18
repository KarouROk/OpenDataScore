-- How many datasets fall in each band of 10 points, per score and run. Drives the bar charts.
with scores as (
    select run_id, 'overall' as metric, overall as value from {{ source('scored', 'dataset_scores') }}
    union all
    select run_id, 'fresh', fresh from {{ source('scored', 'dataset_scores') }}
    union all
    select run_id, 'links', links from {{ source('scored', 'dataset_scores') }}
    union all
    select run_id, 'licence', licence from {{ source('scored', 'dataset_scores') }}
    union all
    select run_id, 'completeness', completeness from {{ source('scored', 'dataset_scores') }}
)

select
    run_id,
    metric,
    -- 0-9 is band 0, ... 90-100 is band 9, so a perfect 100 shares the top band.
    least(floor(value / 10), 9)::int as band,
    count(*) as n_datasets
from scores
where value is not null
group by run_id, metric, band
