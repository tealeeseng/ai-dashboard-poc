<script setup lang="ts">
import { computed } from "vue";
import {
  HEATMAP_SUPPORT_LABELS,
  HEATMAP_SUPPORTS,
  STUDY_TIME_LABELS,
  type HeatmapCell,
  type HeatmapSupport,
} from "@/lib/dashboard";
import { formatAverage } from "@/lib/format";

const props = defineProps<{ cells: readonly HeatmapCell[] }>();

const studyTimes = [1, 2, 3, 4];

const cellsByKey = computed(
  () => new Map(props.cells.map((cell) => [`${cell.studytime}:${cell.support}`, cell])),
);

function cellFor(studytime: number, support: HeatmapSupport): HeatmapCell | undefined {
  return cellsByKey.value.get(`${studytime}:${support}`);
}

function heatFor(cell: HeatmapCell | undefined): number {
  if (!cell || cell.avgG3 === null) return 0;
  return Math.round((cell.avgG3 / 20) * 100);
}
</script>

<template>
  <div class="heatmap">
    <div class="heatmap-corner" aria-hidden="true" />
    <div
      v-for="support in HEATMAP_SUPPORTS"
      :key="support"
      class="heat-col-label"
    >
      {{ HEATMAP_SUPPORT_LABELS[support] }}
    </div>

    <template v-for="studytime in studyTimes" :key="studytime">
      <div class="heat-row-label">
        {{ STUDY_TIME_LABELS[studytime] }}
      </div>
      <div
        v-for="support in HEATMAP_SUPPORTS"
        :key="`${studytime}-${support}`"
        class="heat-cell"
        :class="{
          'is-empty': (cellFor(studytime, support)?.students ?? 0) === 0,
        }"
        :style="{ '--heat': heatFor(cellFor(studytime, support)) }"
      >
        <span class="heat-value">
          {{ formatAverage(cellFor(studytime, support)?.avgG3 ?? null) }}
        </span>
        <span class="heat-n">
          {{ cellFor(studytime, support)?.students ?? 0 }} students
        </span>
        <span class="heat-bar" aria-hidden="true" />
      </div>
    </template>
  </div>
</template>
