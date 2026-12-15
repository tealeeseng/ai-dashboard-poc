<script setup lang="ts">
import { computed } from "vue";
import { useTableFields } from "@/composables/useTableSchema";
import {
  FILTER_LABELS,
  FILTER_OPTIONS,
  type FilterKey,
} from "@/lib/dashboard";
import { formatFilterChip } from "@/lib/chartEngine";
import { formatAverage, formatNumber, formatPercent } from "@/lib/format";
import {
  MARK_TYPE_LABELS,
  WORKSHEET_MEASURE_LABELS,
  resolveAutoChartType,
  type WorksheetCanvasEmits,
  type WorksheetCanvasProps,
} from "@/lib/worksheet";
import KpiGrid from "../KpiGrid.vue";
import DynamicChart from "./DynamicChart.vue";

const props = defineProps<WorksheetCanvasProps>();
const emit = defineEmits<WorksheetCanvasEmits>();
const fields = useTableFields();
const fieldLabel = (name: string) => fields.labels[name] ?? name;

const dimensionLabel = computed(
  () => fieldLabel(props.worksheet.dimension),
);
const measureLabel = computed(
  () => WORKSHEET_MEASURE_LABELS[props.worksheet.measure],
);

const resolvedType = computed(() =>
  resolveAutoChartType(
    props.worksheet,
    props.data?.groups.length ?? 0,
    props.data?.breakdownSeries.length ?? 0,
  ),
);

const sheetTitle = computed(() => {
  if (props.worksheet.customTitle) return props.worksheet.customTitle;
  if (resolvedType.value === "histogram") {
    return `Distribution of ${fieldLabel(props.worksheet.metricField)}`;
  }
  if (resolvedType.value === "boxplot") {
    return `${fieldLabel(props.worksheet.metricField)} by ${dimensionLabel.value}`;
  }
  if (resolvedType.value === "scatter") {
    return props.worksheet.granularity === "student"
      ? `${fieldLabel(props.worksheet.yField)} vs. ${fieldLabel(props.worksheet.xField)}`
      : `${measureLabel.value} vs. ${WORKSHEET_MEASURE_LABELS[props.worksheet.xMeasure]}`;
  }
  const split = props.worksheet.breakdown
    ? ` × ${fieldLabel(props.worksheet.breakdown)}`
    : "";
  return `${measureLabel.value} by ${dimensionLabel.value}${split}`;
});

const activeFilterSummary = computed(() => {
  const parts: string[] = [];
  for (const key of Object.keys(FILTER_LABELS) as FilterKey[]) {
    const val = props.worksheet.filters[key];
    if (val === "all") continue;
    const optList: readonly { value: string; label: string }[] =
      FILTER_OPTIONS[key];
    const optLabel = optList.find((o) => o.value === val)?.label ?? val;
    parts.push(`${FILTER_LABELS[key]} = ${optLabel}`);
  }
  for (const ff of props.worksheet.fieldFilters) {
    parts.push(formatFilterChip(ff));
  }
  return parts.join(" · ");
});

const chartBadge = computed(() => {
  if (props.worksheet.markType === "automatic") {
    return `Auto → ${MARK_TYPE_LABELS[resolvedType.value]}`;
  }
  return MARK_TYPE_LABELS[resolvedType.value];
});
</script>

<template>
  <section
    class="tb-canvas"
    :class="`fit-${worksheet.fit}`"
    aria-label="Worksheet view canvas"
    :aria-busy="pending"
  >
    <header class="tb-canvas-head">
      <div class="tb-canvas-title-wrap">
        <h1 class="tb-sheet-title">{{ sheetTitle }}</h1>
        <p class="tb-sheet-sub">
          <span>{{ chartBadge }}</span>
          <span v-if="activeFilterSummary"> · {{ activeFilterSummary }}</span>
          <span v-if="worksheet.topN"> · Top {{ worksheet.topN }}</span>
          <span v-if="worksheet.sort !== 'none'">
            · Sorted {{ worksheet.sort }}
          </span>
        </p>
      </div>

      <span v-if="pending" class="tb-updating-pill">Updating…</span>
    </header>

    <div v-if="error" class="error-banner" role="alert">
      <p>{{ error }}</p>
      <button type="button" class="ghost-button" @click="emit('retry')">
        Retry
      </button>
    </div>

    <template v-if="worksheet.populated && data">
      <div v-if="worksheet.showTotals" class="ask-tiles">
        <KpiGrid :kpis="data.kpis" />
      </div>

      <DynamicChart :worksheet="worksheet" :data="data" />

      <details v-if="resolvedType !== 'text'" class="chart-table tb-data-drawer">
        <summary>View underlying groups ({{ data.groups.length }} rows)</summary>
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{{ dimensionLabel }}</th>
                <th scope="col">Students</th>
                <th scope="col">Avg G1</th>
                <th scope="col">Avg G2</th>
                <th scope="col">Avg G3</th>
                <th scope="col">Med G3</th>
                <th scope="col">Pass rate</th>
                <th scope="col">Avg absences</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in data.groups" :key="row.key">
                <td>{{ row.label }}</td>
                <td>{{ formatNumber(row.students) }}</td>
                <td>{{ formatAverage(row.avgG1) }}</td>
                <td>{{ formatAverage(row.avgG2) }}</td>
                <td>{{ formatAverage(row.avgG3) }}</td>
                <td>{{ formatAverage(row.medianG3) }}</td>
                <td>{{ formatPercent(row.passRate) }}</td>
                <td>{{ formatAverage(row.avgAbsences) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </template>

    <div v-else-if="pending" class="skeleton" aria-hidden="true">
      <div class="skeleton-kpis">
        <div v-for="index in 4" :key="index" class="skeleton-block" />
      </div>
      <div class="skeleton-charts">
        <div class="skeleton-block skeleton-chart-wide" />
      </div>
    </div>

    <div v-else class="ask-empty">
      <p class="ask-empty-title">Blank Worksheet</p>
      <p class="ask-empty-copy">
        Ask the <strong>Conversation</strong> tab on the right to generate any
        chart (bar, stacked, scatter, box plot, histogram, heatmap, treemap,
        pie, lollipop, or pivot), or pick fields from the <strong>Data</strong>
        pane.
      </p>
      <div class="tb-empty-actions">
        <button
          type="button"
          class="tb-load-btn"
          @click="emit('load-default')"
        >
          Load default worksheet
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.tb-canvas {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  min-inline-size: 0;
  padding: 0.75rem;
  background: var(--tb-canvas);
}

.tb-canvas.fit-fit-width :deep(.tb-chart-svg),
.tb-canvas.fit-entire-view :deep(.tb-chart-svg) {
  inline-size: 100%;
  max-block-size: none;
}

.tb-canvas.fit-fit-height :deep(.tb-chart-svg) {
  block-size: 24rem;
  inline-size: auto;
  max-inline-size: 100%;
}

.tb-canvas-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  padding-block-end: 0.45rem;
  border-block-end: 1px solid var(--tb-card-border);
}

.tb-canvas-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.tb-sheet-title {
  margin: 0;
  color: var(--tb-ink);
  font-size: 1.05rem;
  font-weight: 600;
  line-height: 1.2;
}

.tb-sheet-sub {
  margin: 0;
  color: var(--tb-muted);
  font-size: 0.72rem;
}

.tb-updating-pill {
  padding: 0.15rem 0.5rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 999px;
  background: var(--tb-card);
  color: var(--tb-accent-strong);
  font-family: var(--app-mono);
  font-size: 0.68rem;
}

.tb-data-drawer {
  padding: 0.25rem 0.75rem 0.6rem;
  border: 1px solid var(--tb-card-border);
  background: var(--tb-card);
}

.tb-empty-actions {
  margin-block-start: 0.5rem;
}

.tb-load-btn {
  padding: 0.45rem 0.85rem;
  border: 1px solid var(--tb-accent-strong);
  border-radius: 3px;
  background: var(--tb-accent);
  color: var(--tb-on-accent);
  font-family: var(--app-sans);
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
}

@media (hover: hover) {
  .tb-load-btn:hover {
    background: var(--tb-accent-strong);
  }
}
</style>
