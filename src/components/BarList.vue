<script setup lang="ts">
import { computed } from "vue";
import type { BarRow } from "@/lib/charts";

const props = withDefaults(
  defineProps<{ rows: readonly BarRow[]; max: number; labelWidth?: string }>(),
  { labelWidth: "6.5rem" },
);

const safeMax = computed(() => (props.max > 0 ? props.max : 1));

function barWidth(row: BarRow): string {
  if (row.value <= 0) return "0%";
  const percent = Math.min(100, Math.max(2, (row.value / safeMax.value) * 100));
  return `${percent}%`;
}
</script>

<template>
  <ul class="bar-list" role="list" :style="{ '--bar-label-width': labelWidth }">
    <li v-for="row in rows" :key="row.key" class="bar-row">
      <span class="bar-label">{{ row.label }}</span>
      <span class="bar-track" aria-hidden="true">
        <span
          class="bar-fill"
          :class="`tone-${row.tone ?? 'accent'}`"
          :style="{ inlineSize: barWidth(row) }"
        />
      </span>
      <span class="bar-value">{{ row.display }}</span>
    </li>
  </ul>
</template>
