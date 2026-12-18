"use client";

import { useEffect, useState } from "react";
import {
  loadOrgDetail,
  METRICS,
  METRIC_LABELS,
  type DatasetRow,
  type Metric,
  type Org,
  type OrgDetail,
} from "@/lib/data";
import { band, count, datasetUrl, FIELD_LABELS, median, orgUrl, plural, score } from "@/lib/format";
import { LEVELS, scoreColor } from "@/lib/skyline";

interface Props {
  org: Org;
  orgs: Org[];
  onClose(): void;
}

export default function OrgProfile({ org, orgs, onClose }: Props) {
  const [detail, setDetail] = useState<OrgDetail | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    setDetail(null);
    setShowAll(false);
    loadOrgDetail(org.slug).then(setDetail).catch(() => setDetail(null));
  }, [org.slug]);

  const typical = Object.fromEntries(
    METRICS.map((metric) => [metric, median(orgs.map((other) => other[metric]))]),
  ) as Record<Metric, number | null>;
  const datasets = detail ? (showAll ? detail.datasets : detail.datasets.slice(0, 6)) : [];

  return (
    <section className="profile" aria-label={`Profile of ${org.name}`}>
      <header className="profile-head">
        <div>
          <h3>{org.name}</h3>
          <p>
            {LEVELS[org.political_level] ?? "Other publishers"}, {plural(org.n_datasets, "dataset")}.{" "}
            <a href={orgUrl(org.slug)} target="_blank" rel="noreferrer">
              Open on opendata.swiss
            </a>
          </p>
        </div>
        <button className="button-quiet" onClick={onClose}>
          Close profile
        </button>
      </header>

      <div className="profile-body">
        <div className="profile-scores">
          <p className="profile-overall">
            <span
              className="profile-overall-value"
              style={{ background: scoreColor(org.overall), color: textOn(org.overall) }}
            >
              {score(org.overall)}
            </span>
            <span>
              Overall score, {band(org.overall)}. The typical publisher scores {score(typical.overall)}.
            </span>
          </p>
          <dl className="score-rows">
            {METRICS.filter((metric) => metric !== "overall").map((metric) => (
              <div key={metric} className="score-row">
                <dt>{METRIC_LABELS[metric]}</dt>
                <dd>
                  <span className="track">
                    <span
                      className="fill"
                      style={{ width: `${org[metric] ?? 0}%`, background: scoreColor(org[metric]) }}
                    />
                    {typical[metric] !== null && (
                      <span className="typical" style={{ left: `${typical[metric]}%` }} title="Typical publisher" />
                    )}
                  </span>
                  <span className="value">{score(org[metric])}</span>
                </dd>
                <p className="score-note">{detail ? explain(metric, org, detail) : " "}</p>
              </div>
            ))}
          </dl>
          <p className="key">
            <span className="typical-key" /> marks the typical publisher (the median of all {orgs.length}).
          </p>
        </div>

        <div className="profile-datasets">
          <h4>Where to start</h4>
          <p className="muted">The datasets with the lowest overall score, and what holds them back.</p>
          {!detail && <p className="muted">Loading datasets…</p>}
          <ol className="dataset-list">
            {datasets.map((dataset) => (
              <li key={dataset.name}>
                <span
                  className="dataset-score"
                  style={{ background: scoreColor(dataset.overall), color: textOn(dataset.overall) }}
                >
                  {score(dataset.overall)}
                </span>
                <div>
                  <a href={datasetUrl(dataset.name)} target="_blank" rel="noreferrer">
                    {dataset.title || dataset.name}
                  </a>
                  <ul className="issues">
                    {issues(dataset).map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ol>
          {detail && detail.datasets.length > 6 && (
            <button className="button-quiet" onClick={() => setShowAll(!showAll)}>
              {showAll ? "Show fewer" : `Show all ${detail.datasets.length}`}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

// One plain sentence per score, built from this publisher's own counts.
function explain(metric: Metric, org: Org, detail: OrgDetail): string {
  const { issues, missing } = detail;
  const n = issues.n_datasets;
  if (metric === "fresh") {
    if (org.n_fresh === 0) return "None of its datasets give both an update schedule and a date.";
    return `${count(org.n_fresh)} of ${count(n)} datasets can be checked; ${count(issues.overdue)} are past their expected update.`;
  }
  if (metric === "links") {
    const failed = issues.link_failed_once + issues.link_broken;
    if (failed === 0) return "Every checked download link answered.";
    return `${plural(failed, "link")} failed${issues.link_broken ? `, ${count(issues.link_broken)} two weeks in a row` : " this week"}.`;
  }
  if (metric === "licence") {
    if (issues.no_licence) return `${plural(issues.no_licence, "dataset")} without a licence.`;
    if (issues.needs_permission) return `${count(issues.needs_permission)} datasets need permission for commercial use.`;
    return "All datasets can be reused freely or by naming the source.";
  }
  const [field, times] = Object.entries(missing).sort((a, b) => b[1] - a[1])[0] ?? [];
  if (!field) return "Every dataset has the full checklist.";
  return `Most often missing: ${FIELD_LABELS[field]} (${count(times)} of ${count(n)} datasets).`;
}

function issues(dataset: DatasetRow): string[] {
  const found: string[] = [];
  if (dataset.expected_days === null) found.push("No update schedule");
  else if (dataset.fresh !== null && dataset.fresh < 100) found.push("Past its expected update");
  if (dataset.link_status === "broken") found.push("Link broken");
  if (dataset.link_status === "failed_once") found.push("Link failed this week");
  if (dataset.licence_terms === "terms_ask" || dataset.licence_terms === "terms_by_ask")
    found.push("Commercial use needs permission");
  if (!dataset.licence_terms) found.push("No licence");
  if (dataset.missing.length)
    found.push(`Missing ${dataset.missing.map((field) => FIELD_LABELS[field]).join(", ")}`);
  return found;
}

// Pale blues need dark text, deep blues need white.
function textOn(value: number | null): string {
  return (value ?? 0) >= 50 ? "#ffffff" : "#14212e";
}
