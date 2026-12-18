{# Titles come in four languages; take the first one that is filled in. #}
{% macro localized(field) -%}
    coalesce(
        nullif({{ field }}->>'en', ''),
        nullif({{ field }}->>'de', ''),
        nullif({{ field }}->>'fr', ''),
        nullif({{ field }}->>'it', '')
    )
{%- endmacro %}

{# Dates arrive as text in several ISO shapes; keep the day, and NULL if it is not a real date. #}
{% macro safe_date(text_value) -%}
    case when pg_input_is_valid(left({{ text_value }}, 10), 'date') then left({{ text_value }}, 10)::date end
{%- endmacro %}
