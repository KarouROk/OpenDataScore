"use client";

import { useState } from "react";
import type { Distribution, Metric, Summary } from "@/lib/data";
import { count, percent } from "@/lib/format";
import { scoreColor } from "@/lib/skyline";

interface Chart {
  metric: Metric;
  title: string;
  question: string;
  finding(summary: Summary, total: number): string;
}

const CHARTS: Chart[] = [
  {
    metric: "fresh",
    title: "Freshness",
    question: "Is the dataset as up to date as it promises?",
    finding: (s, total) =>
      `${count(total)} datasets give an update schedule and a date. ${percent(s.pct_overdue)} of them are past their next expected update.`,
  },
  {
    metric: "links",
    title: "Links",
    question: "Does the download link work?",
    finding: (s) =>
      s.links_failed_once > 0 && s.pct_broken === 0
        ? `${count(s.links_failed_once)} links failed this week. They are rechecked next week before counting as broken.`
        : `${percent(s.pct_broken)} of checked links failed two weeks in a row.`,
  },
  {
    metric: "licence",
    title: "Licence",
    question: "How freely can the data be reused?",
    finding: (s) =>
      `${percent(s.pct_open)} can be reused with no conditions, ${percent(s.pct_by)} only ask you to name the source.`,
  },
  {
    metric: "completeness",
    title: "Completeness",
    question: "Is it described well enough to find and use?",
    finding: (_, total) =>
      `Scored for all ${count(total)} datasets, from a checklist of seven pieces of information.`,
  },
];

export default function ScoreCharts({ distribution, summary }: { distribution: Distribution; summary: Summary }) {
  return (
    <div className="charts">
      {CHARTS.map((chart) => (
        <ScoreChart key={chart.metric} chart={chart} bands={distribution[chart.metric] ?? []} summary={summary} />
      ))}
    </div>
  );
}

function ScoreChart({ chart, bands, summary }: { chart: Chart; bands: number[]; summary: Summary }) {
  const [active, setActive] = useState<number | null>(null);
  const total = bands.reduce((sum, n) => sum + n, 0);
  const tallest = Math.max(...bands, 1);

  return (
    <figure className="chart">
      <h3>{chart.title}</h3>
      <p className="chart-question">{chart.question}</p>
      <div className="chart-plot" onMouseLeave={() => setActive(null)}>
        {bands.map((n, band) => (
          <button
            key={band}
            className="chart-bar"
            onMouseEnter={() => setActive(band)}
            onFocus={() => setActive(band)}
            aria-label={`Score ${band * 10} to ${band === 9 ? 100 : band * 10 + 9}: ${count(n)} datasets`}
          >
            <span style={{ height: `${(n / tallest) * 100}%`, background: scoreColor(band * 10 + 5) }} />
          </button>
        ))}
      </div>
      <div className="chart-axis" aria-hidden>
        <span>0</span>
        <span>50</span>
        <span>100</span>
      </div>
      <figcaption>
        {active === null
          ? chart.finding(summary, total)
          : `${count(bands[active])} datasets score ${active * 10}–${active === 9 ? 100 : active * 10 + 9}.`}
      </figcaption>
    </figure>
  );
}
