<script setup lang="ts">
import { computed } from "vue";
import { formatNumber } from "@/lib/format";
import type { StatusBarProps } from "@/lib/worksheet";

const props = defineProps<StatusBarProps>();

function countLabel(
  value: number | null,
  singular: string,
  plural: string,
): string {
  if (value === null) return `— ${plural}`;
  const formatted = formatNumber(value);
  return `${formatted} ${formatted === "1" ? singular : plural}`;
}

const summary = computed(() => {
  const parts = [
    countLabel(props.marks, "mark", "marks"),
    `${countLabel(props.rows, "row", "rows")} by ${countLabel(props.columns, "column", "columns")}`,
  ];
  if (props.aggregateSummary) {
    parts.push(props.aggregateSummary);
  }
  parts.push(props.dataSource);
  if (props.pending) {
    parts.push("Updating…");
  }
  return parts.join(" · ");
});
</script>

<template>
  <p class="tb-status" role="status" aria-live="polite">{{ summary }}</p>
</template>

<style scoped>
.tb-status {
  margin: 0;
  padding: 0.35rem 0.75rem;
  overflow: hidden;
  background: var(--tb-shelf);
  color: var(--tb-muted);
  font-family: var(--app-sans);
  font-size: 0.7rem;
  line-height: 1.4;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
