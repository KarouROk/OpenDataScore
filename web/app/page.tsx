"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Method from "@/components/Method";
import OrgProfile from "@/components/OrgProfile";
import OrgTable from "@/components/OrgTable";
import ScoreCharts from "@/components/ScoreCharts";
import Skyline3D from "@/components/Skyline3D";
import {
  loadAll,
  loadDistribution,
  METRICS,
  METRIC_LABELS,
  type Distribution,
  type History,
  type Metric,
  type Org,
  type Summary,
} from "@/lib/data";
import { count, longDate, percent, score, shortDate } from "@/lib/format";
import { NO_SCORE, scoreColor } from "@/lib/skyline";

interface Data {
  summary: Summary;
  orgs: Org[];
  history: History;
  distribution: Distribution;
}

// The latest organisation list with the scores of one chosen run swapped in.
function orgsForRun(data: Data, runId: number): Org[] {
  return data.orgs.map((org) => {
    const past = data.history.orgs[org.slug]?.find((entry) => entry.run_id === runId);
    if (past) return { ...org, ...past };
    return { ...org, n_datasets: 0, overall: null, fresh: null, links: null, licence: null, completeness: null };
  });
}

// A publisher can be linked to directly: /#org=bfs
function slugFromHash(): string | null {
  return new URLSearchParams(window.location.hash.slice(1)).get("org");
}

export default function Page() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [metric, setMetric] = useState<Metric>("overall");
  const [runIndex, setRunIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([loadAll(), loadDistribution()])
      .then(([loaded, distribution]) => {
        setData({ ...loaded, distribution });
        setRunIndex(loaded.history.runs.length - 1);
        setSelected(slugFromHash());
      })
      .catch((reason: Error) => setError(reason.message));
  }, []);

  const select = useCallback((slug: string | null) => {
    setSelected(slug);
    history.replaceState(null, "", slug ? `#org=${slug}` : window.location.pathname);
    if (slug) requestAnimationFrame(() => document.getElementById("profile")?.scrollIntoView({ behavior: "smooth" }));
  }, []);

  const runs = data?.history.runs ?? [];
  const run = runs[runIndex];
  const orgs = useMemo(() => (data && run ? orgsForRun(data, run.run_id) : []), [data, run]);
  const selectedOrg = orgs.find((org) => org.slug === selected);

  if (error) {
    return (
      <main className="page">
        <p className="notice">
          The scores could not be loaded ({error}). Running it on your own computer? Start the
          database with <code>make db</code> and the server with <code>make serve</code>.
        </p>
      </main>
    );
  }
  if (!data || !run) return <main className="page notice">Loading the latest scores…</main>;

  const { summary } = data;
  return (
    <>
      <nav className="topbar">
        <div className="topbar-inner">
          <a className="wordmark" href="#top">
            <span className="cross" aria-hidden />
            OpenDataScore CH
          </a>
          <div className="topbar-links">
            <a href="#scores">Scores</a>
            <a href="#publishers">Publishers</a>
            <a href="#table">Table</a>
            <a href="#method">Method</a>
          </div>
        </div>
      </nav>

      <main className="page" id="top">
        <header className="hero">
          <h1>How well kept is Switzerland&apos;s open data?</h1>
          <p className="hero-answer">
            We checked all <strong>{count(summary.n_datasets)} datasets</strong> on
            opendata.swiss. The typical one scores <strong>{score(summary.overall)} out of 100</strong>.{" "}
            <strong>{percent(summary.pct_declared)}</strong> say how often they will be updated,
            and <strong>{percent(summary.pct_overdue)}</strong> of those are overdue.{" "}
            <strong>{percent(summary.pct_open)}</strong> can be reused without any conditions.
          </p>
          <p className="hero-meta">Last checked on {longDate(summary.run_date)}. The check runs every Monday.</p>
        </header>

        <ol className="steps" aria-label="How it works">
          <li>
            <strong>Read</strong>
            <span>The description of every dataset is downloaded from the opendata.swiss catalogue.</span>
          </li>
          <li>
            <strong>Check</strong>
            <span>One download link per dataset is opened to see if it still works.</span>
          </li>
          <li>
            <strong>Score</strong>
            <span>Each dataset gets four scores from 0 to 100, then each publisher gets the median of its datasets.</span>
          </li>
        </ol>

        <section className="band" id="scores">
          <div className="section-head">
            <h2>The four scores</h2>
            <p>
              Each bar counts datasets with a score in that range. Hover a bar to see the number.
            </p>
          </div>
          <ScoreCharts distribution={data.distribution} summary={summary} />
        </section>

        <section className="block" id="publishers">
          <div className="section-head">
            <h2>{count(summary.n_orgs)} publishers in 3D</h2>
            <p>
              One block per publisher with five or more datasets, grouped by federal, cantonal,
              communal and other publishers. Taller blocks publish more datasets; darker blocks
              score higher. Drag to turn, scroll to zoom, click a block to open its profile.
            </p>
          </div>

          <div className="controls">
            <div className="segmented" role="radiogroup" aria-label="Colour blocks by">
              <span className="control-label">Colour by</span>
              {METRICS.map((option) => (
                <button
                  key={option}
                  role="radio"
                  aria-checked={metric === option}
                  className={metric === option ? "is-active" : undefined}
                  onClick={() => setMetric(option)}
                >
                  {METRIC_LABELS[option]}
                </button>
              ))}
            </div>
            <Legend />
          </div>

          <div className="stage">
            <Skyline3D orgs={orgs} metric={metric} selected={selected} onSelect={select} />
          </div>

          <div className="below-stage">
            <label className="picker">
              <span>Or choose a publisher</span>
              <select value={selected ?? ""} onChange={(event) => select(event.target.value || null)}>
                <option value="">Select…</option>
                {[...orgs]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((org) => (
                    <option key={org.slug} value={org.slug}>
                      {org.name}
                    </option>
                  ))}
              </select>
            </label>
            <div className="timeline">
              <label htmlFor="run">Week</label>
              <input
                id="run"
                type="range"
                min={0}
                max={runs.length - 1}
                value={runIndex}
                disabled={runs.length < 2}
                onChange={(event) => setRunIndex(Number(event.target.value))}
              />
              <span>{shortDate(run.run_date)}</span>
              {runs.length < 2 && <span className="muted">More weeks appear here as the check repeats.</span>}
            </div>
          </div>

          <div id="profile">
            {selectedOrg ? (
              <OrgProfile org={selectedOrg} orgs={orgs} onClose={() => select(null)} />
            ) : (
              <p className="profile-empty">
                Pick a block or a publisher to see its scores explained, and the datasets where
                its metadata could improve first.
              </p>
            )}
          </div>
        </section>

        <section className="block" id="table">
          <div className="section-head">
            <h2>All publishers</h2>
            <p>Sort by any column. Click a name to open its profile.</p>
          </div>
          <OrgTable orgs={orgs} selected={selected} onSelect={select} />
        </section>

        <Method />

        <footer className="footer">
          <p>
            Metadata scores only; they do not measure the quality of the data itself. Source:{" "}
            <a href="https://opendata.swiss">opendata.swiss</a>, the Swiss open government data
            portal.
          </p>
          <p>A non-commercial student project. No cookies, no tracking.</p>
        </footer>
      </main>
    </>
  );
}

function Legend() {
  const stops = [0, 20, 40, 60, 80, 100].map((value) => scoreColor(value)).join(", ");
  return (
    <div className="legend" aria-label="Colour scale: low scores pale, high scores dark">
      <span className="legend-end">Low</span>
      <span className="legend-scale" style={{ background: `linear-gradient(to right, ${stops})` }} />
      <span className="legend-end">High</span>
      <span className="legend-none">
        <span className="swatch" style={{ background: NO_SCORE }} /> Not scored
      </span>
    </div>
  );
}
