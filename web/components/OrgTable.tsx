"use client";

import { useMemo, useState } from "react";
import { METRICS, METRIC_LABELS, type Org } from "@/lib/data";
import { score } from "@/lib/format";
import { LEVELS, scoreColor } from "@/lib/skyline";

type Column = "name" | "political_level" | "n_datasets" | (typeof METRICS)[number];

interface Props {
  orgs: Org[];
  selected: string | null;
  onSelect(slug: string): void;
}

export default function OrgTable({ orgs, selected, onSelect }: Props) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ column: Column; descending: boolean }>({
    column: "name",
    descending: false,
  });

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matching = orgs.filter((org) => org.name.toLowerCase().includes(needle));
    const direction = sort.descending ? -1 : 1;
    return matching.sort((a, b) => {
      const left = a[sort.column];
      const right = b[sort.column];
      if (left === right) return a.name.localeCompare(b.name);
      if (left === null) return 1; // missing values always go last
      if (right === null) return -1;
      return (left < right ? -1 : 1) * direction;
    });
  }, [orgs, query, sort]);

  function header(column: Column, label: string, numeric = false) {
    const active = sort.column === column;
    return (
      <th
        className={numeric ? "num" : undefined}
        aria-sort={active ? (sort.descending ? "descending" : "ascending") : "none"}
      >
        <button
          onClick={() =>
            setSort({ column, descending: active ? !sort.descending : numeric })
          }
        >
          {label}
          <span className="sort-mark">{active ? (sort.descending ? "↓" : "↑") : ""}</span>
        </button>
      </th>
    );
  }

  return (
    <>
      <div className="table-tools">
        <input
          type="search"
          placeholder="Find a publisher"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Find a publisher"
        />
        <span className="muted">
          {rows.length} of {orgs.length} publishers
        </span>
        <button className="button-quiet table-download" onClick={() => downloadCsv(rows)}>
          Download as CSV
        </button>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {header("name", "Publisher")}
              {header("political_level", "Level")}
              {header("n_datasets", "Datasets", true)}
              {METRICS.map((metric) => header(metric, METRIC_LABELS[metric], true))}
            </tr>
          </thead>
          <tbody>
            {rows.map((org) => (
              <tr key={org.slug} className={org.slug === selected ? "is-selected" : undefined}>
                <td>
                  <button className="row-link" onClick={() => onSelect(org.slug)}>
                    {org.name}
                  </button>
                </td>
                <td className="muted">{LEVELS[org.political_level] ?? "Other"}</td>
                <td className="num">{org.n_datasets}</td>
                {METRICS.map((metric) => (
                  <td key={metric} className="num">
                    <span className="swatch" style={{ background: scoreColor(org[metric]) }} />
                    {score(org[metric])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

// Builds the file in the browser from the rows on screen, so filters and sorting carry over.
function downloadCsv(rows: Org[]): void {
  const header = ["publisher", "level", "datasets", ...METRICS];
  const lines = rows.map((org) =>
    [org.name, org.political_level, org.n_datasets, ...METRICS.map((metric) => org[metric] ?? "")]
      .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
      .join(","),
  );
  const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "opendatascore-publishers.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}
