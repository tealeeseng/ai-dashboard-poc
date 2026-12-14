<script setup lang="ts">
import { computed } from "vue";
import type { AnalysisRow } from "@/lib/dashboard";
import { formatAverage } from "@/lib/format";
import { fitDomain, formatTick, ticksFor } from "@/lib/scale";

const props = defineProps<{ rows: readonly AnalysisRow[] }>();

const WIDTH = 900;
const HEIGHT = 280;
const PAD = { top: 20, right: 24, bottom: 44, left: 48 };
const xPositions = [PAD.left + 48, WIDTH / 2, WIDTH - PAD.right - 48];

const plotted = computed(() =>
  props.rows
    .filter(
      (row) =>
        row.students > 0 &&
        row.avgG1 !== null &&
        row.avgG2 !== null &&
        row.avgG3 !== null,
    )
    .slice(0, 8),
);

const yDomain = computed(() =>
  fitDomain(
    plotted.value.flatMap((row) => [row.avgG1 ?? 0, row.avgG2 ?? 0, row.avgG3 ?? 0]),
    0,
    20,
    1,
    4,
  ),
);
const yTicks = computed(() => {
  const { lo, hi } = yDomain.value;
  return ticksFor(lo, hi, Math.min(6, Math.max(2, Math.round(hi - lo) + 1)));
});

function yFor(avg: number): number {
  const { lo, hi } = yDomain.value;
  return (
    HEIGHT -
    PAD.bottom -
    ((avg - lo) / (hi - lo)) * (HEIGHT - PAD.top - PAD.bottom)
  );
}

function colorFor(index: number): string {
  return `var(--app-series-${(index % 4) + 1})`;
}

const series = computed(() =>
  plotted.value.map((row, index) => {
    const grades = [row.avgG1 ?? 0, row.avgG2 ?? 0, row.avgG3 ?? 0];
    return {
      row,
      color: colorFor(index),
      points: grades
        .map((grade, gradeIndex) => `${xPositions[gradeIndex]},${yFor(grade)}`)
        .join(" "),
      dots: grades.map((grade, gradeIndex) => ({
        x: xPositions[gradeIndex],
        y: yFor(grade),
      })),
    };
  }),
);
</script>

<template>
  <div class="slope-chart">
    <svg
      v-if="series.length"
      class="chart-svg"
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      aria-hidden="true"
      focusable="false"
    >
      <g class="chart-grid">
        <line
          v-for="tick in yTicks"
          :key="tick"
          :x1="PAD.left"
          :x2="WIDTH - PAD.right"
          :y1="yFor(tick)"
          :y2="yFor(tick)"
        />
      </g>

      <g class="chart-axis">
        <text
          v-for="tick in yTicks"
          :key="`label-${tick}`"
          :x="PAD.left - 8"
          :y="yFor(tick) + 3"
          text-anchor="end"
        >
          {{ formatTick(tick) }}
        </text>
        <text
          v-for="(position, index) in xPositions"
          :key="`grade-${index}`"
          :x="position"
          :y="HEIGHT - PAD.bottom + 18"
          text-anchor="middle"
        >
          {{ ["G1", "G2", "G3"][index] }}
        </text>
      </g>

      <g v-for="line in series" :key="line.row.key">
        <polyline
          class="series-line"
          :points="line.points"
          :stroke="line.color"
        />
        <circle
          v-for="(dot, index) in line.dots"
          :key="`${line.row.key}-${index}`"
          :cx="dot.x"
          :cy="dot.y"
          r="3.5"
          :fill="line.color"
        >
          <title>
            {{ line.row.label }} — {{ ["G1", "G2", "G3"][index] }}:
            {{ formatAverage([line.row.avgG1, line.row.avgG2, line.row.avgG3][index]) }}
          </title>
        </circle>
      </g>
    </svg>
    <p v-else class="chart-empty">No groups match the current filters.</p>

    <ul v-if="series.length" class="chart-legend">
      <li v-for="line in series" :key="line.row.key">
        <span class="swatch" :style="{ background: line.color }" aria-hidden="true" />
        {{ line.row.label }}
      </li>
    </ul>
  </div>
</template>
