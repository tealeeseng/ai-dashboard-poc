<script setup lang="ts">
import { computed, ref } from "vue";
import { useTableFields } from "@/composables/useTableSchema";
import {
  formatAverage,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import {
  WORKSHEET_MEASURE_LABELS,
  worksheetMeasureSchema,
  type DataSourceViewEmits,
  type DataSourceViewProps,
} from "@/lib/worksheet";

const props = defineProps<DataSourceViewProps>();
const emit = defineEmits<DataSourceViewEmits>();
const fields = useTableFields();
const fieldLabel = (name: string) => fields.labels[name] ?? name;

const mode = ref<"metadata" | "preview">("metadata");

const metadataRows = computed(() => [
  ...fields.columns.map((column) => ({
    key: column.name,
    name: fieldLabel(column.name),
    role: "Dimension",
    type:
      column.kind === "num"
        ? "Number (#)"
        : column.kind === "bool"
          ? "Boolean (T|F)"
          : "String (Abc)",
  })),
  ...worksheetMeasureSchema.options.map((key) => ({
    key,
    name: WORKSHEET_MEASURE_LABELS[key],
    role: "Measure",
    type: "Aggregate (#)",
  })),
]);
</script>

<template>
  <div class="tb-ds-shell">
    <aside class="tb-ds-left" aria-label="Connections and tables">
      <div class="tb-ds-section">
        <h2 class="tb-ds-heading">Connections</h2>
        <div class="tb-ds-conn">
          <span class="tb-ds-dot" aria-hidden="true">●</span>
          <span>{{ dataSource }}</span>
        </div>
      </div>
      <div class="tb-ds-section">
        <h2 class="tb-ds-heading">Tables</h2>
        <div class="tb-ds-table-item">
          <span aria-hidden="true">⊞</span>
          <span>{{ fields.table }} ({{ fields.columns.length }} cols)</span>
        </div>
      </div>
    </aside>

    <section class="tb-ds-main" aria-label="Data source model and preview">
      <div class="tb-ds-model">
        <div class="tb-ds-model-bar">
          <span class="tb-ds-layer-label">Logical Layer</span>
          <span class="tb-ds-conn-mode">
            <span>Live ●</span>
            <button
              type="button"
              class="tb-ds-btn"
              :disabled="pending"
              @click="emit('refresh')"
            >
              Refresh
            </button>
            <button
              type="button"
              class="tb-ds-btn is-primary"
              @click="emit('open-worksheet')"
            >
              Go to Worksheet →
            </button>
          </span>
        </div>
        <div class="tb-ds-noodle-area">
          <div class="tb-ds-node">
            <span class="tb-ds-node-bar" aria-hidden="true" />
            <span class="tb-ds-node-title">{{ fields.table }}</span>
            <span class="tb-ds-node-sub">{{ fields.columns.length }} columns · introspected</span>
          </div>
        </div>
      </div>

      <div class="tb-ds-grid-area">
        <div class="tb-ds-grid-bar">
          <div class="tb-ds-mode-tabs" role="tablist" aria-label="Data grid mode">
            <button
              type="button"
              role="tab"
              class="tb-ds-tab"
              :aria-selected="mode === 'metadata'"
              @click="mode = 'metadata'"
            >
              ≡ Metadata ({{ metadataRows.length }} fields)
            </button>
            <button
              type="button"
              role="tab"
              class="tb-ds-tab"
              :aria-selected="mode === 'preview'"
              @click="mode = 'preview'"
            >
              ⊞ Aggregate Preview
            </button>
          </div>
        </div>

        <div class="tb-ds-table-wrap">
          <table v-if="mode === 'metadata'" class="tb-ds-table">
            <thead>
              <tr>
                <th scope="col">Type</th>
                <th scope="col">Field Name</th>
                <th scope="col">Column Key</th>
                <th scope="col">Role</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in metadataRows" :key="row.key">
                <td>{{ row.type }}</td>
                <td>{{ row.name }}</td>
                <td class="tb-mono">{{ row.key }}</td>
                <td>
                  <span
                    class="tb-role-tag"
                    :class="row.role === 'Dimension' ? 'is-dim' : 'is-meas'"
                  >
                    {{ row.role }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>

          <template v-else>
            <table v-if="data" class="tb-ds-table">
              <thead>
                <tr>
                  <th scope="col">{{ fieldLabel(worksheet.dimension) }}</th>
                  <th scope="col">Students</th>
                  <th scope="col">Avg G1</th>
                  <th scope="col">Avg G2</th>
                  <th scope="col">Avg G3</th>
                  <th scope="col">Med G3</th>
                  <th scope="col">Pass rate</th>
                  <th scope="col">Absences</th>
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
            <p v-else class="tb-ds-empty">
              No query has run yet. Click <strong>Refresh</strong> or ask the
              <strong>Conversation</strong> tab to inspect a grouping.
            </p>
          </template>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.tb-ds-shell {
  display: grid;
  grid-template-columns: 14rem minmax(0, 1fr);
  min-block-size: 28rem;
  border: 1px solid var(--tb-card-border);
  background: var(--tb-card);
  color: var(--tb-ink);
  font-size: 0.75rem;
}

.tb-ds-left {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 0.75rem;
  border-inline-end: 1px solid var(--tb-card-border);
  background: var(--tb-shelf);
}

.tb-ds-heading {
  margin: 0 0 0.35rem;
  color: var(--tb-muted);
  font-size: 0.65rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.tb-ds-conn,
.tb-ds-table-item {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.35rem 0.45rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 3px;
  background: var(--tb-card);
  font-weight: 600;
}

.tb-ds-dot {
  color: var(--app-success);
}

.tb-ds-main {
  display: flex;
  flex-direction: column;
  min-inline-size: 0;
}

.tb-ds-model {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  padding: 0.75rem;
  border-block-end: 1px solid var(--tb-card-border);
  background: var(--tb-canvas);
}

.tb-ds-model-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.tb-ds-layer-label {
  font-weight: 600;
}

.tb-ds-conn-mode {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--tb-muted);
  font-size: 0.72rem;
}

.tb-ds-btn {
  padding: 0.25rem 0.55rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 3px;
  background: var(--tb-card);
  color: var(--tb-ink);
  font: inherit;
  cursor: pointer;
}

.tb-ds-btn.is-primary {
  border-color: var(--tb-accent-strong);
  background: var(--tb-accent);
  color: var(--tb-on-accent);
}

.tb-ds-noodle-area {
  display: flex;
  align-items: center;
  padding: 0.75rem;
  border: 1px dashed var(--tb-card-border);
  background: var(--tb-card);
}

.tb-ds-node {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-inline-size: 13rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 4px;
  background: var(--tb-shelf);
}

.tb-ds-node-bar {
  block-size: 3px;
  background: var(--tb-accent);
  margin-block-end: 0.25rem;
}

.tb-ds-node-title {
  font-weight: 600;
}

.tb-ds-node-sub {
  color: var(--tb-muted);
  font-size: 0.68rem;
}

.tb-ds-grid-area {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-block-size: 0;
}

.tb-ds-grid-bar {
  padding: 0.35rem 0.75rem;
  border-block-end: 1px solid var(--tb-card-border);
  background: var(--tb-shelf);
}

.tb-ds-mode-tabs {
  display: inline-flex;
  gap: 0.35rem;
}

.tb-ds-tab {
  padding: 0.25rem 0.55rem;
  border: 1px solid transparent;
  border-radius: 3px;
  background: transparent;
  color: var(--tb-muted);
  font: inherit;
  cursor: pointer;
}

.tb-ds-tab[aria-selected="true"] {
  border-color: var(--tb-card-border);
  background: var(--tb-card);
  color: var(--tb-ink);
  font-weight: 600;
}

.tb-ds-table-wrap {
  max-block-size: 24rem;
  overflow: auto;
}

.tb-ds-table {
  inline-size: 100%;
  border-collapse: collapse;
  font-size: 0.74rem;
}

.tb-ds-table th,
.tb-ds-table td {
  padding: 0.4rem 0.65rem;
  border-block-end: 1px solid var(--tb-card-border);
  text-align: start;
}

.tb-ds-table th {
  position: sticky;
  top: 0;
  background: var(--tb-shelf);
  color: var(--tb-muted);
  font-family: var(--app-mono);
  font-size: 0.64rem;
  text-transform: uppercase;
}

.tb-mono {
  font-family: var(--app-mono);
}

.tb-role-tag {
  display: inline-block;
  padding: 0.1rem 0.4rem;
  border-radius: 999px;
  font-size: 0.66rem;
  font-weight: 600;
}

.tb-role-tag.is-dim {
  background: var(--tb-pill-dimension);
  color: var(--tb-pill-dimension-fg);
}

.tb-role-tag.is-meas {
  background: var(--tb-pill-measure);
  color: var(--tb-pill-measure-fg);
}

.tb-ds-empty {
  padding: 1.5rem;
  color: var(--tb-muted);
}

@media (max-width: 820px) {
  .tb-ds-shell {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
