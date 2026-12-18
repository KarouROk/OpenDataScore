-- One row per resource (file or service) of each dataset.
select
    run_id,
    dataset->>'id' as dataset_id,
    resource->>'id' as resource_id,
    (resource->>'position')::int as position,
    nullif(trim(resource->>'url'), '') as url,
    nullif(trim(resource->>'download_url'), '') as download_url,
    nullif(resource->>'format', '') as format,
    nullif(resource->>'media_type', '') as media_type,
    -- https://opendata.swiss/terms-of-use#terms_by -> terms_by
    nullif(regexp_replace(resource->>'license', '^.*#', ''), '') as licence
from {{ ref('base_latest_datasets') }}
cross join jsonb_array_elements(dataset->'resources') as resource
