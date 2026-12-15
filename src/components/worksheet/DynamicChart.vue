<script setup lang="ts">
import { computed, ref } from "vue";
import { useTableFields } from "@/composables/useTableSchema";
import {
  formatAverage,
  formatNumber,
  formatPercent,
  formatWorksheetMeasureValue,
} from "@/lib/format";
import {
  niceDomain,
  niceTicks,
  pieArcPath,
  seriesColor,
  squarifyTreemap,
  truncateLabel,
} from "@/lib/chartEngine";
import {
  WORKSHEET_MEASURE_LABELS,
  resolveAutoChartType,
  type ConcreteChartType,
  type WorksheetConfig,
  type WorksheetGroupRow,
  type WorksheetMatrixCell,
  type WorksheetQueryResponse,
} from "@/lib/worksheet";
import SlopeChart from "../SlopeChart.vue";

const props = defineProps<{
  worksheet: WorksheetConfig;
  data: WorksheetQueryResponse;
}>();

const fields = useTableFields();
const fieldLabel = (name: string) => fields.labels[name] ?? name;
const hoveredDetail = ref<string | null>(null);

const dimensionLabel = computed(
  () => fieldLabel(props.worksheet.dimension),
);
const measureLabel = computed(
  () => WORKSHEET_MEASURE_LABELS[props.worksheet.measure],
);
const breakdownLabel = computed(() =>
  props.worksheet.breakdown
    ? fieldLabel(props.worksheet.breakdown)
    : null,
);

const displayGroups = computed<WorksheetGroupRow[]>(() => {
  const next = [...props.data.groups];
  if (props.worksheet.sort === "desc") {
    next.sort((a, b) => {
      if (a.value === null && b.value === null) return 0;
      if (a.value === null) return 1;
      if (b.value === null) return -1;
      return b.value - a.value;
    });
  } else if (props.worksheet.sort === "asc") {
    next.sort((a, b) => {
      if (a.value === null && b.value === null) return 0;
      if (a.value === null) return 1;
      if (b.value === null) return -1;
      return a.value - b.value;
    });
  }
  if (props.worksheet.topN !== null && props.worksheet.topN > 0) {
    return next.slice(0, props.worksheet.topN);
  }
  return next;
});

const breakdownSeries = computed(() => props.data.breakdownSeries);
const hasBreakdown = computed(
  () => Boolean(props.worksheet.breakdown) && breakdownSeries.value.length > 0,
);

const concreteType = computed<ConcreteChartType>(() =>
  resolveAutoChartType(
    props.worksheet,
    displayGroups.value.length,
    breakdownSeries.value.length,
  ),
);

const matrixMap = computed(() => {
  const map = new Map<string, WorksheetMatrixCell>();
  for (const cell of props.data.matrix) {
    map.set(`${cell.rowKey}::${cell.colKey}`, cell);
  }
  return map;
});

function cellAt(rowKey: string, colKey: string): WorksheetMatrixCell | null {
  return matrixMap.value.get(`${rowKey}::${colKey}`) ?? null;
}

const measureMax = computed(() => {
  const m = props.worksheet.measure;
  if (m === "passRate") return 100;
  if (m === "avgG3" || m === "avgG1" || m === "avgG2" || m === "medianG3") {
    return 20;
  }
  const vals = hasBreakdown.value
    ? props.data.matrix.map((c) => c.value ?? 0)
    : displayGroups.value.map((g) => g.value ?? 0);
  const peak = Math.max(1, ...vals);
  if (m === "students" || m === "totalAbsences") return Math.ceil(peak * 1.1);
  return Math.max(1, Math.ceil(peak * 1.15 * 10) / 10);
});

const averageValue = computed<number | null>(() => {
  const values = displayGroups.value
    .map((g) => g.value)
    .filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
});

const passReferenceValue = computed<number | null>(() => {
  const m = props.worksheet.measure;
  if (m === "avgG3" || m === "avgG1" || m === "avgG2" || m === "medianG3") {
    return props.worksheet.passThreshold;
  }
  if (m === "passRate") return 50;
  return null;
});

function colorForValue(value: number | null, index: number): string {
  const enc = props.worksheet.colorEncoding;
  if (enc === "group") return seriesColor(index);
  if (enc === "uniform") return "var(--tb-accent)";
  const m = props.worksheet.measure;
  if (value !== null) {
    if (m === "passRate" && value < 50) return "var(--app-warn)";
    if (
      (m === "avgG3" || m === "avgG1" || m === "avgG2" || m === "medianG3") &&
      value < props.worksheet.passThreshold
    ) {
      return "var(--app-warn)";
    }
  }
  return "var(--tb-accent)";
}

function fmtVal(value: number | null): string {
  return formatWorksheetMeasureValue(props.worksheet.measure, value);
}

// ── Shared vertical/horizontal Cartesian geometry ──────────────────────
const W = 740;
const V_H = 300;
const V_PAD = { top: 24, right: 24, bottom: 54, left: 54 };
const V_PLOT_W = W - V_PAD.left - V_PAD.right;
const V_PLOT_H = V_H - V_PAD.top - V_PAD.bottom;

const H_PAD = { top: 22, right: 56, bottom: 34, left: 132 };
const H_PLOT_W = W - H_PAD.left - H_PAD.right;
const hHeight = computed(() => Math.max(230, displayGroups.value.length * 34 + 60));
const hPlotH = computed(() => hHeight.value - H_PAD.top - H_PAD.bottom);

function vY(val: number, maxVal = measureMax.value): number {
  const ratio = maxVal > 0 ? Math.max(0, Math.min(1, val / maxVal)) : 0;
  return V_PAD.top + V_PLOT_H * (1 - ratio);
}

function hX(val: number, maxVal = measureMax.value): number {
  const ratio = maxVal > 0 ? Math.max(0, Math.min(1, val / maxVal)) : 0;
  return H_PAD.left + H_PLOT_W * ratio;
}

const vTicks = computed(() => niceTicks(0, measureMax.value, 5));

// ── 1. Bar (single or grouped) ─────────────────────────────────────────
const barItems = computed(() => {
  const groups = displayGroups.value;
  const series = breakdownSeries.value;
  const count = Math.max(1, groups.length);

  if (!props.worksheet.swapped) {
    const slotW = V_PLOT_W / count;
    if (!hasBreakdown.value) {
      const barW = Math.min(54, Math.max(12, slotW * 0.62));
      return groups.map((g, gi) => {
        const val = g.value ?? 0;
        const y = vY(val);
        return {
          key: g.key,
          label: g.label,
          center: V_PAD.left + gi * slotW + slotW / 2,
          bars: [
            {
              key: g.key,
              x: V_PAD.left + gi * slotW + (slotW - barW) / 2,
              y,
              w: barW,
              h: Math.max(0, V_PAD.top + V_PLOT_H - y),
              color: colorForValue(g.value, gi),
              text: fmtVal(g.value),
              detail: `${g.label}: ${fmtVal(g.value)} (${formatNumber(g.students)} students, Pass ${formatPercent(g.passRate)})`,
            },
          ],
        };
      });
    }

    const sCount = Math.max(1, series.length);
    const groupW = slotW * 0.78;
    const subW = Math.max(6, Math.min(28, groupW / sCount - 2));
    const totalW = sCount * subW + (sCount - 1) * 2;
    return groups.map((g, gi) => {
      const startX = V_PAD.left + gi * slotW + (slotW - totalW) / 2;
      return {
        key: g.key,
        label: g.label,
        center: V_PAD.left + gi * slotW + slotW / 2,
        bars: series.map((s, si) => {
          const cell = cellAt(g.key, s.key);
          const val = cell?.value ?? 0;
          const y = vY(val);
          return {
            key: `${g.key}-${s.key}`,
            x: startX + si * (subW + 2),
            y,
            w: subW,
            h: Math.max(0, V_PAD.top + V_PLOT_H - y),
            color: seriesColor(si),
            text: fmtVal(cell?.value ?? null),
            detail: `${g.label} · ${s.label}: ${fmtVal(cell?.value ?? null)} (${formatNumber(cell?.students ?? 0)} students)`,
          };
        }),
      };
    });
  }

  // Horizontal bars
  const slotH = hPlotH.value / count;
  if (!hasBreakdown.value) {
    const barH = Math.min(22, Math.max(10, slotH * 0.65));
    return groups.map((g, gi) => {
      const val = g.value ?? 0;
      const w = Math.max(0, hX(val) - H_PAD.left);
      return {
        key: g.key,
        label: g.label,
        center: H_PAD.top + gi * slotH + slotH / 2,
        bars: [
          {
            key: g.key,
            x: H_PAD.left,
            y: H_PAD.top + gi * slotH + (slotH - barH) / 2,
            w,
            h: barH,
            color: colorForValue(g.value, gi),
            text: fmtVal(g.value),
            detail: `${g.label}: ${fmtVal(g.value)} (${formatNumber(g.students)} students)`,
          },
        ],
      };
    });
  }

  const sCount = Math.max(1, series.length);
  const groupH = slotH * 0.8;
  const subH = Math.max(5, Math.min(16, groupH / sCount - 2));
  const totalH = sCount * subH + (sCount - 1) * 2;
  return groups.map((g, gi) => {
    const startY = H_PAD.top + gi * slotH + (slotH - totalH) / 2;
    return {
      key: g.key,
      label: g.label,
      center: H_PAD.top + gi * slotH + slotH / 2,
      bars: series.map((s, si) => {
        const cell = cellAt(g.key, s.key);
        const val = cell?.value ?? 0;
        const w = Math.max(0, hX(val) - H_PAD.left);
        return {
          key: `${g.key}-${s.key}`,
          x: H_PAD.left,
          y: startY + si * (subH + 2),
          w,
          h: subH,
          color: seriesColor(si),
          text: fmtVal(cell?.value ?? null),
          detail: `${g.label} · ${s.label}: ${fmtVal(cell?.value ?? null)} (${formatNumber(cell?.students ?? 0)} students)`,
        };
      }),
    };
  });
});

// ── 2. Stacked Bar ─────────────────────────────────────────────────────
const stackedMax = computed(() => {
  if (props.worksheet.stackedNormalized) return 100;
  const groups = displayGroups.value;
  const series = breakdownSeries.value;
  if (!hasBreakdown.value) return measureMax.value;
  const totals = groups.map((g) =>
    series.reduce((sum, s) => sum + Math.max(0, cellAt(g.key, s.key)?.value ?? 0), 0),
  );
  return Math.max(1, ...totals) * 1.1;
});

const stackedTicks = computed(() => niceTicks(0, stackedMax.value, 5));

const stackedGroups = computed(() => {
  const groups = displayGroups.value;
  const series = hasBreakdown.value
    ? breakdownSeries.value
    : [{ key: "_single", label: measureLabel.value }];
  const count = Math.max(1, groups.length);
  const slotW = V_PLOT_W / count;
  const barW = Math.min(54, Math.max(14, slotW * 0.6));
  const slotH = hPlotH.value / count;
  const barH = Math.min(24, Math.max(12, slotH * 0.65));

  return groups.map((g, gi) => {
    const rawVals = series.map((s) => {
      const cell = hasBreakdown.value ? cellAt(g.key, s.key) : null;
      const val = hasBreakdown.value ? (cell?.value ?? 0) : (g.value ?? 0);
      return { s, cell, val: Math.max(0, val) };
    });
    const rowSum = rawVals.reduce((a, b) => a + b.val, 0);

    let acc = 0;
    const segments = rawVals.map((item, si) => {
      const segVal = props.worksheet.stackedNormalized
        ? rowSum > 0
          ? (item.val / rowSum) * 100
          : 0
        : item.val;
      const from = acc;
      const to = acc + segVal;
      acc = to;

      if (!props.worksheet.swapped) {
        const yTop = vY(to, stackedMax.value);
        const yBot = vY(from, stackedMax.value);
        return {
          key: `${g.key}-${item.s.key}`,
          x: V_PAD.left + gi * slotW + (slotW - barW) / 2,
          y: yTop,
          w: barW,
          h: Math.max(0, yBot - yTop),
          color: seriesColor(si),
          detail: `${g.label} · ${item.s.label}: ${fmtVal(hasBreakdown.value ? (item.cell?.value ?? null) : g.value)}${props.worksheet.stackedNormalized ? ` (${Math.round(segVal)}%)` : ""}`,
        };
      }

      const xStart = hX(from, stackedMax.value);
      const xEnd = hX(to, stackedMax.value);
      return {
        key: `${g.key}-${item.s.key}`,
        x: xStart,
        y: H_PAD.top + gi * slotH + (slotH - barH) / 2,
        w: Math.max(0, xEnd - xStart),
        h: barH,
        color: seriesColor(si),
        detail: `${g.label} · ${item.s.label}: ${fmtVal(hasBreakdown.value ? (item.cell?.value ?? null) : g.value)}${props.worksheet.stackedNormalized ? ` (${Math.round(segVal)}%)` : ""}`,
      };
    });

    return {
      key: g.key,
      label: g.label,
      center: props.worksheet.swapped
        ? H_PAD.top + gi * slotH + slotH / 2
        : V_PAD.left + gi * slotW + slotW / 2,
      totalText: props.worksheet.stackedNormalized ? "100%" : fmtVal(rowSum),
      topY: vY(acc, stackedMax.value),
      rightX: hX(acc, stackedMax.value),
      segments,
    };
  });
});

// ── 3 & 4. Line & Area ─────────────────────────────────────────────────
const lineAreaModel = computed(() => {
  const groups = displayGroups.value;
  const count = groups.length;
  const xAt = (i: number) =>
    count <= 1
      ? V_PAD.left + V_PLOT_W / 2
      : V_PAD.left + (i / (count - 1)) * V_PLOT_W;

  const seriesList = hasBreakdown.value
    ? breakdownSeries.value.map((s, si) => ({
        key: s.key,
        label: s.label,
        color: seriesColor(si),
        pts: groups.map((g, gi) => {
          const cell = cellAt(g.key, s.key);
          const val = cell?.value;
          return {
            x: xAt(gi),
            y: val !== null && val !== undefined ? vY(val) : null,
            val: val ?? null,
            groupLabel: g.label,
            detail: `${g.label} · ${s.label}: ${fmtVal(val ?? null)}`,
          };
        }),
      }))
    : [
        {
          key: "single",
          label: measureLabel.value,
          color: "var(--tb-accent)",
          pts: groups.map((g, gi) => ({
            x: xAt(gi),
            y: g.value !== null ? vY(g.value) : null,
            val: g.value,
            groupLabel: g.label,
            detail: `${g.label}: ${fmtVal(g.value)} (${formatNumber(g.students)} students)`,
          })),
        },
      ];

  const baseY = V_PAD.top + V_PLOT_H;
  return {
    xLabels: groups.map((g, i) => ({ label: g.label, x: xAt(i) })),
    series: seriesList.map((s) => {
      const valid = s.pts.filter((p): p is typeof p & { y: number } => p.y !== null);
      const polyline = valid.map((p) => `${p.x},${p.y}`).join(" ");
      const areaPath =
        valid.length > 0
          ? `M ${valid[0]!.x} ${baseY} L ${valid.map((p) => `${p.x} ${p.y}`).join(" L ")} L ${valid[valid.length - 1]!.x} ${baseY} Z`
          : "";
      return { ...s, valid, polyline, areaPath };
    }),
  };
});

// ── 5. Scatter / Bubble + Regression ───────────────────────────────────
const scatterModel = computed(() => {
  const sc = props.data.scatter;
  if (!sc || sc.points.length === 0) return null;

  const xs = sc.points.map((p) => p.x);
  const ys = sc.points.map((p) => p.y);
  const xDom = niceDomain(xs);
  const yDom = niceDomain(ys);
  const maxSize = Math.max(1, ...sc.points.map((p) => p.size));

  const xPos = (x: number) =>
    V_PAD.left + ((x - xDom.lo) / (xDom.hi - xDom.lo)) * V_PLOT_W;
  const yPos = (y: number) =>
    V_PAD.top + V_PLOT_H - ((y - yDom.lo) / (yDom.hi - yDom.lo)) * V_PLOT_H;

  const isStudent = sc.granularity === "student";
  const colorMode =
    isStudent && props.worksheet.breakdown
      ? ("breakdown" as const)
      : props.worksheet.colorEncoding === "uniform"
        ? ("uniform" as const)
        : props.worksheet.colorEncoding === "threshold"
          ? ("threshold" as const)
          : ("group" as const);

  const accent = "var(--tb-accent)";
  const warn = "var(--app-warn)";
  const gradeAxis: "x" | "y" =
    props.worksheet.yField === "g1" ||
    props.worksheet.yField === "g2" ||
    props.worksheet.yField === "g3"
      ? "y"
      : props.worksheet.xField === "g1" ||
          props.worksheet.xField === "g2" ||
          props.worksheet.xField === "g3"
        ? "x"
        : "y";

  const seriesOrder = new Map<string, number>();
  if (colorMode === "breakdown") {
    props.data.breakdownSeries.forEach((s, i) => seriesOrder.set(s.key, i));
  } else if (colorMode === "group") {
    props.data.groups.forEach((g, i) => seriesOrder.set(g.key, i));
  }
  let nextSeriesOrder = seriesOrder.size;

  const seriesSeen = new Map<
    string,
    { key: string; label: string; color: string; order: number }
  >();
  const points = sc.points.map((p, index) => {
    const radius = isStudent
      ? 4.2
      : props.worksheet.sizeByStudents
        ? 6 + Math.sqrt(p.size / maxSize) * 16
        : 7.5;

    let color: string;
    if (colorMode === "uniform") {
      color = accent;
    } else if (colorMode === "threshold") {
      color = isStudent
        ? (gradeAxis === "y" ? p.y : p.x) >= props.worksheet.passThreshold
          ? accent
          : warn
        : colorForValue(p.y, index);
    } else {
      let entry = seriesSeen.get(p.seriesKey);
      if (!entry) {
        const order = seriesOrder.get(p.seriesKey) ?? nextSeriesOrder++;
        entry = {
          key: p.seriesKey,
          label: p.seriesLabel,
          color: seriesColor(order),
          order,
        };
        seriesSeen.set(p.seriesKey, entry);
      }
      color = entry.color;
    }

    return {
      ...p,
      cx: xPos(p.x),
      cy: yPos(p.y),
      r: radius,
      color,
    };
  });

  const legend =
    colorMode === "uniform"
      ? [
          {
            key: "scatter-uniform",
            label: isStudent ? "Students" : "Groups",
            color: accent,
          },
        ]
      : colorMode === "threshold"
        ? [
            {
              key: "scatter-pass",
              label: `At/above pass (${props.worksheet.passThreshold})`,
              color: accent,
            },
            { key: "scatter-below", label: "Below threshold", color: warn },
          ]
        : Array.from(seriesSeen.values())
            .sort((a, b) => a.order - b.order)
            .map(({ key, label, color }) => ({ key, label, color }));

  let trendLine: { x1: number; y1: number; x2: number; y2: number; r2: number } | null =
    null;
  if (props.worksheet.showTrendLine && sc.regression) {
    const { slope, intercept, r2 } = sc.regression;
    const yStart = slope * xDom.lo + intercept;
    const yEnd = slope * xDom.hi + intercept;
    trendLine = {
      x1: xPos(xDom.lo),
      y1: Math.max(V_PAD.top, Math.min(V_PAD.top + V_PLOT_H, yPos(yStart))),
      x2: xPos(xDom.hi),
      y2: Math.max(V_PAD.top, Math.min(V_PAD.top + V_PLOT_H, yPos(yEnd))),
      r2,
    };
  }

  return {
    granularity: sc.granularity,
    xLabel: sc.xLabel,
    yLabel: sc.yLabel,
    splitLabel: colorMode === "breakdown" ? breakdownLabel.value : null,
    xTicks: niceTicks(xDom.lo, xDom.hi, 5),
    yTicks: niceTicks(yDom.lo, yDom.hi, 5),
    xPos,
    yPos,
    points,
    legend,
    trendLine,
  };
});

// ── 6. Pie / Donut ─────────────────────────────────────────────────────
const pieModel = computed(() => {
  const positive = displayGroups.value.filter((g) => (g.value ?? 0) > 0);
  const total = positive.reduce((sum, g) => sum + (g.value ?? 0), 0);
  if (total <= 0) return null;

  const cx = 175;
  const cy = 140;
  const rOuter = 108;
  const rInner = props.worksheet.donut ? 58 : 0;

  let angle = -Math.PI / 2;
  const slices = positive.map((g, i) => {
    const val = g.value ?? 0;
    const share = val / total;
    const sweep = share * Math.PI * 2;
    const mid = angle + sweep / 2;
    const path = pieArcPath(cx, cy, rOuter, rInner, angle, angle + sweep);
    angle += sweep;
    const labelR = props.worksheet.donut ? 83 : 68;
    return {
      key: g.key,
      label: g.label,
      valueText: fmtVal(g.value),
      pct: Math.round(share * 1000) / 10,
      path,
      color: seriesColor(i),
      lx: cx + labelR * Math.cos(mid),
      ly: cy + labelR * Math.sin(mid),
      showPct: share >= 0.06,
      detail: `${g.label}: ${fmtVal(g.value)} (${Math.round(share * 1000) / 10}%, ${formatNumber(g.students)} students)`,
    };
  });

  return { cx, cy, totalText: fmtVal(total), slices };
});

// ── 7. Heatmap ─────────────────────────────────────────────────────────
const heatmapModel = computed(() => {
  const rows = displayGroups.value;
  const cols = hasBreakdown.value
    ? breakdownSeries.value
    : [{ key: "_val", label: measureLabel.value }];

  const allVals: number[] = [];
  for (const r of rows) {
    for (const c of cols) {
      const val = hasBreakdown.value
        ? (cellAt(r.key, c.key)?.value ?? null)
        : r.value;
      if (val !== null) allVals.push(val);
    }
  }
  const minVal = allVals.length ? Math.min(...allVals) : 0;
  const maxVal = allVals.length ? Math.max(...allVals) : 1;
  const span = maxVal - minVal || 1;

  return {
    cols,
    rows: rows.map((r) => ({
      key: r.key,
      label: r.label,
      cells: cols.map((c) => {
        const cell = hasBreakdown.value ? cellAt(r.key, c.key) : null;
        const val = hasBreakdown.value ? (cell?.value ?? null) : r.value;
        const students = hasBreakdown.value ? (cell?.students ?? 0) : r.students;
        const intensity =
          val === null ? 0 : Math.round(((val - minVal) / span) * 100);
        return {
          key: `${r.key}-${c.key}`,
          display: fmtVal(val),
          students,
          intensity,
          isEmpty: val === null || students === 0,
          detail: `${r.label} × ${c.label}: ${fmtVal(val)} (${formatNumber(students)} students)`,
        };
      }),
    })),
  };
});

// ── 8. Treemap ─────────────────────────────────────────────────────────
const treemapRects = computed(() => {
  const inputs = displayGroups.value
    .filter((g) => (g.value ?? g.students) > 0)
    .map((g, i) => ({
      key: g.key,
      label: g.label,
      weight:
        props.worksheet.measure === "students"
          ? g.students
          : Math.max(0.1, g.value ?? g.students),
      display: fmtVal(g.value),
      color:
        props.worksheet.colorEncoding === "group"
          ? seriesColor(i)
          : colorForValue(g.value, i),
      details: `${g.label}: ${fmtVal(g.value)} (${formatNumber(g.students)} students)`,
    }));
  return squarifyTreemap(inputs, 720, 290);
});

// ── 9. Histogram ───────────────────────────────────────────────────────
const histogramModel = computed(() => {
  const hist = props.data.histogram;
  if (!hist || hist.bins.length === 0) return null;
  const maxCnt = Math.max(1, ...hist.bins.map((b) => b.count));
  const yMax = Math.ceil(maxCnt * 1.15);
  const count = hist.bins.length;
  const slotW = V_PLOT_W / count;
  const barW = Math.max(10, slotW - 4);

  const loEdge = hist.bins[0]!.lo;
  const hiEdge = hist.bins[hist.bins.length - 1]!.hi;
  const span = Math.max(1, hiEdge - loEdge);
  const xForVal = (val: number) =>
    V_PAD.left + ((val - loEdge) / span) * V_PLOT_W;

  const seriesOrder = Array.from(
    new Set(hist.bins.flatMap((b) => b.slices.map((s) => s.seriesKey))),
  );
  const seriesLabels = new Map<string, string>();
  for (const b of hist.bins) {
    for (const s of b.slices) seriesLabels.set(s.seriesKey, s.seriesLabel);
  }

  const bars = hist.bins.map((bin, bi) => {
    const x = V_PAD.left + bi * slotW + (slotW - barW) / 2;
    if (seriesOrder.length === 0) {
      const y = vY(bin.count, yMax);
      return {
        key: `${bi}`,
        label: bin.label,
        count: bin.count,
        centerX: V_PAD.left + bi * slotW + slotW / 2,
        topY: y,
        slices: [
          {
            key: `${bi}-all`,
            x,
            y,
            w: barW,
            h: Math.max(0, V_PAD.top + V_PLOT_H - y),
            color: "var(--tb-accent)",
            detail: `${fieldLabel(hist.field)} [${bin.label}]: ${bin.count} students`,
          },
        ],
      };
    }

    let acc = 0;
    const slices = seriesOrder.map((sk, si) => {
      const match = bin.slices.find((s) => s.seriesKey === sk);
      const cnt = match?.count ?? 0;
      const from = acc;
      const to = acc + cnt;
      acc = to;
      const yTop = vY(to, yMax);
      const yBot = vY(from, yMax);
      return {
        key: `${bi}-${sk}`,
        x,
        y: yTop,
        w: barW,
        h: Math.max(0, yBot - yTop),
        color: seriesColor(si),
        detail: `${fieldLabel(hist.field)} [${bin.label}] · ${seriesLabels.get(sk) ?? sk}: ${cnt} students`,
      };
    });
    return {
      key: `${bi}`,
      label: bin.label,
      count: bin.count,
      centerX: V_PAD.left + bi * slotW + slotW / 2,
      topY: vY(bin.count, yMax),
      slices,
    };
  });

  const isGradeField =
    hist.field === "g1" || hist.field === "g2" || hist.field === "g3";

  return {
    fieldLabel: fieldLabel(hist.field),
    mean: hist.mean,
    meanX: hist.mean !== null ? xForVal(hist.mean) : null,
    passX:
      props.worksheet.showPassLine && isGradeField
        ? xForVal(props.worksheet.passThreshold)
        : null,
    yTicks: niceTicks(0, yMax, 5),
    yMax,
    bars,
    legend: seriesOrder.map((sk, si) => ({
      key: sk,
      label: seriesLabels.get(sk) ?? sk,
      color: seriesColor(si),
    })),
  };
});

// ── 10. Box Plot ───────────────────────────────────────────────────────
const boxplotModel = computed(() => {
  const bp = props.data.boxplots;
  if (!bp || bp.groups.length === 0) return null;

  let groups = [...bp.groups];
  if (props.worksheet.sort === "desc") {
    groups.sort((a, b) => b.median - a.median);
  } else if (props.worksheet.sort === "asc") {
    groups.sort((a, b) => a.median - b.median);
  }
  if (props.worksheet.topN !== null && props.worksheet.topN > 0) {
    groups = groups.slice(0, props.worksheet.topN);
  }

  const dom = niceDomain(
    groups.flatMap((g) => [g.min, g.max]),
    0,
  );
  const ticks = niceTicks(dom.lo, dom.hi, 5);
  const count = Math.max(1, groups.length);
  const slotW = V_PLOT_W / count;
  const boxW = Math.min(40, Math.max(14, slotW * 0.48));
  const slotH = Math.max(230, count * 34 + 60 - H_PAD.top - H_PAD.bottom) / count;
  const boxH = Math.min(20, Math.max(10, slotH * 0.55));

  const yPos = (v: number) =>
    V_PAD.top + V_PLOT_H - ((v - dom.lo) / (dom.hi - dom.lo)) * V_PLOT_H;
  const xPos = (v: number) =>
    H_PAD.left + ((v - dom.lo) / (dom.hi - dom.lo)) * H_PLOT_W;

  const isGradeField =
    bp.field === "g1" || bp.field === "g2" || bp.field === "g3";

  return {
    fieldLabel: fieldLabel(bp.field),
    ticks,
    yPos,
    xPos,
    hH: Math.max(230, count * 34 + 60),
    passVal:
      props.worksheet.showPassLine && isGradeField
        ? props.worksheet.passThreshold
        : null,
    items: groups.map((g, i) => ({
      ...g,
      color: seriesColor(i),
      cx: V_PAD.left + i * slotW + slotW / 2,
      boxW,
      cy: H_PAD.top + i * slotH + slotH / 2,
      boxH,
      detail: `${g.label} (n=${g.count}): min ${g.min}, Q1 ${g.q1}, med ${g.median}, mean ${g.mean}, Q3 ${g.q3}, max ${g.max}`,
    })),
  };
});

// ── 11. Lollipop ───────────────────────────────────────────────────────
const lollipopItems = computed(() => {
  const groups = displayGroups.value;
  const count = Math.max(1, groups.length);
  const slotW = V_PLOT_W / count;
  const slotH = hPlotH.value / count;

  return groups.map((g, i) => {
    const val = g.value ?? 0;
    const color = colorForValue(g.value, i);
    const detail = `${g.label}: ${fmtVal(g.value)} (${formatNumber(g.students)} students)`;
    return {
      key: g.key,
      label: g.label,
      text: fmtVal(g.value),
      color,
      detail,
      vx: V_PAD.left + i * slotW + slotW / 2,
      vy: vY(val),
      vBase: V_PAD.top + V_PLOT_H,
      hx: hX(val),
      hy: H_PAD.top + i * slotH + slotH / 2,
      hBase: H_PAD.left,
    };
  });
});

// ── 12. Text / Pivot heat ratio ────────────────────────────────────────
function cellHeatRatio(val: number | null): number {
  if (val === null || measureMax.value <= 0) return 0;
  return Math.max(0, Math.min(1, val / measureMax.value));
}

const slopeRows = computed(() =>
  displayGroups.value.map((g) => ({
    key: g.key,
    label: g.label,
    students: g.students,
    avgG3: g.avgG3,
    passRate: g.passRate,
    avgAbsences: g.avgAbsences,
    avgG1: g.avgG1,
    avgG2: g.avgG2,
    value: g.value,
  })),
);
</script>

<template>
  <article class="tb-viz-card">
    <header class="tb-viz-head">
      <h2 class="tb-viz-title">
        <template v-if="concreteType === 'scatter' && scatterModel">
          {{ scatterModel.yLabel }} vs. {{ scatterModel.xLabel }}{{
            scatterModel.splitLabel
              ? ` · Split by ${scatterModel.splitLabel}`
              : ""
          }}
        </template>
        <template v-else-if="concreteType === 'histogram' && histogramModel">
          Distribution of {{ histogramModel.fieldLabel }}
        </template>
        <template v-else-if="concreteType === 'boxplot' && boxplotModel">
          {{ boxplotModel.fieldLabel }} by {{ dimensionLabel }}
        </template>
        <template v-else>
          {{
            worksheet.swapped
              ? `${dimensionLabel} by ${measureLabel}`
              : `${measureLabel} by ${dimensionLabel}`
          }}{{ breakdownLabel ? ` · Split by ${breakdownLabel}` : "" }}
        </template>
      </h2>

      <p class="tb-viz-meta">
        <template v-if="concreteType === 'scatter' && scatterModel">
          {{ scatterModel.points.length }}
          {{ scatterModel.granularity === "student" ? "students" : "groups" }}
          <span v-if="scatterModel.trendLine">
            · R² = {{ scatterModel.trendLine.r2.toFixed(2) }}
          </span>
        </template>
        <template v-else-if="concreteType === 'histogram' && histogramModel">
          {{ histogramModel.bars.length }} bins · Mean
          {{ histogramModel.mean ?? "—" }}
        </template>
        <template v-else-if="concreteType === 'boxplot' && boxplotModel">
          {{ boxplotModel.items.length }} groups (Min · Q1 · Med · Q3 · Max)
        </template>
        <template v-else>
          {{ displayGroups.length }} groups
          <span v-if="hasBreakdown"> × {{ breakdownSeries.length }} series</span>
        </template>
      </p>
    </header>

    <!-- 1. BAR (single or grouped) -->
    <div v-if="concreteType === 'bar'" class="tb-svg-wrap">
      <svg
        v-if="!worksheet.swapped && barItems.length > 0"
        class="tb-chart-svg"
        :viewBox="`0 0 ${W} ${V_H}`"
        role="img"
        :aria-label="`${measureLabel} by ${dimensionLabel} bar chart`"
      >
        <g class="chart-grid">
          <line
            v-for="tick in vTicks"
            :key="`g-${tick}`"
            :x1="V_PAD.left"
            :x2="W - V_PAD.right"
            :y1="vY(tick)"
            :y2="vY(tick)"
          />
        </g>
        <g class="chart-axis">
          <text
            v-for="tick in vTicks"
            :key="`yl-${tick}`"
            :x="V_PAD.left - 8"
            :y="vY(tick) + 3"
            text-anchor="end"
          >
            {{ worksheet.measure === "passRate" ? `${tick}%` : tick }}
          </text>
          <text
            v-for="grp in barItems"
            :key="`xl-${grp.key}`"
            :x="grp.center"
            :y="V_H - V_PAD.bottom + 16"
            text-anchor="middle"
          >
            {{ truncateLabel(grp.label, barItems.length > 8 ? 8 : 13) }}
          </text>
        </g>

        <g v-for="grp in barItems" :key="`g-${grp.key}`">
          <g v-for="b in grp.bars" :key="b.key">
            <rect
              class="tb-mark"
              :x="b.x"
              :y="b.y"
              :width="b.w"
              :height="b.h"
              :fill="b.color"
              rx="2"
              tabindex="0"
              @pointerenter="hoveredDetail = b.detail"
              @pointerleave="hoveredDetail = null"
              @focus="hoveredDetail = b.detail"
              @blur="hoveredDetail = null"
            >
              <title>{{ b.detail }}</title>
            </rect>
            <text
              v-if="worksheet.showLabels && b.w >= 14"
              class="tb-mark-label"
              :x="b.x + b.w / 2"
              :y="Math.max(14, b.y - 5)"
              text-anchor="middle"
            >
              {{ b.text }}
            </text>
          </g>
        </g>

        <g v-if="worksheet.showAverageLine && averageValue !== null">
          <line
            class="tb-ref-line is-avg"
            :x1="V_PAD.left"
            :x2="W - V_PAD.right"
            :y1="vY(averageValue)"
            :y2="vY(averageValue)"
          />
          <text
            class="tb-ref-tag is-avg"
            :x="W - V_PAD.right"
            :y="vY(averageValue) - 5"
            text-anchor="end"
          >
            Avg {{ fmtVal(averageValue) }}
          </text>
        </g>

        <g v-if="worksheet.showPassLine && passReferenceValue !== null">
          <line
            class="tb-ref-line is-pass"
            :x1="V_PAD.left"
            :x2="W - V_PAD.right"
            :y1="vY(passReferenceValue)"
            :y2="vY(passReferenceValue)"
          />
          <text
            class="tb-ref-tag is-pass"
            :x="V_PAD.left + 4"
            :y="vY(passReferenceValue) - 5"
            text-anchor="start"
          >
            Pass {{ worksheet.measure === "passRate" ? "50%" : passReferenceValue }}
          </text>
        </g>
      </svg>

      <svg
        v-else-if="worksheet.swapped && barItems.length > 0"
        class="tb-chart-svg"
        :viewBox="`0 0 ${W} ${hHeight}`"
        role="img"
        :aria-label="`${measureLabel} by ${dimensionLabel} horizontal bar chart`"
      >
        <g class="chart-grid">
          <line
            v-for="tick in vTicks"
            :key="`hg-${tick}`"
            :x1="hX(tick)"
            :x2="hX(tick)"
            :y1="H_PAD.top"
            :y2="hHeight - H_PAD.bottom"
          />
        </g>
        <g class="chart-axis">
          <text
            v-for="tick in vTicks"
            :key="`hl-${tick}`"
            :x="hX(tick)"
            :y="hHeight - H_PAD.bottom + 16"
            text-anchor="middle"
          >
            {{ worksheet.measure === "passRate" ? `${tick}%` : tick }}
          </text>
          <text
            v-for="grp in barItems"
            :key="`hy-${grp.key}`"
            :x="H_PAD.left - 8"
            :y="grp.center + 3"
            text-anchor="end"
          >
            {{ truncateLabel(grp.label, 18) }}
          </text>
        </g>

        <g v-for="grp in barItems" :key="`hg-${grp.key}`">
          <g v-for="b in grp.bars" :key="b.key">
            <rect
              class="tb-mark"
              :x="b.x"
              :y="b.y"
              :width="b.w"
              :height="b.h"
              :fill="b.color"
              rx="2"
              tabindex="0"
              @pointerenter="hoveredDetail = b.detail"
              @pointerleave="hoveredDetail = null"
              @focus="hoveredDetail = b.detail"
              @blur="hoveredDetail = null"
            >
              <title>{{ b.detail }}</title>
            </rect>
            <text
              v-if="worksheet.showLabels"
              class="tb-mark-label"
              :x="b.x + b.w + 6"
              :y="b.y + b.h / 2 + 3"
              text-anchor="start"
            >
              {{ b.text }}
            </text>
          </g>
        </g>

        <g v-if="worksheet.showAverageLine && averageValue !== null">
          <line
            class="tb-ref-line is-avg"
            :x1="hX(averageValue)"
            :x2="hX(averageValue)"
            :y1="H_PAD.top"
            :y2="hHeight - H_PAD.bottom"
          />
        </g>
        <g v-if="worksheet.showPassLine && passReferenceValue !== null">
          <line
            class="tb-ref-line is-pass"
            :x1="hX(passReferenceValue)"
            :x2="hX(passReferenceValue)"
            :y1="H_PAD.top"
            :y2="hHeight - H_PAD.bottom"
          />
        </g>
      </svg>

      <ul v-if="hasBreakdown" class="chart-legend">
        <li v-for="(s, si) in breakdownSeries" :key="s.key">
          <span class="swatch" :style="{ background: seriesColor(si) }" />
          {{ s.label }}
        </li>
      </ul>
    </div>

    <!-- 2. STACKED BAR -->
    <div v-else-if="concreteType === 'stacked-bar'" class="tb-svg-wrap">
      <svg
        class="tb-chart-svg"
        :viewBox="`0 0 ${W} ${worksheet.swapped ? hHeight : V_H}`"
        role="img"
        aria-label="Stacked bar chart"
      >
        <g class="chart-grid">
          <template v-if="!worksheet.swapped">
            <line
              v-for="tick in stackedTicks"
              :key="`sg-${tick}`"
              :x1="V_PAD.left"
              :x2="W - V_PAD.right"
              :y1="vY(tick, stackedMax)"
              :y2="vY(tick, stackedMax)"
            />
          </template>
          <template v-else>
            <line
              v-for="tick in stackedTicks"
              :key="`shg-${tick}`"
              :x1="hX(tick, stackedMax)"
              :x2="hX(tick, stackedMax)"
              :y1="H_PAD.top"
              :y2="hHeight - H_PAD.bottom"
            />
          </template>
        </g>

        <g class="chart-axis">
          <template v-if="!worksheet.swapped">
            <text
              v-for="tick in stackedTicks"
              :key="`syl-${tick}`"
              :x="V_PAD.left - 8"
              :y="vY(tick, stackedMax) + 3"
              text-anchor="end"
            >
              {{ worksheet.stackedNormalized ? `${tick}%` : tick }}
            </text>
            <text
              v-for="g in stackedGroups"
              :key="`sxl-${g.key}`"
              :x="g.center"
              :y="V_H - V_PAD.bottom + 16"
              text-anchor="middle"
            >
              {{ truncateLabel(g.label, stackedGroups.length > 8 ? 8 : 13) }}
            </text>
          </template>
          <template v-else>
            <text
              v-for="tick in stackedTicks"
              :key="`shxl-${tick}`"
              :x="hX(tick, stackedMax)"
              :y="hHeight - H_PAD.bottom + 16"
              text-anchor="middle"
            >
              {{ worksheet.stackedNormalized ? `${tick}%` : tick }}
            </text>
            <text
              v-for="g in stackedGroups"
              :key="`shyl-${g.key}`"
              :x="H_PAD.left - 8"
              :y="g.center + 3"
              text-anchor="end"
            >
              {{ truncateLabel(g.label, 18) }}
            </text>
          </template>
        </g>

        <g v-for="g in stackedGroups" :key="`sg-${g.key}`">
          <rect
            v-for="seg in g.segments"
            :key="seg.key"
            class="tb-mark"
            :x="seg.x"
            :y="seg.y"
            :width="seg.w"
            :height="seg.h"
            :fill="seg.color"
            tabindex="0"
            @pointerenter="hoveredDetail = seg.detail"
            @pointerleave="hoveredDetail = null"
            @focus="hoveredDetail = seg.detail"
            @blur="hoveredDetail = null"
          >
            <title>{{ seg.detail }}</title>
          </rect>
          <text
            v-if="worksheet.showLabels && !worksheet.swapped"
            class="tb-mark-label"
            :x="g.center"
            :y="Math.max(14, g.topY - 5)"
            text-anchor="middle"
          >
            {{ g.totalText }}
          </text>
          <text
            v-else-if="worksheet.showLabels && worksheet.swapped"
            class="tb-mark-label"
            :x="g.rightX + 6"
            :y="g.center + 3"
            text-anchor="start"
          >
            {{ g.totalText }}
          </text>
        </g>
      </svg>

      <ul v-if="hasBreakdown" class="chart-legend">
        <li v-for="(s, si) in breakdownSeries" :key="s.key">
          <span class="swatch" :style="{ background: seriesColor(si) }" />
          {{ s.label }}
        </li>
      </ul>
    </div>

    <!-- 3 & 4. LINE & AREA -->
    <template v-else-if="concreteType === 'line' && worksheet.lineTrajectory">
      <SlopeChart :rows="slopeRows" />
    </template>

    <div v-else-if="concreteType === 'line' || concreteType === 'area'" class="tb-svg-wrap">
      <svg
        class="tb-chart-svg"
        :viewBox="`0 0 ${W} ${V_H}`"
        role="img"
        :aria-label="`${concreteType} chart`"
      >
        <g class="chart-grid">
          <line
            v-for="tick in vTicks"
            :key="`lg-${tick}`"
            :x1="V_PAD.left"
            :x2="W - V_PAD.right"
            :y1="vY(tick)"
            :y2="vY(tick)"
          />
        </g>
        <g class="chart-axis">
          <text
            v-for="tick in vTicks"
            :key="`lyl-${tick}`"
            :x="V_PAD.left - 8"
            :y="vY(tick) + 3"
            text-anchor="end"
          >
            {{ worksheet.measure === "passRate" ? `${tick}%` : tick }}
          </text>
          <text
            v-for="xl in lineAreaModel.xLabels"
            :key="`lxl-${xl.label}`"
            :x="xl.x"
            :y="V_H - V_PAD.bottom + 16"
            text-anchor="middle"
          >
            {{ truncateLabel(xl.label, lineAreaModel.xLabels.length > 8 ? 8 : 13) }}
          </text>
        </g>

        <g v-for="s in lineAreaModel.series" :key="s.key">
          <path
            v-if="concreteType === 'area' && s.areaPath"
            :d="s.areaPath"
            :fill="s.color"
            fill-opacity="0.22"
          />
          <polyline
            v-if="s.polyline"
            class="series-line"
            :points="s.polyline"
            :stroke="s.color"
          />
          <g v-for="(pt, pi) in s.valid" :key="`${s.key}-${pi}`">
            <circle
              class="tb-mark"
              :cx="pt.x"
              :cy="pt.y"
              r="4.5"
              :fill="s.color"
              stroke="var(--tb-card)"
              stroke-width="1.5"
              tabindex="0"
              @pointerenter="hoveredDetail = pt.detail"
              @pointerleave="hoveredDetail = null"
              @focus="hoveredDetail = pt.detail"
              @blur="hoveredDetail = null"
            >
              <title>{{ pt.detail }}</title>
            </circle>
            <text
              v-if="worksheet.showLabels && !hasBreakdown"
              class="tb-mark-label"
              :x="pt.x"
              :y="Math.max(14, pt.y - 8)"
              text-anchor="middle"
            >
              {{ fmtVal(pt.val) }}
            </text>
          </g>
        </g>

        <g v-if="worksheet.showAverageLine && averageValue !== null">
          <line
            class="tb-ref-line is-avg"
            :x1="V_PAD.left"
            :x2="W - V_PAD.right"
            :y1="vY(averageValue)"
            :y2="vY(averageValue)"
          />
        </g>
        <g v-if="worksheet.showPassLine && passReferenceValue !== null">
          <line
            class="tb-ref-line is-pass"
            :x1="V_PAD.left"
            :x2="W - V_PAD.right"
            :y1="vY(passReferenceValue)"
            :y2="vY(passReferenceValue)"
          />
        </g>
      </svg>

      <ul v-if="hasBreakdown" class="chart-legend">
        <li v-for="s in lineAreaModel.series" :key="s.key">
          <span class="swatch" :style="{ background: s.color }" />
          {{ s.label }}
        </li>
      </ul>
    </div>

    <!-- 5. SCATTER / BUBBLE -->
    <div v-else-if="concreteType === 'scatter'" class="tb-svg-wrap">
      <template v-if="scatterModel">
        <svg
          class="tb-chart-svg"
          :viewBox="`0 0 ${W} ${V_H}`"
          role="img"
          :aria-label="`${scatterModel.yLabel} versus ${scatterModel.xLabel} scatter plot`"
        >
          <g class="chart-grid">
            <line
              v-for="tick in scatterModel.yTicks"
              :key="`scy-${tick}`"
              :x1="V_PAD.left"
              :x2="W - V_PAD.right"
              :y1="scatterModel.yPos(tick)"
              :y2="scatterModel.yPos(tick)"
            />
            <line
              v-for="tick in scatterModel.xTicks"
              :key="`scx-${tick}`"
              :x1="scatterModel.xPos(tick)"
              :x2="scatterModel.xPos(tick)"
              :y1="V_PAD.top"
              :y2="V_H - V_PAD.bottom"
            />
          </g>
          <g class="chart-axis">
            <text
              v-for="tick in scatterModel.yTicks"
              :key="`scyl-${tick}`"
              :x="V_PAD.left - 8"
              :y="scatterModel.yPos(tick) + 3"
              text-anchor="end"
            >
              {{ tick }}
            </text>
            <text
              v-for="tick in scatterModel.xTicks"
              :key="`scxl-${tick}`"
              :x="scatterModel.xPos(tick)"
              :y="V_H - V_PAD.bottom + 16"
              text-anchor="middle"
            >
              {{ tick }}
            </text>
            <text :x="W / 2" :y="V_H - 10" text-anchor="middle">
              {{ scatterModel.xLabel }}
            </text>
            <text :x="V_PAD.left" :y="14" text-anchor="start">
              {{ scatterModel.yLabel }}
            </text>
          </g>

          <line
            v-if="scatterModel.trendLine"
            class="tb-ref-line is-avg"
            :x1="scatterModel.trendLine.x1"
            :y1="scatterModel.trendLine.y1"
            :x2="scatterModel.trendLine.x2"
            :y2="scatterModel.trendLine.y2"
          />

          <g v-for="pt in scatterModel.points" :key="pt.id">
            <circle
              class="tb-mark"
              :cx="pt.cx"
              :cy="pt.cy"
              :r="pt.r"
              :fill="pt.color"
              fill-opacity="0.72"
              stroke="var(--tb-card)"
              stroke-width="1.2"
              tabindex="0"
              @pointerenter="hoveredDetail = `${pt.label} · ${pt.details}`"
              @pointerleave="hoveredDetail = null"
              @focus="hoveredDetail = `${pt.label} · ${pt.details}`"
              @blur="hoveredDetail = null"
            >
              <title>{{ pt.label }} — {{ pt.details }}</title>
            </circle>
            <text
              v-if="worksheet.showLabels && scatterModel.granularity === 'group'"
              class="tb-mark-label"
              :x="pt.cx"
              :y="pt.cy - pt.r - 4"
              text-anchor="middle"
            >
              {{ truncateLabel(pt.label, 12) }}
            </text>
          </g>
        </svg>

        <ul class="chart-legend">
          <li v-for="item in scatterModel.legend.slice(0, 8)" :key="item.key">
            <span class="swatch" :style="{ background: item.color }" />
            {{ item.label }}
          </li>
        </ul>
      </template>
      <p v-else class="chart-empty">No scatter points match the current filters.</p>
    </div>

    <!-- 6. PIE / DONUT -->
    <div v-else-if="concreteType === 'pie'" class="tb-pie-layout">
      <template v-if="pieModel">
        <svg
          class="tb-pie-svg"
          viewBox="0 0 350 280"
          role="img"
          :aria-label="`${measureLabel} by ${dimensionLabel} ${worksheet.donut ? 'donut' : 'pie'} chart`"
        >
          <g v-for="s in pieModel.slices" :key="s.key">
            <path
              class="tb-mark"
              :d="s.path"
              :fill="s.color"
              stroke="var(--tb-card)"
              stroke-width="2"
              tabindex="0"
              @pointerenter="hoveredDetail = s.detail"
              @pointerleave="hoveredDetail = null"
              @focus="hoveredDetail = s.detail"
              @blur="hoveredDetail = null"
            >
              <title>{{ s.detail }}</title>
            </path>
            <text
              v-if="worksheet.showLabels && s.showPct"
              class="tb-pie-pct"
              :x="s.lx"
              :y="s.ly"
              text-anchor="middle"
              dominant-baseline="middle"
            >
              {{ s.pct }}%
            </text>
          </g>
          <g v-if="worksheet.donut">
            <text
              class="tb-donut-total"
              :x="pieModel.cx"
              :y="pieModel.cy - 4"
              text-anchor="middle"
            >
              {{ pieModel.totalText }}
            </text>
            <text
              class="tb-donut-sub"
              :x="pieModel.cx"
              :y="pieModel.cy + 14"
              text-anchor="middle"
            >
              Total
            </text>
          </g>
        </svg>

        <ul class="tb-pie-legend">
          <li
            v-for="s in pieModel.slices"
            :key="s.key"
            class="tb-pie-legend-row"
            @pointerenter="hoveredDetail = s.detail"
            @pointerleave="hoveredDetail = null"
          >
            <span class="swatch" :style="{ background: s.color }" />
            <span class="tb-pie-legend-label">{{ s.label }}</span>
            <span class="tb-pie-legend-val">{{ s.valueText }} ({{ s.pct }}%)</span>
          </li>
        </ul>
      </template>
      <p v-else class="chart-empty">No positive values to display as a pie chart.</p>
    </div>

    <!-- 7. HEATMAP -->
    <div v-else-if="concreteType === 'heatmap'" class="table-scroll">
      <table class="tb-heatmap-table">
        <thead>
          <tr>
            <th scope="col">{{ dimensionLabel }}</th>
            <th v-for="col in heatmapModel.cols" :key="col.key" scope="col">
              {{ col.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in heatmapModel.rows" :key="row.key">
            <th scope="row">{{ row.label }}</th>
            <td
              v-for="cell in row.cells"
              :key="cell.key"
              :class="{ 'is-empty': cell.isEmpty }"
              :style="!cell.isEmpty ? { '--heat': cell.intensity } : undefined"
              tabindex="0"
              @pointerenter="hoveredDetail = cell.detail"
              @pointerleave="hoveredDetail = null"
              @focus="hoveredDetail = cell.detail"
              @blur="hoveredDetail = null"
            >
              <span class="tb-heat-val">{{ cell.display }}</span>
              <span class="tb-heat-n">n={{ cell.students }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 8. TREEMAP -->
    <div v-else-if="concreteType === 'treemap'" class="tb-svg-wrap">
      <svg
        v-if="treemapRects.length > 0"
        class="tb-chart-svg"
        viewBox="0 0 720 290"
        role="img"
        :aria-label="`${measureLabel} by ${dimensionLabel} treemap`"
      >
        <g v-for="r in treemapRects" :key="r.key">
          <rect
            class="tb-mark"
            :x="r.x + 1.5"
            :y="r.y + 1.5"
            :width="Math.max(0, r.width - 3)"
            :height="Math.max(0, r.height - 3)"
            :fill="r.color"
            rx="3"
            tabindex="0"
            @pointerenter="hoveredDetail = r.details"
            @pointerleave="hoveredDetail = null"
            @focus="hoveredDetail = r.details"
            @blur="hoveredDetail = null"
          >
            <title>{{ r.details }}</title>
          </rect>
          <text
            v-if="r.width >= 64 && r.height >= 36"
            class="tb-treemap-label"
            :x="r.x + 8"
            :y="r.y + 18"
          >
            {{ truncateLabel(r.label, Math.floor(r.width / 8)) }}
          </text>
          <text
            v-if="worksheet.showLabels && r.width >= 64 && r.height >= 52"
            class="tb-treemap-val"
            :x="r.x + 8"
            :y="r.y + 34"
          >
            {{ r.display }}
          </text>
        </g>
      </svg>
      <p v-else class="chart-empty">No positive values to plot in treemap.</p>
    </div>

    <!-- 9. HISTOGRAM -->
    <div v-else-if="concreteType === 'histogram'" class="tb-svg-wrap">
      <template v-if="histogramModel">
        <svg
          class="tb-chart-svg"
          :viewBox="`0 0 ${W} ${V_H}`"
          role="img"
          :aria-label="`Histogram of ${histogramModel.fieldLabel}`"
        >
          <g class="chart-grid">
            <line
              v-for="tick in histogramModel.yTicks"
              :key="`hg-${tick}`"
              :x1="V_PAD.left"
              :x2="W - V_PAD.right"
              :y1="vY(tick, histogramModel.yMax)"
              :y2="vY(tick, histogramModel.yMax)"
            />
          </g>
          <g class="chart-axis">
            <text
              v-for="tick in histogramModel.yTicks"
              :key="`hyl-${tick}`"
              :x="V_PAD.left - 8"
              :y="vY(tick, histogramModel.yMax) + 3"
              text-anchor="end"
            >
              {{ tick }}
            </text>
            <text
              v-for="bar in histogramModel.bars"
              :key="`hxl-${bar.key}`"
              :x="bar.centerX"
              :y="V_H - V_PAD.bottom + 16"
              text-anchor="middle"
            >
              {{ truncateLabel(bar.label, 9) }}
            </text>
            <text :x="W / 2" :y="V_H - 10" text-anchor="middle">
              {{ histogramModel.fieldLabel }}
            </text>
          </g>

          <g v-for="bar in histogramModel.bars" :key="`hb-${bar.key}`">
            <rect
              v-for="sl in bar.slices"
              :key="sl.key"
              class="tb-mark"
              :x="sl.x"
              :y="sl.y"
              :width="sl.w"
              :height="sl.h"
              :fill="sl.color"
              tabindex="0"
              @pointerenter="hoveredDetail = sl.detail"
              @pointerleave="hoveredDetail = null"
              @focus="hoveredDetail = sl.detail"
              @blur="hoveredDetail = null"
            >
              <title>{{ sl.detail }}</title>
            </rect>
            <text
              v-if="worksheet.showLabels && bar.count > 0"
              class="tb-mark-label"
              :x="bar.centerX"
              :y="Math.max(14, bar.topY - 5)"
              text-anchor="middle"
            >
              {{ bar.count }}
            </text>
          </g>

          <g v-if="worksheet.showAverageLine && histogramModel.meanX !== null">
            <line
              class="tb-ref-line is-avg"
              :x1="histogramModel.meanX"
              :x2="histogramModel.meanX"
              :y1="V_PAD.top"
              :y2="V_H - V_PAD.bottom"
            />
            <text
              class="tb-ref-tag is-avg"
              :x="histogramModel.meanX + 4"
              :y="V_PAD.top + 12"
            >
              Mean {{ histogramModel.mean }}
            </text>
          </g>

          <g v-if="histogramModel.passX !== null">
            <line
              class="tb-ref-line is-pass"
              :x1="histogramModel.passX"
              :x2="histogramModel.passX"
              :y1="V_PAD.top"
              :y2="V_H - V_PAD.bottom"
            />
          </g>
        </svg>

        <ul v-if="histogramModel.legend.length > 0" class="chart-legend">
          <li v-for="l in histogramModel.legend" :key="l.key">
            <span class="swatch" :style="{ background: l.color }" />
            {{ l.label }}
          </li>
        </ul>
      </template>
      <p v-else class="chart-empty">No histogram bins available for current filters.</p>
    </div>

    <!-- 10. BOX PLOT -->
    <div v-else-if="concreteType === 'boxplot'" class="tb-svg-wrap">
      <template v-if="boxplotModel">
        <svg
          v-if="!worksheet.swapped"
          class="tb-chart-svg"
          :viewBox="`0 0 ${W} ${V_H}`"
          role="img"
          :aria-label="`Box plot of ${boxplotModel.fieldLabel} by ${dimensionLabel}`"
        >
          <g class="chart-grid">
            <line
              v-for="tick in boxplotModel.ticks"
              :key="`bpg-${tick}`"
              :x1="V_PAD.left"
              :x2="W - V_PAD.right"
              :y1="boxplotModel.yPos(tick)"
              :y2="boxplotModel.yPos(tick)"
            />
          </g>
          <g class="chart-axis">
            <text
              v-for="tick in boxplotModel.ticks"
              :key="`bpyl-${tick}`"
              :x="V_PAD.left - 8"
              :y="boxplotModel.yPos(tick) + 3"
              text-anchor="end"
            >
              {{ tick }}
            </text>
            <text
              v-for="item in boxplotModel.items"
              :key="`bpxl-${item.key}`"
              :x="item.cx"
              :y="V_H - V_PAD.bottom + 16"
              text-anchor="middle"
            >
              {{ truncateLabel(item.label, boxplotModel.items.length > 8 ? 8 : 13) }}
            </text>
          </g>

          <line
            v-if="boxplotModel.passVal !== null"
            class="tb-ref-line is-pass"
            :x1="V_PAD.left"
            :x2="W - V_PAD.right"
            :y1="boxplotModel.yPos(boxplotModel.passVal)"
            :y2="boxplotModel.yPos(boxplotModel.passVal)"
          />

          <g
            v-for="item in boxplotModel.items"
            :key="`bp-${item.key}`"
            class="tb-mark"
            tabindex="0"
            @pointerenter="hoveredDetail = item.detail"
            @pointerleave="hoveredDetail = null"
            @focus="hoveredDetail = item.detail"
            @blur="hoveredDetail = null"
          >
            <title>{{ item.detail }}</title>
            <line
              :x1="item.cx"
              :x2="item.cx"
              :y1="boxplotModel.yPos(item.max)"
              :y2="boxplotModel.yPos(item.min)"
              stroke="var(--tb-ink)"
              stroke-width="1.5"
            />
            <line
              :x1="item.cx - item.boxW * 0.3"
              :x2="item.cx + item.boxW * 0.3"
              :y1="boxplotModel.yPos(item.max)"
              :y2="boxplotModel.yPos(item.max)"
              stroke="var(--tb-ink)"
              stroke-width="1.5"
            />
            <line
              :x1="item.cx - item.boxW * 0.3"
              :x2="item.cx + item.boxW * 0.3"
              :y1="boxplotModel.yPos(item.min)"
              :y2="boxplotModel.yPos(item.min)"
              stroke="var(--tb-ink)"
              stroke-width="1.5"
            />
            <rect
              :x="item.cx - item.boxW / 2"
              :y="boxplotModel.yPos(item.q3)"
              :width="item.boxW"
              :height="Math.max(2, boxplotModel.yPos(item.q1) - boxplotModel.yPos(item.q3))"
              :fill="item.color"
              fill-opacity="0.7"
              stroke="var(--tb-ink)"
              stroke-width="1.2"
              rx="2"
            />
            <line
              :x1="item.cx - item.boxW / 2"
              :x2="item.cx + item.boxW / 2"
              :y1="boxplotModel.yPos(item.median)"
              :y2="boxplotModel.yPos(item.median)"
              stroke="var(--tb-card)"
              stroke-width="2.2"
            />
            <circle
              :cx="item.cx"
              :cy="boxplotModel.yPos(item.mean)"
              r="3"
              fill="var(--tb-ink)"
            />
            <text
              v-if="worksheet.showLabels"
              class="tb-mark-label"
              :x="item.cx"
              :y="Math.max(14, boxplotModel.yPos(item.max) - 6)"
              text-anchor="middle"
            >
              {{ item.median }}
            </text>
          </g>
        </svg>

        <svg
          v-else
          class="tb-chart-svg"
          :viewBox="`0 0 ${W} ${boxplotModel.hH}`"
          role="img"
          :aria-label="`Horizontal box plot of ${boxplotModel.fieldLabel} by ${dimensionLabel}`"
        >
          <g class="chart-grid">
            <line
              v-for="tick in boxplotModel.ticks"
              :key="`bhg-${tick}`"
              :x1="boxplotModel.xPos(tick)"
              :x2="boxplotModel.xPos(tick)"
              :y1="H_PAD.top"
              :y2="boxplotModel.hH - H_PAD.bottom"
            />
          </g>
          <g class="chart-axis">
            <text
              v-for="tick in boxplotModel.ticks"
              :key="`bhxl-${tick}`"
              :x="boxplotModel.xPos(tick)"
              :y="boxplotModel.hH - H_PAD.bottom + 16"
              text-anchor="middle"
            >
              {{ tick }}
            </text>
            <text
              v-for="item in boxplotModel.items"
              :key="`bhyl-${item.key}`"
              :x="H_PAD.left - 8"
              :y="item.cy + 3"
              text-anchor="end"
            >
              {{ truncateLabel(item.label, 18) }}
            </text>
          </g>

          <g
            v-for="item in boxplotModel.items"
            :key="`bph-${item.key}`"
            class="tb-mark"
            tabindex="0"
            @pointerenter="hoveredDetail = item.detail"
            @pointerleave="hoveredDetail = null"
            @focus="hoveredDetail = item.detail"
            @blur="hoveredDetail = null"
          >
            <title>{{ item.detail }}</title>
            <line
              :x1="boxplotModel.xPos(item.min)"
              :x2="boxplotModel.xPos(item.max)"
              :y1="item.cy"
              :y2="item.cy"
              stroke="var(--tb-ink)"
              stroke-width="1.5"
            />
            <rect
              :x="boxplotModel.xPos(item.q1)"
              :y="item.cy - item.boxH / 2"
              :width="Math.max(2, boxplotModel.xPos(item.q3) - boxplotModel.xPos(item.q1))"
              :height="item.boxH"
              :fill="item.color"
              fill-opacity="0.7"
              stroke="var(--tb-ink)"
              stroke-width="1.2"
              rx="2"
            />
            <line
              :x1="boxplotModel.xPos(item.median)"
              :x2="boxplotModel.xPos(item.median)"
              :y1="item.cy - item.boxH / 2"
              :y2="item.cy + item.boxH / 2"
              stroke="var(--tb-card)"
              stroke-width="2.2"
            />
            <text
              v-if="worksheet.showLabels"
              class="tb-mark-label"
              :x="boxplotModel.xPos(item.max) + 6"
              :y="item.cy + 3"
              text-anchor="start"
            >
              {{ item.median }}
            </text>
          </g>
        </svg>
      </template>
      <p v-else class="chart-empty">No box plot groups match the current filters.</p>
    </div>

    <!-- 11. LOLLIPOP -->
    <div v-else-if="concreteType === 'lollipop'" class="tb-svg-wrap">
      <svg
        v-if="!worksheet.swapped"
        class="tb-chart-svg"
        :viewBox="`0 0 ${W} ${V_H}`"
        role="img"
        :aria-label="`${measureLabel} by ${dimensionLabel} lollipop chart`"
      >
        <g class="chart-grid">
          <line
            v-for="tick in vTicks"
            :key="`log-${tick}`"
            :x1="V_PAD.left"
            :x2="W - V_PAD.right"
            :y1="vY(tick)"
            :y2="vY(tick)"
          />
        </g>
        <g class="chart-axis">
          <text
            v-for="tick in vTicks"
            :key="`loyl-${tick}`"
            :x="V_PAD.left - 8"
            :y="vY(tick) + 3"
            text-anchor="end"
          >
            {{ worksheet.measure === "passRate" ? `${tick}%` : tick }}
          </text>
          <text
            v-for="it in lollipopItems"
            :key="`loxl-${it.key}`"
            :x="it.vx"
            :y="V_H - V_PAD.bottom + 16"
            text-anchor="middle"
          >
            {{ truncateLabel(it.label, lollipopItems.length > 8 ? 8 : 13) }}
          </text>
        </g>

        <g v-for="it in lollipopItems" :key="`lo-${it.key}`">
          <line
            :x1="it.vx"
            :x2="it.vx"
            :y1="it.vBase"
            :y2="it.vy"
            :stroke="it.color"
            stroke-width="2.5"
          />
          <circle
            class="tb-mark"
            :cx="it.vx"
            :cy="it.vy"
            r="6.5"
            :fill="it.color"
            stroke="var(--tb-card)"
            stroke-width="1.5"
            tabindex="0"
            @pointerenter="hoveredDetail = it.detail"
            @pointerleave="hoveredDetail = null"
            @focus="hoveredDetail = it.detail"
            @blur="hoveredDetail = null"
          >
            <title>{{ it.detail }}</title>
          </circle>
          <text
            v-if="worksheet.showLabels"
            class="tb-mark-label"
            :x="it.vx"
            :y="Math.max(14, it.vy - 10)"
            text-anchor="middle"
          >
            {{ it.text }}
          </text>
        </g>
      </svg>

      <svg
        v-else
        class="tb-chart-svg"
        :viewBox="`0 0 ${W} ${hHeight}`"
        role="img"
        :aria-label="`${measureLabel} by ${dimensionLabel} horizontal lollipop chart`"
      >
        <g class="chart-grid">
          <line
            v-for="tick in vTicks"
            :key="`lohg-${tick}`"
            :x1="hX(tick)"
            :x2="hX(tick)"
            :y1="H_PAD.top"
            :y2="hHeight - H_PAD.bottom"
          />
        </g>
        <g class="chart-axis">
          <text
            v-for="tick in vTicks"
            :key="`lohxl-${tick}`"
            :x="hX(tick)"
            :y="hHeight - H_PAD.bottom + 16"
            text-anchor="middle"
          >
            {{ worksheet.measure === "passRate" ? `${tick}%` : tick }}
          </text>
          <text
            v-for="it in lollipopItems"
            :key="`lohyl-${it.key}`"
            :x="H_PAD.left - 8"
            :y="it.hy + 3"
            text-anchor="end"
          >
            {{ truncateLabel(it.label, 18) }}
          </text>
        </g>

        <g v-for="it in lollipopItems" :key="`loh-${it.key}`">
          <line
            :x1="it.hBase"
            :x2="it.hx"
            :y1="it.hy"
            :y2="it.hy"
            :stroke="it.color"
            stroke-width="2.5"
          />
          <circle
            class="tb-mark"
            :cx="it.hx"
            :cy="it.hy"
            r="6"
            :fill="it.color"
            stroke="var(--tb-card)"
            stroke-width="1.5"
            tabindex="0"
            @pointerenter="hoveredDetail = it.detail"
            @pointerleave="hoveredDetail = null"
            @focus="hoveredDetail = it.detail"
            @blur="hoveredDetail = null"
          >
            <title>{{ it.detail }}</title>
          </circle>
          <text
            v-if="worksheet.showLabels"
            class="tb-mark-label"
            :x="it.hx + 10"
            :y="it.hy + 3"
            text-anchor="start"
          >
            {{ it.text }}
          </text>
        </g>
      </svg>
    </div>

    <!-- 12. TEXT / PIVOT TABLE -->
    <div v-else class="table-scroll">
      <table v-if="hasBreakdown" class="tb-text-table">
        <thead>
          <tr>
            <th scope="col">{{ dimensionLabel }} \ {{ breakdownLabel }}</th>
            <th v-for="col in breakdownSeries" :key="col.key" scope="col">
              {{ col.label }}
            </th>
            <th scope="col">Row Total/Avg</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in displayGroups" :key="row.key">
            <th scope="row">{{ row.label }}</th>
            <td
              v-for="col in breakdownSeries"
              :key="`${row.key}-${col.key}`"
              class="is-heated"
              :style="{
                '--heat-ratio': cellHeatRatio(cellAt(row.key, col.key)?.value ?? null),
              }"
            >
              {{ fmtVal(cellAt(row.key, col.key)?.value ?? null) }}
            </td>
            <td class="tb-pivot-summary">{{ fmtVal(row.value) }}</td>
          </tr>
        </tbody>
      </table>

      <table v-else class="tb-text-table">
        <thead>
          <tr>
            <th scope="col">{{ dimensionLabel }}</th>
            <th scope="col">Students</th>
            <th scope="col">Avg G1</th>
            <th scope="col">Avg G2</th>
            <th scope="col">Avg G3</th>
            <th scope="col">Med G3</th>
            <th scope="col">Pass rate</th>
            <th scope="col">Absences</th>
            <th scope="col">Failures</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in displayGroups" :key="row.key">
            <td>{{ row.label }}</td>
            <td
              :class="{ 'is-heated': worksheet.measure === 'students' }"
              :style="worksheet.measure === 'students' ? { '--heat-ratio': cellHeatRatio(row.students) } : undefined"
            >
              {{ formatNumber(row.students) }}
            </td>
            <td
              :class="{ 'is-heated': worksheet.measure === 'avgG1' }"
              :style="worksheet.measure === 'avgG1' ? { '--heat-ratio': cellHeatRatio(row.avgG1) } : undefined"
            >
              {{ formatAverage(row.avgG1) }}
            </td>
            <td
              :class="{ 'is-heated': worksheet.measure === 'avgG2' }"
              :style="worksheet.measure === 'avgG2' ? { '--heat-ratio': cellHeatRatio(row.avgG2) } : undefined"
            >
              {{ formatAverage(row.avgG2) }}
            </td>
            <td
              :class="{ 'is-heated': worksheet.measure === 'avgG3' }"
              :style="worksheet.measure === 'avgG3' ? { '--heat-ratio': cellHeatRatio(row.avgG3) } : undefined"
            >
              {{ formatAverage(row.avgG3) }}
            </td>
            <td
              :class="{ 'is-heated': worksheet.measure === 'medianG3' }"
              :style="worksheet.measure === 'medianG3' ? { '--heat-ratio': cellHeatRatio(row.medianG3) } : undefined"
            >
              {{ formatAverage(row.medianG3) }}
            </td>
            <td
              :class="{ 'is-heated': worksheet.measure === 'passRate' }"
              :style="worksheet.measure === 'passRate' ? { '--heat-ratio': cellHeatRatio(row.passRate) } : undefined"
            >
              {{ formatPercent(row.passRate) }}
            </td>
            <td
              :class="{ 'is-heated': worksheet.measure === 'avgAbsences' }"
              :style="worksheet.measure === 'avgAbsences' ? { '--heat-ratio': cellHeatRatio(row.avgAbsences) } : undefined"
            >
              {{ formatAverage(row.avgAbsences) }}
            </td>
            <td
              :class="{ 'is-heated': worksheet.measure === 'avgFailures' }"
              :style="worksheet.measure === 'avgFailures' ? { '--heat-ratio': cellHeatRatio(row.avgFailures) } : undefined"
            >
              {{ formatAverage(row.avgFailures) }}
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Cohort Summary</th>
            <td>{{ formatNumber(data.kpis.students) }}</td>
            <td>—</td>
            <td>—</td>
            <td>{{ formatAverage(data.kpis.avgG3) }}</td>
            <td>—</td>
            <td>{{ formatPercent(data.kpis.passRate) }}</td>
            <td>{{ formatAverage(data.kpis.avgAbsences) }}</td>
            <td>—</td>
          </tr>
        </tfoot>
      </table>
    </div>

    <p v-if="worksheet.showTooltip" class="tb-tooltip-strip" aria-live="polite">
      <template v-if="hoveredDetail">
        <strong>{{ hoveredDetail }}</strong>
      </template>
      <template v-else>
        Hover or focus any mark to inspect values.
      </template>
    </p>
  </article>
</template>

<style scoped>
.tb-viz-card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-inline-size: 0;
  padding: 0.65rem 0.75rem;
  border: 1px solid var(--tb-card-border);
  background: var(--tb-card);
  box-shadow: var(--tb-shadow);
}

.tb-viz-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.4rem;
}

.tb-viz-title {
  margin: 0;
  font-size: 0.86rem;
  font-weight: 600;
}

.tb-viz-meta {
  margin: 0;
  color: var(--tb-muted);
  font-size: 0.7rem;
}

.tb-svg-wrap {
  min-inline-size: 0;
  overflow-x: auto;
}

.tb-chart-svg {
  inline-size: 100%;
  block-size: auto;
  max-block-size: 21rem;
}

.tb-mark {
  cursor: pointer;
  transition: opacity 120ms ease;
}

.tb-mark:hover,
.tb-mark:focus-visible {
  opacity: 0.82;
  outline: 2px solid var(--tb-ink);
  outline-offset: 1px;
}

.tb-mark-label {
  fill: var(--tb-ink);
  font-family: var(--app-mono);
  font-size: 10px;
  font-weight: 600;
}

.tb-ref-line {
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
}

.tb-ref-line.is-avg {
  stroke: var(--tb-ink);
}

.tb-ref-line.is-pass {
  stroke: var(--app-warn);
}

.tb-ref-tag {
  font-family: var(--app-mono);
  font-size: 10px;
  font-weight: 600;
}

.tb-ref-tag.is-avg {
  fill: var(--tb-ink);
}

.tb-ref-tag.is-pass {
  fill: var(--app-warn);
}

.tb-pie-layout {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem;
}

.tb-pie-svg {
  inline-size: min(21rem, 100%);
  block-size: auto;
}

.tb-pie-pct {
  fill: #ffffff;
  font-family: var(--app-mono);
  font-size: 10px;
  font-weight: 700;
  pointer-events: none;
}

.tb-donut-total {
  fill: var(--tb-ink);
  font-size: 1.05rem;
  font-weight: 700;
}

.tb-donut-sub {
  fill: var(--tb-muted);
  font-size: 0.68rem;
  text-transform: uppercase;
}

.tb-pie-legend {
  display: flex;
  flex: 1 1 12rem;
  flex-direction: column;
  gap: 0.3rem;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.74rem;
}

.tb-pie-legend-row {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.2rem 0.35rem;
  border-radius: 3px;
}

@media (hover: hover) {
  .tb-pie-legend-row:hover {
    background: var(--tb-hover);
  }
}

.tb-pie-legend-label {
  flex: 1;
}

.tb-pie-legend-val {
  color: var(--tb-muted);
  font-family: var(--app-mono);
  font-size: 0.7rem;
}

.tb-heatmap-table,
.tb-text-table {
  inline-size: 100%;
  border-collapse: collapse;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}

.tb-heatmap-table th,
.tb-heatmap-table td {
  padding: 0.45rem 0.5rem;
  border: 1px solid var(--tb-card-border);
  text-align: center;
}

.tb-heatmap-table thead th,
.tb-heatmap-table tbody th {
  background: var(--tb-shelf);
  color: var(--tb-muted);
  font-family: var(--app-mono);
  font-size: 0.65rem;
  text-transform: uppercase;
}

.tb-heatmap-table tbody th {
  text-align: start;
  color: var(--tb-ink);
}

.tb-heatmap-table td {
  background: color-mix(
    in oklab,
    var(--tb-accent) calc(var(--heat, 0) * 0.55%),
    var(--tb-card)
  );
  cursor: pointer;
}

.tb-heatmap-table td.is-empty {
  background: var(--tb-shelf);
  color: var(--tb-muted);
}

.tb-heat-val {
  display: block;
  font-weight: 700;
}

.tb-heat-n {
  display: block;
  color: var(--tb-muted);
  font-family: var(--app-mono);
  font-size: 0.6rem;
}

.tb-treemap-label {
  fill: #ffffff;
  font-size: 11px;
  font-weight: 700;
  pointer-events: none;
}

.tb-treemap-val {
  fill: rgb(255 255 255 / 0.9);
  font-family: var(--app-mono);
  font-size: 10px;
  pointer-events: none;
}

.tb-text-table th,
.tb-text-table td {
  padding: 0.38rem 0.5rem;
  border-block-end: 1px solid var(--tb-card-border);
  text-align: end;
}

.tb-text-table th:first-child,
.tb-text-table td:first-child {
  text-align: start;
}

.tb-text-table thead th {
  color: var(--tb-muted);
  font-family: var(--app-mono);
  font-size: 0.63rem;
  text-transform: uppercase;
}

.tb-text-table tfoot td,
.tb-text-table tfoot th {
  border-block-start: 2px solid var(--tb-card-border);
  background: var(--tb-shelf);
  font-weight: 600;
}

.tb-text-table td.is-heated {
  background: color-mix(
    in srgb,
    var(--tb-accent) calc(var(--heat-ratio, 0) * 32%),
    transparent
  );
  font-weight: 600;
}

.tb-pivot-summary {
  background: var(--tb-shelf);
  font-weight: 600;
}

.tb-tooltip-strip {
  margin: 0;
  padding: 0.3rem 0.5rem;
  border-radius: 3px;
  background: var(--tb-shelf);
  color: var(--tb-muted);
  font-size: 0.71rem;
}

.tb-tooltip-strip strong {
  color: var(--tb-ink);
}
</style>
