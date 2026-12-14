<script setup lang="ts">
import { computed } from "vue";
import type { AnalysisRow } from "@/lib/dashboard";
import { formatAverage, formatNumber, formatPercent } from "@/lib/format";
import { fitDomain, formatTick, ticksFor } from "@/lib/scale";

const props = defineProps<{ rows: readonly AnalysisRow[] }>();

const WIDTH = 560;
const HEIGHT = 300;
const PAD = { top: 26, right: 18, bottom: 42, left: 44 };

const plotted = computed(() =>
  props.rows.filter(
    (row) => row.students > 0 && row.avgG3 !== null && row.passRate !== null,
  ),
);

const maxStudents = computed(() =>
  Math.max(1, ...plotted.value.map((row) => row.students)),
);

const xDomain = computed(() =>
  fitDomain(
    plotted.value.map((row) => row.passRate ?? 0),
    0,
    100,
    10,
    20,
  ),
);
const yDomain = computed(() =>
  fitDomain(
    plotted.value.map((row) => row.avgG3 ?? 0),
    0,
    20,
    1,
    4,
  ),
);
const xTicks = computed(() => ticksFor(xDomain.value.lo, xDomain.value.hi));
const yTicks = computed(() => {
  const { lo, hi } = yDomain.value;
  return ticksFor(lo, hi, Math.min(6, Math.max(2, Math.round(hi - lo) + 1)));
});

function xFor(passRate: number): number {
  const { lo, hi } = xDomain.value;
  return PAD.left + ((passRate - lo) / (hi - lo)) * (WIDTH - PAD.left - PAD.right);
}

function yFor(avgG3: number): number {
  const { lo, hi } = yDomain.value;
  return (
    HEIGHT -
    PAD.bottom -
    ((avgG3 - lo) / (hi - lo)) * (HEIGHT - PAD.top - PAD.bottom)
  );
}

function radiusFor(students: number): number {
  return 5 + Math.sqrt(students / maxStudents.value) * 16;
}

function colorFor(index: number): string {
  return `var(--app-series-${(index % 4) + 1})`;
}

const points = computed(() =>
  plotted.value.map((row, index) => {
    return {
      row,
      cx: xFor(row.passRate ?? 0),
      cy: yFor(row.avgG3 ?? 0),
      radius: radiusFor(row.students),
      color: colorFor(index),
    };
  }),
);
</script>

<template>
  <div class="bubble-chart">
    <svg
      v-if="points.length"
      class="chart-svg"
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      aria-hidden="true"
      focusable="false"
    >
      <g class="chart-grid">
        <line
          v-for="tick in yTicks"
          :key="`y-${tick}`"
          :x1="PAD.left"
          :x2="WIDTH - PAD.right"
          :y1="yFor(tick)"
          :y2="yFor(tick)"
        />
        <line
          v-for="tick in xTicks"
          :key="`x-${tick}`"
          :x1="xFor(tick)"
          :x2="xFor(tick)"
          :y1="PAD.top"
          :y2="HEIGHT - PAD.bottom"
        />
      </g>

      <g class="chart-axis">
        <text
          v-for="tick in yTicks"
          :key="`yl-${tick}`"
          :x="PAD.left - 8"
          :y="yFor(tick) + 3"
          text-anchor="end"
        >
          {{ formatTick(tick) }}
        </text>
        <text
          v-for="tick in xTicks"
          :key="`xl-${tick}`"
          :x="xFor(tick)"
          :y="HEIGHT - PAD.bottom + 16"
          text-anchor="middle"
        >
          {{ formatTick(tick) }}%
        </text>
        <text :x="WIDTH / 2" :y="HEIGHT - 8" text-anchor="middle">
          Pass rate
        </text>
        <text :x="PAD.left" :y="14">Avg G3</text>
      </g>

      <g v-for="point in points" :key="point.row.key">
        <circle
          :cx="point.cx"
          :cy="point.cy"
          :r="point.radius"
          :fill="point.color"
          fill-opacity="0.82"
          stroke="var(--app-surface)"
          stroke-width="2"
        >
          <title>
            {{ point.row.label }} — {{ formatPercent(point.row.passRate) }} pass,
            {{ formatAverage(point.row.avgG3) }} avg,
            {{ formatNumber(point.row.students) }} students
          </title>
        </circle>
      </g>
    </svg>
    <p v-else class="chart-empty">No groups match the current filters.</p>

    <ul v-if="points.length" class="chart-legend">
      <li v-for="point in points" :key="point.row.key">
        <span class="swatch" :style="{ background: point.color }" aria-hidden="true" />
        {{ point.row.label }}
      </li>
    </ul>
  </div>
</template>
