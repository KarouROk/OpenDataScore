export function score(value: number | null | undefined): string {
  return value === null || value === undefined ? "–" : Math.round(value).toString();
}

export function percent(value: number | null | undefined): string {
  return value === null || value === undefined ? "–" : `${Math.round(value)}%`;
}

export function count(value: number): string {
  return value.toLocaleString("en-GB");
}

export function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function orgUrl(slug: string): string {
  return `https://opendata.swiss/en/organization/${slug}`;
}

export function datasetUrl(name: string): string {
  return `https://opendata.swiss/en/dataset/${name}`;
}

// The completeness checklist in words people use.
export const FIELD_LABELS: Record<string, string> = {
  description: "description",
  keywords: "keywords",
  theme: "theme",
  geography: "area covered",
  time_coverage: "time period covered",
  contact: "contact",
  format: "file format",
};

export function band(value: number | null): string {
  if (value === null) return "not scored";
  if (value >= 80) return "high";
  if (value >= 50) return "middling";
  return "low";
}

export function median(values: (number | null)[]): number | null {
  const sorted = values.filter((value): value is number => value !== null).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function plural(n: number, word: string): string {
  return `${count(n)} ${word}${n === 1 ? "" : "s"}`;
}
