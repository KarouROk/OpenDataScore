export const METRICS = ["overall", "fresh", "links", "licence", "completeness"] as const;
export type Metric = (typeof METRICS)[number];

export const METRIC_LABELS: Record<Metric, string> = {
  overall: "Overall",
  fresh: "Freshness",
  links: "Links",
  licence: "Licence",
  completeness: "Completeness",
};

export type Scores = Record<Metric, number | null>;

export interface Org extends Scores {
  slug: string;
  name: string;
  political_level: string;
  n_datasets: number;
  n_fresh: number;
  n_links: number;
}

export interface Summary {
  run_id: number;
  run_date: string;
  n_datasets: number;
  n_orgs: number;
  pct_declared: number;
  pct_overdue: number | null;
  links_confirmed: number;
  links_failed_once: number;
  pct_broken: number | null;
  pct_open: number;
  pct_by: number;
  pct_ask: number;
  pct_missing: number;
  overall: number;
}

export interface Run {
  run_id: number;
  run_date: string;
  n_datasets: number;
  n_orgs: number;
  overall: number;
}

export interface OrgRun extends Scores {
  run_id: number;
  n_datasets: number;
}

export interface History {
  runs: Run[];
  orgs: Record<string, OrgRun[]>;
}

// The live API locally, or JSON files exported next to the page when hosted statically.
const STATIC = process.env.NEXT_PUBLIC_DATA === "static";
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

async function get<T>(name: string): Promise<T> {
  const response = await fetch(STATIC ? `${BASE_PATH}/data/${name}.json` : `/api/${name}`);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.json();
}

export async function loadAll(): Promise<{ summary: Summary; orgs: Org[]; history: History }> {
  const [summary, orgs, history] = await Promise.all([
    get<Summary>("summary"),
    get<Org[]>("orgs"),
    get<History>("history"),
  ]);
  return { summary, orgs, history };
}

export type Distribution = Record<Metric, number[]>;

export interface OrgIssues {
  n_datasets: number;
  no_schedule: number;
  overdue: number;
  link_failed_once: number;
  link_broken: number;
  needs_permission: number;
  no_licence: number;
}

export interface DatasetRow extends Scores {
  name: string;
  title: string;
  expected_days: number | null;
  last_change: string | null;
  link_status: string | null;
  licence_terms: string | null;
  missing: string[];
}

export interface OrgDetail {
  issues: OrgIssues;
  missing: Record<string, number>;
  datasets: DatasetRow[];
}

export function loadDistribution(): Promise<Distribution> {
  return get<Distribution>("distribution");
}

export function loadOrgDetail(slug: string): Promise<OrgDetail> {
  return get<OrgDetail>(`orgs/${slug}`);
}
