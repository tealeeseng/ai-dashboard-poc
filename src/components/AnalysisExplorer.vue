<script setup lang="ts">
import { computed } from "vue";
import {
  DIMENSION_LABELS,
  MEASURE_LABELS,
  dimensionSchema,
  measureSchema,
  type AnalysisQuery,
  type AnalysisResult,
  type Dimension,
  type Measure,
} from "@/lib/dashboard";
import {
  formatAverage,
  formatMeasureValue,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import type { BarRow, BarTone } from "@/lib/charts";
import type { ExplorerView } from "@/lib/worksheet";
import BarList from "./BarList.vue";
import BubbleChart from "./BubbleChart.vue";
import SlopeChart from "./SlopeChart.vue";
import ViewPanel from "./ViewPanel.vue";

const props = withDefaults(
  defineProps<{
    analysis: AnalysisResult;
    pending: boolean;
    kicker?: string;
    title?: string;
    description?: string;
    views?: readonly ExplorerView[];
    showControls?: boolean;
  }>(),
  {
    kicker: "02 / Cross-tab",
    title: "Build your own cut",
    description:
      "Group the cohort by any variable and choose the metric. All three views and the table follow.",
    views: () => ["bars", "bubble", "slope"] as ExplorerView[],
    showControls: true,
  },
);

const emit = defineEmits<{ update: [patch: Partial<AnalysisQuery>] }>();

const visibleViews = computed(() => new Set<ExplorerView>(props.views));
const isSingleView = computed(() => props.views.length === 1);

const dimensions = dimensionSchema.options;
const measures = measureSchema.options;

const rows = computed(() => props.analysis.rows);
const dimensionLabel = computed(
  () => DIMENSION_LABELS[props.analysis.dimension],
);
const measureLabel = computed(() => MEASURE_LABELS[props.analysis.measure]);

function onSelect(key: "dimension" | "measure", event: Event): void {
  const value = (event.target as HTMLSelectElement).value;
  if (key === "dimension") {
    emit("update", { dimension: value as Dimension });
    return;
  }
  emit("update", { measure: value as Measure });
}

function toneForValue(value: number | null, measure: Measure): BarTone {
  if (value === null) return "accent";
  if (measure === "passRate" && value < 50) return "warn";
  if (
    (measure === "avgG3" || measure === "avgG1" || measure === "avgG2") &&
    value < 10
  ) {
    return "warn";
  }
  return "accent";
}

const barRows = computed<BarRow[]>(() =>
  rows.value.map((row) => ({
    key: row.key,
    label: row.label,
    value: row.value ?? 0,
    display: formatMeasureValue(props.analysis.measure, row.value),
    tone: toneForValue(row.value, props.analysis.measure),
  })),
);

const barMax = computed(() => {
  switch (props.analysis.measure) {
    case "passRate":
      return 100;
    case "avgG3":
    case "avgG1":
    case "avgG2":
      return 20;
    case "students":
      return Math.max(1, ...rows.value.map((row) => row.students));
    case "avgAbsences":
      return Math.max(1, ...rows.value.map((row) => row.avgAbsences ?? 0));
  }
});

const barSummary = computed(
  () =>
    `Bar chart: ${measureLabel.value} by ${dimensionLabel.value}. ${rows.value
      .map(
        (row) =>
          `${row.label}: ${formatMeasureValue(props.analysis.measure, row.value)}`,
      )
      .join("; ")}.`,
);

const bubbleSummary = computed(
  () =>
    `Bubble chart: pass rate on the horizontal axis, average final grade on the vertical axis, bubble size for student count. ${rows.value
      .map(
        (row) =>
          `${row.label}: ${formatPercent(row.passRate)} pass, ${formatAverage(row.avgG3)} average, ${formatNumber(row.students)} students`,
      )
      .join("; ")}.`,
);

const slopeSummary = computed(
  () =>
    `Slope chart: average grades G1, G2 and G3 by ${dimensionLabel.value}. ${rows.value
      .map(
        (row) =>
          `${row.label}: ${formatAverage(row.avgG1)}, ${formatAverage(row.avgG2)}, ${formatAverage(row.avgG3)}`,
      )
      .join("; ")}.`,
);

const tableColumns = [
  "group",
  "students",
  "avgG1",
  "avgG2",
  "avgG3",
  "pass",
  "absences",
] as const;

const tableRows = computed(() =>
  rows.value.map((row) => ({
    group: row.label,
    students: formatNumber(row.students),
    avgG1: formatAverage(row.avgG1),
    avgG2: formatAverage(row.avgG2),
    avgG3: formatAverage(row.avgG3),
    pass: formatPercent(row.passRate),
    absences: formatAverage(row.avgAbsences),
  })),
);
</script>

<template>
  <section class="explore" aria-labelledby="explore-title" :aria-busy="pending">
    <div class="section-heading explore-heading">
      <div>
        <p class="section-kicker">{{ kicker }}</p>
        <h2 id="explore-title" class="section-title">{{ title }}</h2>
        <p class="section-copy">{{ description }}</p>
      </div>

      <div v-if="showControls" class="explore-controls">
        <div class="filter-field">
          <label for="analysis-dimension">Group by</label>
          <select
            id="analysis-dimension"
            :value="analysis.dimension"
            @change="onSelect('dimension', $event)"
          >
            <option
              v-for="dimension in dimensions"
              :key="dimension"
              :value="dimension"
            >
              {{ DIMENSION_LABELS[dimension] }}
            </option>
          </select>
        </div>
        <div class="filter-field">
          <label for="analysis-measure">Measure</label>
          <select
            id="analysis-measure"
            :value="analysis.measure"
            @change="onSelect('measure', $event)"
          >
            <option
              v-for="measure in measures"
              :key="measure"
              :value="measure"
            >
              {{ MEASURE_LABELS[measure] }}
            </option>
          </select>
        </div>
      </div>
    </div>

    <div class="explore-grid" :class="{ 'is-single': isSingleView }">
      <ViewPanel
        v-if="visibleViews.has('bars')"
        class="explore-bars"
        kicker="A / Rank"
        :title="`${measureLabel} by ${dimensionLabel.toLowerCase()}`"
        description="Bars rank the selected groups on the selected measure. Red flags a fail-level result."
        :summary="barSummary"
      >
        <BarList :rows="barRows" :max="barMax" label-width="9rem" />
      </ViewPanel>

      <ViewPanel
        v-if="visibleViews.has('bubble')"
        class="explore-bubble"
        kicker="B / Position"
        title="Pass rate vs. final grade"
        description="Each bubble is a group; size is the student count. Axes fit the current groups; the table holds exact values."
        :summary="bubbleSummary"
      >
        <BubbleChart :rows="rows" />
      </ViewPanel>

      <ViewPanel
        v-if="visibleViews.has('slope')"
        class="explore-slope"
        kicker="C / Trajectory"
        title="G1 → G2 → G3"
        description="Average grades across the three periods. The axis zooms to the current groups so small shifts stay visible; the table holds exact values."
        :summary="slopeSummary"
      >
        <SlopeChart :rows="rows" />
      </ViewPanel>
    </div>

    <details class="chart-table explore-table">
      <summary>View analysis data</summary>
      <div class="table-scroll">
        <table>
          <caption class="visually-hidden">
            Cross-tab data for {{ dimensionLabel }}
          </caption>
          <thead>
            <tr>
              <th scope="col">{{ dimensionLabel }}</th>
              <th scope="col">Students</th>
              <th scope="col">Avg G1</th>
              <th scope="col">Avg G2</th>
              <th scope="col">Avg G3</th>
              <th scope="col">Pass rate</th>
              <th scope="col">Avg absences</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in tableRows" :key="row.group">
              <td v-for="column in tableColumns" :key="column">
                {{ row[column] }}
              </td>
            </tr>
            <tr v-if="tableRows.length === 0">
              <td :colspan="tableColumns.length">No groups match.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>
  </section>
</template>
