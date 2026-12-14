<script setup lang="ts">
type TableColumn = { key: string; label: string };
type TableRow = Record<string, string | number>;

defineProps<{
  kicker?: string;
  title: string;
  description: string;
  summary: string;
  columns: readonly TableColumn[];
  rows: readonly TableRow[];
}>();
</script>

<template>
  <figure class="chart-card">
    <figcaption class="chart-heading">
      <p v-if="kicker" class="panel-kicker">{{ kicker }}</p>
      <h3>{{ title }}</h3>
      <p>{{ description }}</p>
    </figcaption>

    <div class="chart-plot" role="img" :aria-label="summary">
      <slot />
    </div>

    <details class="chart-table">
      <summary>View data table</summary>
      <div class="table-scroll">
        <table>
          <caption class="visually-hidden">
            Data for {{ title }}
          </caption>
          <thead>
            <tr>
              <th v-for="column in columns" :key="column.key" scope="col">
                {{ column.label }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in rows" :key="index">
              <td v-for="column in columns" :key="column.key">
                {{ row[column.key] }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>
  </figure>
</template>
