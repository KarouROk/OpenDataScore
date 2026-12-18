{# Use "staging" and "marts" as schema names, not dbt's default "public_staging". #}
{% macro generate_schema_name(custom_schema_name, node) -%}
    {{ custom_schema_name or target.schema }}
{%- endmacro %}
