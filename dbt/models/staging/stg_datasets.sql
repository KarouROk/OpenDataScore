-- One row per dataset. Field paths come from docs/fields.md.
select
    run_id,
    dataset->>'id' as dataset_id,
    dataset->>'name' as dataset_name,
    {{ localized("dataset->'title'") }} as title,
    dataset->'organization'->>'name' as org_slug,
    {{ localized("dataset->'organization'->'title'") }} as org_title,
    dataset->'organization'->>'political_level' as political_level,
    nullif(regexp_replace(dataset->>'accrual_periodicity', '^.*/', ''), '') as frequency,
    {{ safe_date("dataset->>'modified'") }} as modified_date,
    {{ safe_date("dataset->>'issued'") }} as issued_date,
    jsonb_path_exists(dataset, '$.description.* ? (@ != "")') as has_description,
    jsonb_path_exists(dataset, '$.keywords.*[*]') as has_keywords,
    jsonb_path_exists(dataset, '$.groups[*]') as has_theme,
    coalesce(dataset->>'spatial', '') <> '' as has_spatial,
    jsonb_path_exists(dataset, '$.temporals[*]') as has_temporal,
    jsonb_path_exists(dataset, '$.contact_points[*] ? (@.email != "" || @.name != "")') as has_contact,
    -- A landing page (HTML) is not a data format, so it does not count.
    jsonb_path_exists(
        dataset,
        '$.resources[*] ? ((@.format != "" && @.format != "HTML")
                           || (@.media_type != "" && @.media_type != "text/html"))'
    ) as has_format,
    jsonb_array_length(dataset->'resources') as n_resources
from {{ ref('base_latest_datasets') }}
