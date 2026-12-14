<script setup lang="ts">
import { computed } from "vue";
import type { Kpis } from "@/lib/dashboard";
import { formatAverage, formatNumber, formatPercent } from "@/lib/format";

const props = defineProps<{ kpis: Kpis }>();

const items = computed(() => [
  {
    label: "Students",
    value: formatNumber(props.kpis.students),
    note: "in the current slice",
  },
  {
    label: "Average final grade",
    value: `${formatAverage(props.kpis.avgG3)} / 20`,
    note: "G3 across selected students",
  },
  {
    label: "Pass rate",
    value: formatPercent(props.kpis.passRate),
    note: "final grade 10 or higher",
  },
  {
    label: "Average absences",
    value: formatAverage(props.kpis.avgAbsences),
    note: "school days per student",
  },
]);
</script>

<template>
  <dl class="kpi-grid">
    <div v-for="item in items" :key="item.label" class="kpi">
      <dt>{{ item.label }}</dt>
      <dd>
        {{ item.value }}
        <span class="kpi-note">{{ item.note }}</span>
      </dd>
    </div>
  </dl>
</template>
