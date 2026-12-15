<script setup lang="ts">
import { computed, ref } from "vue";
import { useTableFields } from "@/composables/useTableSchema";
import {
  MARK_TYPE_LABELS,
  WORKSHEET_MEASURE_LABELS,
  WORKSHEET_MEASURE_PILL_LABELS,
  type DataPaneEmits,
  type DataPaneProps,
  type SidebarTab,
  type WorksheetMeasure,
} from "@/lib/worksheet";

const props = defineProps<DataPaneProps>();
const emit = defineEmits<DataPaneEmits>();
const fields = useTableFields();
const fieldLabel = (name: string) => fields.labels[name] ?? name;

const search = ref("");
const tableExpanded = ref(true);
const paramsExpanded = ref(true);
const tabEls = ref<HTMLButtonElement[]>([]);

const sidebarTabs: readonly { id: SidebarTab; label: string }[] = [
  { id: "data", label: "Data" },
  { id: "analytics", label: "Analytics" },
];

const filteredDimensions = computed(() => {
  const query = search.value.trim().toLowerCase();
  if (!query) return props.dimensions;
  return props.dimensions.filter(
    (key) =>
      fieldLabel(key).toLowerCase().includes(query) ||
      key.toLowerCase().includes(query),
  );
});

const filteredMeasures = computed(() => {
  const query = search.value.trim().toLowerCase();
  if (!query) return props.measures;
  return props.measures.filter(
    (key) =>
      WORKSHEET_MEASURE_LABELS[key].toLowerCase().includes(query) ||
      WORKSHEET_MEASURE_PILL_LABELS[key].toLowerCase().includes(query) ||
      key.toLowerCase().includes(query),
  );
});

function setTabRef(el: unknown, index: number): void {
  if (el instanceof HTMLButtonElement) {
    tabEls.value[index] = el;
  }
}

function onTabKeyDown(index: number, event: KeyboardEvent): void {
  let next: number | null = null;
  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    next = (index + 1) % sidebarTabs.length;
  } else if (event.key === "Home") {
    next = 0;
  } else if (event.key === "End") {
    next = sidebarTabs.length - 1;
  }
  if (next === null) return;
  event.preventDefault();
  const target = sidebarTabs[next];
  if (!target) return;
  emit("update:activeTab", target.id);
  tabEls.value[next]?.focus();
}

function typeBadge(dimension: string): string {
  const kind = fields.kinds[dimension];
  if (kind === "num") return "#";
  if (kind === "bool") return "T|F";
  return "Abc";
}

function onDragStart(
  event: DragEvent,
  kind: "dimension" | "measure",
  key: string | WorksheetMeasure,
): void {
  if (!event.dataTransfer) return;
  event.dataTransfer.effectAllowed = "copy";
  event.dataTransfer.setData(
    "application/x-worksheet-field",
    JSON.stringify({ kind, key }),
  );
}
</script>

<template>
  <aside class="tb-sidebar" aria-label="Data and Analytics sidebar">
    <div class="tb-sidebar-tabs" role="tablist" aria-label="Sidebar panes">
      <button
        v-for="(tab, index) in sidebarTabs"
        :id="`sidebar-tab-${tab.id}`"
        :key="tab.id"
        :ref="(el) => setTabRef(el, index)"
        type="button"
        role="tab"
        class="tb-sidebar-tab"
        :aria-selected="activeTab === tab.id"
        :tabindex="activeTab === tab.id ? 0 : -1"
        @click="emit('update:activeTab', tab.id)"
        @keydown="onTabKeyDown(index, $event)"
      >
        {{ tab.label }}
      </button>
    </div>

    <div
      role="tabpanel"
      aria-labelledby="sidebar-tab-data"
      :hidden="activeTab !== 'data'"
    >
      <div class="tb-sidebar-body">
        <p class="tb-data-source" :title="dataSource">
          <span class="tb-source-glyph" aria-hidden="true">⊞</span>
          <span class="tb-source-name">{{ dataSource }}</span>
        </p>

        <label class="tb-search-wrap">
          <span class="visually-hidden">Filter fields</span>
          <input
            v-model="search"
            type="search"
            class="tb-search"
            placeholder="Filter fields…"
          />
        </label>

        <div class="tb-folder">
          <button
            type="button"
            class="tb-folder-toggle"
            :aria-expanded="tableExpanded"
            @click="tableExpanded = !tableExpanded"
          >
            <span aria-hidden="true">{{ tableExpanded ? "▾" : "▸" }}</span>
            <span>{{ fields.table }}</span>
          </button>

          <div v-show="tableExpanded" class="tb-folder-content">
            <section class="tb-field-section" aria-label="Dimensions">
              <h2 class="tb-section-heading">
                Dimensions ({{ filteredDimensions.length }})
              </h2>
              <p v-if="filteredDimensions.length === 0" class="tb-empty">
                No matching dimensions
              </p>
              <ul v-else class="tb-field-list">
                <li v-for="key in filteredDimensions" :key="key">
                  <button
                    type="button"
                    class="tb-field is-dimension"
                    :class="{ 'is-split': key === activeBreakdown }"
                    draggable="true"
                    :aria-pressed="key === activeDimension"
                    @click="emit('pick-dimension', key)"
                    @dragstart="onDragStart($event, 'dimension', key)"
                  >
                    <span class="tb-type-glyph is-dim" aria-hidden="true">{{
                      typeBadge(key)
                    }}</span>
                    <span class="tb-field-label">{{ fieldLabel(key) }}</span>
                  </button>
                </li>
              </ul>
            </section>

            <div class="tb-pane-divider" role="separator" />

            <section class="tb-field-section" aria-label="Measures">
              <h2 class="tb-section-heading">
                Measures ({{ filteredMeasures.length }})
              </h2>
              <p v-if="filteredMeasures.length === 0" class="tb-empty">
                No matching measures
              </p>
              <ul v-else class="tb-field-list">
                <li v-for="key in filteredMeasures" :key="key">
                  <button
                    type="button"
                    class="tb-field is-measure"
                    draggable="true"
                    :aria-pressed="key === activeMeasure"
                    @click="emit('pick-measure', key)"
                    @dragstart="onDragStart($event, 'measure', key)"
                  >
                    <span class="tb-type-glyph is-meas" aria-hidden="true">#</span>
                    <span class="tb-field-label">{{
                      WORKSHEET_MEASURE_LABELS[key]
                    }}</span>
                  </button>
                </li>
              </ul>
            </section>
          </div>
        </div>

        <div class="tb-folder">
          <button
            type="button"
            class="tb-folder-toggle"
            :aria-expanded="paramsExpanded"
            @click="paramsExpanded = !paramsExpanded"
          >
            <span aria-hidden="true">{{ paramsExpanded ? "▾" : "▸" }}</span>
            <span>Parameters</span>
          </button>

          <ul v-show="paramsExpanded" class="tb-param-list">
            <li>
              <button
                type="button"
                class="tb-param-pill"
                title="Adjust Top N in Cards tab"
                @click="emit('open-cards')"
              >
                <span class="tb-param-glyph" aria-hidden="true">#</span>
                <span>Top N: {{ topN ?? "All" }}</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                class="tb-param-pill"
                title="Adjust Pass mark in Cards tab"
                @click="emit('open-cards')"
              >
                <span class="tb-param-glyph" aria-hidden="true">#</span>
                <span>Pass mark: {{ passThreshold }}</span>
              </button>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <div
      role="tabpanel"
      aria-labelledby="sidebar-tab-analytics"
      :hidden="activeTab !== 'analytics'"
    >
      <div class="tb-sidebar-body tb-analytics">
        <section class="tb-analytics-group">
          <h2 class="tb-section-heading">Summarize</h2>
          <button
            type="button"
            class="tb-analytics-item"
            :aria-pressed="showAverageLine"
            @click="emit('toggle-average-line')"
          >
            <span class="tb-analytics-icon" aria-hidden="true">┄</span>
            <span>Average Line</span>
          </button>
          <button
            type="button"
            class="tb-analytics-item"
            :aria-pressed="showPassLine"
            @click="emit('toggle-pass-line')"
          >
            <span class="tb-analytics-icon" aria-hidden="true">━</span>
            <span>Pass Reference ({{ passThreshold }})</span>
          </button>
          <button
            type="button"
            class="tb-analytics-item"
            :aria-pressed="showTrendLine"
            @click="emit('toggle-trend-line')"
          >
            <span class="tb-analytics-icon" aria-hidden="true">╱</span>
            <span>Trend Line (R²)</span>
          </button>
          <button
            type="button"
            class="tb-analytics-item"
            :aria-pressed="showTotals"
            @click="emit('toggle-totals')"
          >
            <span class="tb-analytics-icon" aria-hidden="true">Σ</span>
            <span>Totals / KPI Strip</span>
          </button>
        </section>

        <section class="tb-analytics-group">
          <h2 class="tb-section-heading">Quick Chart Presets</h2>
          <button
            type="button"
            class="tb-analytics-item"
            :aria-pressed="markType === 'scatter'"
            @click="
              emit(
                'set-mark-type',
                markType === 'scatter' ? 'automatic' : 'scatter',
              )
            "
          >
            <span class="tb-analytics-icon" aria-hidden="true">⠿</span>
            <span>Student Scatter &amp; Trend</span>
          </button>
          <button
            type="button"
            class="tb-analytics-item"
            :aria-pressed="markType === 'boxplot'"
            @click="
              emit(
                'set-mark-type',
                markType === 'boxplot' ? 'automatic' : 'boxplot',
              )
            "
          >
            <span class="tb-analytics-icon" aria-hidden="true">⌶</span>
            <span>Box &amp; Whisker Distribution</span>
          </button>
          <button
            type="button"
            class="tb-analytics-item"
            :aria-pressed="markType === 'histogram'"
            @click="
              emit(
                'set-mark-type',
                markType === 'histogram' ? 'automatic' : 'histogram',
              )
            "
          >
            <span class="tb-analytics-icon" aria-hidden="true">▥</span>
            <span>Histogram Bins</span>
          </button>
          <p class="tb-analytics-note">
            Active chart: {{ MARK_TYPE_LABELS[markType] }}
          </p>
        </section>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.tb-sidebar {
  display: flex;
  flex-direction: column;
  min-block-size: 0;
  overflow: hidden;
  background: var(--tb-shelf);
  color: var(--tb-ink);
  font-family: var(--app-sans);
  font-size: 0.74rem;
  line-height: 1.35;
}

.tb-sidebar-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border-block-end: 1px solid var(--tb-card-border);
  background: var(--tb-shelf);
}

.tb-sidebar-tab {
  position: relative;
  padding: 0.45rem 0.5rem;
  border: 0;
  background: transparent;
  color: var(--tb-muted);
  font: inherit;
  font-size: 0.74rem;
  cursor: pointer;
}

@media (hover: hover) {
  .tb-sidebar-tab:hover {
    background: var(--tb-hover);
    color: var(--tb-ink);
  }
}

.tb-sidebar-tab[aria-selected="true"] {
  background: var(--tb-card);
  color: var(--tb-ink);
}

.tb-sidebar-tab[aria-selected="true"]::after {
  content: "";
  position: absolute;
  inset: auto 0 0;
  border-block-end: 2px solid var(--tb-accent);
}

.tb-sidebar > [role="tabpanel"] {
  flex: 1 1 auto;
  min-block-size: 0;
  overflow-y: auto;
}

.tb-sidebar-body {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  padding: 0.6rem;
}

.tb-data-source {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  margin: 0;
  font-weight: 600;
}

.tb-source-glyph {
  color: var(--tb-accent);
}

.tb-source-name {
  min-inline-size: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tb-search-wrap {
  display: block;
}

.tb-search {
  inline-size: 100%;
  min-block-size: 1.75rem;
  padding: 0.2rem 0.45rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 3px;
  background: var(--tb-card);
  color: var(--tb-ink);
  font-size: 0.72rem;
}

.tb-folder {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.tb-folder-toggle {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.15rem 0.2rem;
  border: 0;
  background: transparent;
  color: var(--tb-ink);
  font: inherit;
  font-weight: 600;
  text-align: start;
  cursor: pointer;
}

.tb-folder-content {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.tb-field-section,
.tb-analytics-group {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.tb-section-heading {
  margin: 0;
  color: var(--tb-muted);
  font-size: 0.64rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.tb-pane-divider {
  block-size: 1px;
  background: var(--tb-card-border);
}

.tb-field-list,
.tb-param-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tb-field {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 0.35rem;
  inline-size: 100%;
  padding: 0.22rem 0.35rem;
  border: 1px solid transparent;
  border-radius: 3px;
  background: transparent;
  color: var(--tb-ink);
  font: inherit;
  text-align: start;
  cursor: pointer;
}

@media (hover: hover) {
  .tb-field:hover {
    background: var(--tb-hover);
  }
}

.tb-type-glyph {
  flex: none;
  min-inline-size: 1.35rem;
  font-family: var(--app-mono);
  font-size: 0.62rem;
  font-weight: 700;
  text-align: center;
}

.tb-type-glyph.is-dim {
  color: var(--tb-pill-dimension);
}

.tb-type-glyph.is-meas {
  color: var(--tb-pill-measure);
}

.tb-field-label {
  min-inline-size: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tb-field.is-dimension[aria-pressed="true"] {
  background: var(--tb-pill-dimension);
  color: var(--tb-pill-dimension-fg);
}

.tb-field.is-dimension.is-split {
  border-color: #6d28d9;
}

.tb-field.is-measure[aria-pressed="true"] {
  background: var(--tb-pill-measure);
  color: var(--tb-pill-measure-fg);
}

.tb-field[aria-pressed="true"] .tb-type-glyph {
  color: inherit;
}

.tb-param-pill {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  inline-size: 100%;
  padding: 0.25rem 0.45rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 3px;
  background: var(--tb-card);
  color: var(--tb-ink);
  font: inherit;
  font-size: 0.71rem;
  text-align: start;
  cursor: pointer;
}

.tb-param-glyph {
  color: #8b5cf6;
  font-family: var(--app-mono);
  font-weight: 700;
}

.tb-analytics-item {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  inline-size: 100%;
  padding: 0.35rem 0.45rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 3px;
  background: var(--tb-card);
  color: var(--tb-ink);
  font: inherit;
  font-size: 0.72rem;
  text-align: start;
  cursor: pointer;
}

.tb-analytics-item[aria-pressed="true"] {
  border-color: var(--tb-accent);
  background: color-mix(in srgb, var(--tb-accent) 14%, var(--tb-card));
}

.tb-analytics-icon {
  flex: none;
  inline-size: 1rem;
  text-align: center;
  color: var(--tb-accent);
}

.tb-analytics-note {
  margin: 0.25rem 0 0;
  color: var(--tb-muted);
  font-size: 0.68rem;
}

.tb-empty {
  margin: 0;
  padding: 0.25rem 0.35rem;
  color: var(--tb-muted);
  font-style: italic;
}

.tb-sidebar-tab:focus-visible,
.tb-field:focus-visible,
.tb-param-pill:focus-visible,
.tb-analytics-item:focus-visible,
.tb-folder-toggle:focus-visible {
  outline: 2px solid var(--tb-accent-strong);
  outline-offset: 1px;
}
</style>
