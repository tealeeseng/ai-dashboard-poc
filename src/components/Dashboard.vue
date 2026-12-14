<script setup lang="ts">
import { computed } from "vue";
import {
  HEATMAP_SUPPORT_LABELS,
  SEX_LABELS,
  STUDY_TIME_LABELS,
} from "@/lib/dashboard";
import { formatAverage, formatNumber, formatPercent } from "@/lib/format";
import type { BarRow } from "@/lib/charts";
import { useDashboardData } from "@/composables/useDashboardData";
import AnalysisExplorer from "./AnalysisExplorer.vue";
import BarList from "./BarList.vue";
import ChartCard from "./ChartCard.vue";
import FilterBar from "./FilterBar.vue";
import HeatmapGrid from "./HeatmapGrid.vue";
import KpiGrid from "./KpiGrid.vue";

const { filters, data, pending, error, apply, setAnalysis, reset, retry } =
  useDashboardData();

const totalStudents = computed(() => data.value?.kpis.students ?? 0);

const gradeRows = computed<BarRow[]>(() =>
  (data.value?.gradeDistribution ?? []).map((bucket, index) => ({
    key: bucket.label,
    label: bucket.label,
    value: bucket.count,
    display: formatNumber(bucket.count),
    tone: index < 2 ? "warn" : "accent",
  })),
);
const gradeMax = computed(() =>
  gradeRows.value.reduce((max, row) => Math.max(max, row.value), 0),
);

const gradeColumns = [
  { key: "range", label: "Final grade" },
  { key: "students", label: "Students" },
  { key: "share", label: "Share" },
];
const gradeTableRows = computed(() => {
  const students = totalStudents.value;
  return (data.value?.gradeDistribution ?? []).map((bucket) => ({
    range: bucket.label,
    students: formatNumber(bucket.count),
    share: formatPercent(students > 0 ? (bucket.count / students) * 100 : null),
  }));
});
const gradeAriaLabel = computed(
  () =>
    `Bar chart: final grade distribution. ${gradeTableRows.value
      .map((row) => `${row.range}: ${row.students} students (${row.share})`)
      .join("; ")}.`,
);

const studyRows = computed<BarRow[]>(() =>
  (data.value?.byStudyTime ?? []).map((row) => ({
    key: `study-${row.studytime}`,
    label: STUDY_TIME_LABELS[row.studytime] ?? `${row.studytime}`,
    value: row.avgG3 ?? 0,
    display: formatAverage(row.avgG3),
    tone: "accent",
  })),
);

const studyColumns = [
  { key: "time", label: "Weekly study time" },
  { key: "students", label: "Students" },
  { key: "average", label: "Average G3" },
];
const studyTableRows = computed(() =>
  (data.value?.byStudyTime ?? []).map((row) => ({
    time: STUDY_TIME_LABELS[row.studytime] ?? `${row.studytime}`,
    students: formatNumber(row.students),
    average: formatAverage(row.avgG3),
  })),
);
const studyAriaLabel = computed(
  () =>
    `Bar chart: average final grade out of 20 by weekly study time. ${studyTableRows.value
      .map((row) => `${row.time}: ${row.average}`)
      .join("; ")}.`,
);

const schoolSexRows = computed<BarRow[]>(() =>
  (data.value?.bySchoolSex ?? []).map((row) => ({
    key: `${row.school}-${row.sex}`,
    label: `${row.school} · ${SEX_LABELS[row.sex] ?? row.sex}`,
    value: row.avgG3 ?? 0,
    display: formatAverage(row.avgG3),
    tone: row.sex === "F" ? "series-1" : "series-2",
  })),
);

const schoolSexColumns = [
  { key: "group", label: "Group" },
  { key: "students", label: "Students" },
  { key: "average", label: "Average G3" },
  { key: "pass", label: "Pass rate" },
];
const schoolSexTableRows = computed(() =>
  (data.value?.bySchoolSex ?? []).map((row) => ({
    group: `${row.school} · ${SEX_LABELS[row.sex] ?? row.sex}`,
    students: formatNumber(row.students),
    average: formatAverage(row.avgG3),
    pass: formatPercent(row.passRate),
  })),
);
const schoolSexAriaLabel = computed(
  () =>
    `Bar chart: average final grade out of 20 by school and sex. ${schoolSexTableRows.value
      .map((row) => `${row.group}: ${row.average}`)
      .join("; ")}.`,
);

const heatmapColumns = [
  { key: "time", label: "Weekly study time" },
  { key: "support", label: "Support" },
  { key: "students", label: "Students" },
  { key: "average", label: "Average G3" },
  { key: "pass", label: "Pass rate" },
];
const heatmapTableRows = computed(() =>
  (data.value?.heatmap ?? []).map((cell) => ({
    time: STUDY_TIME_LABELS[cell.studytime] ?? `${cell.studytime}`,
    support: HEATMAP_SUPPORT_LABELS[cell.support],
    students: formatNumber(cell.students),
    average: formatAverage(cell.avgG3),
    pass: formatPercent(cell.passRate),
  })),
);
const heatmapSummary = computed(
  () =>
    `Heatmap: average final grade by weekly study time and support type. ${(data.value?.heatmap ?? [])
      .filter((cell) => cell.students > 0)
      .map(
        (cell) =>
          `${HEATMAP_SUPPORT_LABELS[cell.support]}, ${STUDY_TIME_LABELS[cell.studytime]}: ${formatAverage(cell.avgG3)}`,
      )
      .join("; ")}.`,
);
</script>

<template>
  <div class="dashboard" :aria-busy="pending">
    <FilterBar
      :filters="filters"
      :student-count="data?.kpis.students ?? null"
      :pending="pending"
      @change="apply"
      @reset="reset"
    />

    <div v-if="error" class="error-banner" role="alert">
      <p>{{ error }}</p>
      <button type="button" class="ghost-button" @click="retry">Retry</button>
    </div>

    <template v-if="data">
      <section aria-labelledby="snapshot-title">
        <div class="section-heading">
          <div>
            <p class="section-kicker">01 / Snapshot</p>
            <h2 id="snapshot-title" class="section-title">
              The cohort at a glance
            </h2>
          </div>
          <span v-if="pending" class="refresh-note" aria-hidden="true">
            Updating…
          </span>
        </div>
        <KpiGrid :kpis="data.kpis" />
      </section>

      <AnalysisExplorer
        :analysis="data.analysis"
        :pending="pending"
        @update="setAnalysis"
      />

      <section class="charts-section" aria-labelledby="anatomy-title">
        <div class="section-heading">
          <div>
            <p class="section-kicker">03 / Anatomy</p>
            <h2 id="anatomy-title" class="section-title">
              Where the differences sit
            </h2>
          </div>
        </div>

        <div class="charts-grid">
          <ChartCard
            kicker="Grade bands"
            title="Final grade distribution"
            description="Students per final grade band (G3, 0–20). Bands below 10 are fails."
            :summary="gradeAriaLabel"
            :columns="gradeColumns"
            :rows="gradeTableRows"
          >
            <BarList :rows="gradeRows" :max="gradeMax" />
          </ChartCard>

          <ChartCard
            kicker="Study rhythm"
            title="Study time and final grade"
            description="Average final grade by self-reported weekly study time."
            :summary="studyAriaLabel"
            :columns="studyColumns"
            :rows="studyTableRows"
          >
            <BarList :rows="studyRows" :max="20" />
          </ChartCard>

          <ChartCard
            kicker="School × sex"
            title="Average grade by school and sex"
            description="Mean final grade for each school and sex group in the current filters."
            :summary="schoolSexAriaLabel"
            :columns="schoolSexColumns"
            :rows="schoolSexTableRows"
          >
            <BarList :rows="schoolSexRows" :max="20" />
          </ChartCard>

          <ChartCard
            kicker="Support × study"
            title="Average grade by study time and support"
            description="Each bar tracks the average final grade (0–20). Fuller bars score higher; the tint follows the same scale."
            :summary="heatmapSummary"
            :columns="heatmapColumns"
            :rows="heatmapTableRows"
          >
            <HeatmapGrid :cells="data.heatmap" />
          </ChartCard>
        </div>
      </section>
    </template>

    <div v-else class="skeleton" aria-hidden="true">
      <div class="skeleton-kpis">
        <div v-for="index in 4" :key="index" class="skeleton-block" />
      </div>
      <div class="skeleton-charts">
        <div class="skeleton-block skeleton-chart-wide" />
        <div class="skeleton-block skeleton-chart" />
        <div class="skeleton-block skeleton-chart" />
      </div>
    </div>
  </div>
</template>
