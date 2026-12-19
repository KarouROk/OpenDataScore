"use client";

import { useEffect, useRef, useState } from "react";
import { METRIC_LABELS, type Metric, type Org } from "@/lib/data";
import { score } from "@/lib/format";
import { Skyline } from "@/lib/skyline";

interface Props {
  orgs: Org[];
  metric: Metric;
  selected: string | null;
  onSelect(slug: string | null): void;
}

interface Hover {
  slug: string;
  x: number;
  y: number;
}

export default function Skyline3D({ orgs, metric, selected, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const skyline = useRef<Skyline | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [failed, setFailed] = useState(false);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  // The towers are built once per set of organisations; later changes only recolour them.
  const slugs = orgs.map((org) => org.slug).join(",");
  useEffect(() => {
    if (!box.current) return;
    try {
      skyline.current = new Skyline(box.current, orgs, {
        hover: (org, x, y) => setHover(org ? { slug: org.slug, x, y } : null),
        select: (org) => selectRef.current(org?.slug ?? null),
      });
    } catch {
      setFailed(true); // no WebGL: the table below carries the same numbers
    }
    return () => {
      skyline.current?.dispose();
      skyline.current = null;
    };
  }, [slugs]);

  useEffect(() => {
    skyline.current?.setColors(new Map(orgs.map((org) => [org.slug, org[metric]])));
    skyline.current?.setHeights(new Map(orgs.map((org) => [org.slug, org.n_datasets])));
  }, [orgs, metric]);

  useEffect(() => skyline.current?.select(selected), [selected]);

  if (failed) {
    return (
      <p className="skyline-fallback">
        The 3D view needs WebGL, which this browser does not offer. The table further down has
        the same numbers.
      </p>
    );
  }

  // Look the organisation up again so the tooltip shows the week picked on the slider.
  const hovered = hover && orgs.find((org) => org.slug === hover.slug);
  const rect = box.current?.getBoundingClientRect();
  return (
    <div
      ref={box}
      className="skyline-canvas"
      role="img"
      aria-label="3D view of publishers. The table further down lists the same scores."
    >
      {hover && hovered && rect && (
        <div className="tooltip" style={{ left: hover.x - rect.left + 14, top: hover.y - rect.top + 14 }}>
          <strong>{hovered.name}</strong>
          <span>
            {METRIC_LABELS[metric]} {score(hovered[metric])}
            <span className="muted">, {hovered.n_datasets} datasets</span>
          </span>
        </div>
      )}
    </div>
  );
}
