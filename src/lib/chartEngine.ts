import { defaultColumnLabel } from "./schema";
import type { FieldFilter } from "@/lib/worksheet";

export const SERIES_COLORS = [
  "var(--tb-cat-1)",
  "var(--tb-cat-2)",
  "var(--tb-cat-3)",
  "var(--tb-cat-4)",
  "var(--tb-cat-5)",
  "var(--tb-cat-6)",
  "var(--tb-cat-7)",
  "var(--tb-cat-8)",
] as const;

export function seriesColor(index: number): string {
  return SERIES_COLORS[index % SERIES_COLORS.length] ?? "var(--tb-accent)";
}

export function truncateLabel(label: string, maxLen = 14): string {
  return label.length > maxLen ? `${label.slice(0, maxLen - 1)}…` : label;
}

export function niceDomain(
  values: readonly number[],
  clampMin?: number,
  clampMax?: number,
): { lo: number; hi: number } {
  if (values.length === 0) {
    return { lo: clampMin ?? 0, hi: clampMax ?? 10 };
  }
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  if (rawMin === rawMax) {
    const pad = rawMax === 0 ? 1 : Math.abs(rawMax) * 0.2;
    return {
      lo: clampMin !== undefined ? Math.max(clampMin, rawMin - pad) : rawMin - pad,
      hi: clampMax !== undefined ? Math.min(clampMax, rawMax + pad) : rawMax + pad,
    };
  }
  const span = rawMax - rawMin;
  const pad = span * 0.08;
  let lo = rawMin - pad;
  let hi = rawMax + pad;
  if (clampMin !== undefined) lo = Math.max(clampMin, lo);
  if (clampMax !== undefined) hi = Math.min(clampMax, hi);
  if (hi <= lo) hi = lo + 1;
  return { lo, hi };
}

export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (hi <= lo) return [lo];
  const step = (hi - lo) / (count - 1);
  return Array.from({ length: count }, (_, i) => {
    const v = lo + step * i;
    return Math.round(v * 10) / 10;
  });
}

export type TreemapInput = {
  key: string;
  label: string;
  weight: number;
  display: string;
  color: string;
  details: string;
};

export type TreemapRect = TreemapInput & {
  x: number;
  y: number;
  width: number;
  height: number;
};

function layoutSlice(
  items: readonly TreemapInput[],
  x: number,
  y: number,
  width: number,
  height: number,
): TreemapRect[] {
  if (items.length === 0 || width <= 0 || height <= 0) return [];
  if (items.length === 1) {
    const item = items[0]!;
    return [{ ...item, x, y, width, height }];
  }

  const total = items.reduce((sum, item) => sum + Math.max(0.001, item.weight), 0);
  const half = total / 2;
  let acc = 0;
  let splitIdx = 1;
  for (let i = 0; i < items.length - 1; i++) {
    acc += Math.max(0.001, items[i]!.weight);
    splitIdx = i + 1;
    if (acc >= half) break;
  }

  const first = items.slice(0, splitIdx);
  const rest = items.slice(splitIdx);
  const firstWeight = first.reduce((sum, item) => sum + Math.max(0.001, item.weight), 0);
  const ratio = total > 0 ? firstWeight / total : 0.5;

  if (width >= height) {
    const w1 = width * ratio;
    return [
      ...layoutSlice(first, x, y, w1, height),
      ...layoutSlice(rest, x + w1, y, width - w1, height),
    ];
  }

  const h1 = height * ratio;
  return [
    ...layoutSlice(first, x, y, width, h1),
    ...layoutSlice(rest, x, y + h1, width, height - h1),
  ];
}

export function squarifyTreemap(
  items: readonly TreemapInput[],
  width: number,
  height: number,
): TreemapRect[] {
  const sorted = [...items]
    .filter((i) => i.weight > 0)
    .sort((a, b) => b.weight - a.weight);
  return layoutSlice(sorted, 0, 0, width, height);
}

export function pieArcPath(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  startAngle: number,
  endAngle: number,
): string {
  const span = Math.min(endAngle - startAngle, Math.PI * 1.9999);
  const end = startAngle + span;
  const largeArc = span > Math.PI ? 1 : 0;

  const x1 = cx + rOuter * Math.cos(startAngle);
  const y1 = cy + rOuter * Math.sin(startAngle);
  const x2 = cx + rOuter * Math.cos(end);
  const y2 = cy + rOuter * Math.sin(end);

  if (rInner <= 0) {
    return `M ${cx} ${cy} L ${x1} ${y1} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2} ${y2} Z`;
  }

  const x3 = cx + rInner * Math.cos(end);
  const y3 = cy + rInner * Math.sin(end);
  const x4 = cx + rInner * Math.cos(startAngle);
  const y4 = cy + rInner * Math.sin(startAngle);

  return [
    `M ${x1} ${y1}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2} ${y2}`,
    `L ${x3} ${y3}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${x4} ${y4}`,
    "Z",
  ].join(" ");
}

export function formatFilterChip(filter: FieldFilter): string {
  const name = defaultColumnLabel(filter.field);
  const opLabel =
    filter.op === "eq"
      ? "="
      : filter.op === "neq"
        ? "≠"
        : filter.op === "gt"
          ? ">"
          : filter.op === "gte"
            ? "≥"
            : filter.op === "lt"
              ? "<"
              : filter.op === "lte"
                ? "≤"
                : "in";
  const val = Array.isArray(filter.value)
    ? filter.value.join(", ")
    : String(filter.value);
  return `${name} ${opLabel} ${val}`;
}
