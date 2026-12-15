<script setup lang="ts">
import { computed, ref } from "vue";
import {
  DIMENSION_LABELS,
  dimensionSchema,
  type Dimension,
} from "@/lib/dashboard";
import {
  COLOR_ENCODING_LABELS,
  NUMERIC_FIELD_LABELS,
  WORKSHEET_MEASURE_PILL_LABELS,
  numericFieldSchema,
  resolveAutoChartType,
  worksheetMeasureSchema,
  type NumericField,
  type ShelvesBarEmits,
  type ShelvesBarProps,
  type WorksheetMeasure,
} from "@/lib/worksheet";

const props = defineProps<ShelvesBarProps>();
const emit = defineEmits<ShelvesBarEmits>();

const dragTarget = ref<"columns" | "rows" | "breakdown" | null>(null);
const dimensions = dimensionSchema.options;
const measures = worksheetMeasureSchema.options;
const numericFields = numericFieldSchema.options;

const resolvedType = computed(() => resolveAutoChartType(props.worksheet));
const isStudentScatter = computed(
  () => resolvedType.value === "scatter" && props.worksheet.granularity === "student",
);
const isGroupScatter = computed(
  () => resolvedType.value === "scatter" && props.worksheet.granularity === "group",
);
const isHistogram = computed(() => resolvedType.value === "histogram");
const isBoxplot = computed(() => resolvedType.value === "boxplot");

const sortBadge = computed(() => {
  if (props.worksheet.sort === "desc") return "↓";
  if (props.worksheet.sort === "asc") return "↑";
  return "";
});

function onDragOver(
  shelf: "columns" | "rows" | "breakdown",
  event: DragEvent,
): void {
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = "copy";
  }
  dragTarget.value = shelf;
}

function onDragLeave(shelf: "columns" | "rows" | "breakdown"): void {
  if (dragTarget.value === shelf) dragTarget.value = null;
}

function onDrop(
  shelf: "columns" | "rows" | "breakdown",
  event: DragEvent,
): void {
  dragTarget.value = null;
  const raw = event.dataTransfer?.getData("application/x-worksheet-field");
  if (!raw) return;

  try {
    const parsed = JSON.parse(raw) as {
      kind: "dimension" | "measure";
      key: string;
    };
    if (shelf === "breakdown") {
      if (parsed.kind !== "dimension") return;
      const dim = dimensionSchema.safeParse(parsed.key);
      if (dim.success) {
        emit("update-worksheet", { breakdown: dim.data, populated: true });
      }
      return;
    }

    if (parsed.kind === "dimension") {
      const dim = dimensionSchema.safeParse(parsed.key);
      if (!dim.success) return;
      emit("pick-dimension", dim.data);
      const wantsSwapped = shelf === "rows";
      if (props.worksheet.swapped !== wantsSwapped) emit("swap");
    } else if (parsed.kind === "measure") {
      const meas = worksheetMeasureSchema.safeParse(parsed.key);
      if (!meas.success) return;
      emit("pick-measure", meas.data);
      const wantsSwapped = shelf === "columns";
      if (props.worksheet.swapped !== wantsSwapped) emit("swap");
    }
  } catch {
    // Ignore malformed drag payloads
  }
}

function onDimChange(event: Event): void {
  emit("pick-dimension", (event.target as HTMLSelectElement).value as Dimension);
}

function onMeasChange(event: Event): void {
  emit("pick-measure", (event.target as HTMLSelectElement).value as WorksheetMeasure);
}

function onBreakdownChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value;
  emit("update-worksheet", {
    breakdown: value ? (value as Dimension) : null,
    populated: true,
  });
}

function onNumericFieldChange(
  key: "xField" | "yField" | "metricField",
  event: Event,
): void {
  const value = (event.target as HTMLSelectElement).value as NumericField;
  emit("update-worksheet", { [key]: value, populated: true });
}

function onXMeasureChange(event: Event): void {
  emit("update-worksheet", {
    xMeasure: (event.target as HTMLSelectElement).value as WorksheetMeasure,
    populated: true,
  });
}
</script>

<template>
  <section class="tb-shelves" aria-label="Columns and Rows shelves" :aria-busy="pending">
    <!-- COLUMNS SHELF -->
    <div
      class="tb-shelf"
      :class="{ 'is-dragover': dragTarget === 'columns' }"
      @dragover.prevent="onDragOver('columns', $event)"
      @dragleave="onDragLeave('columns')"
      @drop.prevent="onDrop('columns', $event)"
    >
      <span class="tb-shelf-label">Columns</span>
      <div class="tb-shelf-body">
        <template v-if="worksheet.populated">
          <template v-if="isStudentScatter">
            <div class="tb-pill is-measure">
              <select
                class="tb-pill-select"
                :value="worksheet.xField"
                aria-label="Scatter X numeric field"
                @change="onNumericFieldChange('xField', $event)"
              >
                <option v-for="f in numericFields" :key="f" :value="f">
                  X: {{ NUMERIC_FIELD_LABELS[f] }}
                </option>
              </select>
            </div>
          </template>

          <template v-else-if="isGroupScatter">
            <div class="tb-pill is-measure">
              <select
                class="tb-pill-select"
                :value="worksheet.xMeasure"
                aria-label="Bubble X measure"
                @change="onXMeasureChange"
              >
                <option v-for="m in measures" :key="m" :value="m">
                  X: {{ WORKSHEET_MEASURE_PILL_LABELS[m] }}
                </option>
              </select>
            </div>
          </template>

          <template v-else-if="isHistogram">
            <div class="tb-pill is-measure">
              <select
                class="tb-pill-select"
                :value="worksheet.metricField"
                aria-label="Histogram field"
                @change="onNumericFieldChange('metricField', $event)"
              >
                <option v-for="f in numericFields" :key="f" :value="f">
                  BIN({{ NUMERIC_FIELD_LABELS[f] }})
                </option>
              </select>
            </div>
            <span class="tb-shelf-chip">{{ worksheet.bins }} bins</span>
          </template>

          <template v-else-if="isBoxplot">
            <div v-if="!worksheet.swapped" class="tb-pill is-dimension">
              <select
                class="tb-pill-select"
                :value="worksheet.dimension"
                aria-label="Columns dimension"
                @change="onDimChange"
              >
                <option v-for="d in dimensions" :key="d" :value="d">
                  {{ DIMENSION_LABELS[d] }}
                </option>
              </select>
            </div>
            <div v-else class="tb-pill is-measure">
              <select
                class="tb-pill-select"
                :value="worksheet.metricField"
                aria-label="Box plot numeric field"
                @change="onNumericFieldChange('metricField', $event)"
              >
                <option v-for="f in numericFields" :key="f" :value="f">
                  DIST({{ NUMERIC_FIELD_LABELS[f] }})
                </option>
              </select>
            </div>
          </template>

          <template v-else>
            <div v-if="!worksheet.swapped" class="tb-pill is-dimension">
              <select
                class="tb-pill-select"
                :value="worksheet.dimension"
                aria-label="Columns dimension"
                @change="onDimChange"
              >
                <option v-for="d in dimensions" :key="d" :value="d">
                  {{ DIMENSION_LABELS[d] }}
                </option>
              </select>
              <button
                type="button"
                class="tb-pill-btn"
                :title="`Sort (${worksheet.sort})`"
                @click="emit('cycle-sort')"
              >
                {{ sortBadge || "⇅" }}
              </button>
            </div>
            <div v-else class="tb-pill is-measure">
              <select
                class="tb-pill-select"
                :value="worksheet.measure"
                aria-label="Columns measure"
                @change="onMeasChange"
              >
                <option v-for="m in measures" :key="m" :value="m">
                  {{ WORKSHEET_MEASURE_PILL_LABELS[m] }}
                </option>
              </select>
            </div>
          </template>

          <!-- Breakdown / Split Pill (drag or pick) -->
          <div
            class="tb-breakdown-zone"
            :class="{ 'is-dragover': dragTarget === 'breakdown' }"
            @dragover.stop.prevent="onDragOver('breakdown', $event)"
            @dragleave="onDragLeave('breakdown')"
            @drop.stop.prevent="onDrop('breakdown', $event)"
          >
            <div v-if="worksheet.breakdown" class="tb-pill is-breakdown">
              <select
                class="tb-pill-select"
                :value="worksheet.breakdown"
                aria-label="Breakdown dimension"
                @change="onBreakdownChange"
              >
                <option v-for="d in dimensions" :key="d" :value="d">
                  Split: {{ DIMENSION_LABELS[d] }}
                </option>
              </select>
              <button
                type="button"
                class="tb-pill-btn"
                aria-label="Clear breakdown split"
                @click="emit('update-worksheet', { breakdown: null })"
              >
                ×
              </button>
            </div>
            <label v-else class="tb-add-split">
              <span class="visually-hidden">Add breakdown dimension</span>
              <select
                class="tb-split-select"
                value=""
                aria-label="Split by dimension"
                @change="onBreakdownChange"
              >
                <option value="">+ Split / Breakdown…</option>
                <option v-for="d in dimensions" :key="d" :value="d">
                  {{ DIMENSION_LABELS[d] }}
                </option>
              </select>
            </label>
          </div>
        </template>

        <span v-else class="tb-shelf-empty">
          Drop a dimension or measure here, or ask Conversation →
        </span>
      </div>

      <button
        type="button"
        class="tb-shelf-swap"
        title="Swap Columns and Rows"
        aria-label="Swap Columns and Rows"
        @click="emit('swap')"
      >
        ⇄
      </button>
    </div>

    <!-- ROWS SHELF -->
    <div
      class="tb-shelf"
      :class="{ 'is-dragover': dragTarget === 'rows' }"
      @dragover.prevent="onDragOver('rows', $event)"
      @dragleave="onDragLeave('rows')"
      @drop.prevent="onDrop('rows', $event)"
    >
      <span class="tb-shelf-label">Rows</span>
      <div class="tb-shelf-body">
        <template v-if="worksheet.populated">
          <template v-if="isStudentScatter">
            <div class="tb-pill is-measure">
              <select
                class="tb-pill-select"
                :value="worksheet.yField"
                aria-label="Scatter Y numeric field"
                @change="onNumericFieldChange('yField', $event)"
              >
                <option v-for="f in numericFields" :key="f" :value="f">
                  Y: {{ NUMERIC_FIELD_LABELS[f] }}
                </option>
              </select>
            </div>
            <div v-if="worksheet.breakdown" class="tb-pill is-dimension">
              <select
                class="tb-pill-select"
                :value="worksheet.breakdown"
                aria-label="Scatter color dimension"
                @change="onBreakdownChange"
              >
                <option v-for="d in dimensions" :key="d" :value="d">
                  Color: {{ DIMENSION_LABELS[d] }}
                </option>
              </select>
            </div>
            <div
              v-else-if="worksheet.colorEncoding === 'group'"
              class="tb-pill is-dimension"
            >
              <select
                class="tb-pill-select"
                :value="worksheet.dimension"
                aria-label="Color group dimension"
                @change="onDimChange"
              >
                <option v-for="d in dimensions" :key="d" :value="d">
                  Color: {{ DIMENSION_LABELS[d] }}
                </option>
              </select>
            </div>
            <span v-else class="tb-shelf-chip">
              Color: {{ COLOR_ENCODING_LABELS[worksheet.colorEncoding] }}
            </span>
          </template>

          <template v-else-if="isGroupScatter">
            <div class="tb-pill is-measure">
              <select
                class="tb-pill-select"
                :value="worksheet.measure"
                aria-label="Bubble Y measure"
                @change="onMeasChange"
              >
                <option v-for="m in measures" :key="m" :value="m">
                  Y: {{ WORKSHEET_MEASURE_PILL_LABELS[m] }}
                </option>
              </select>
            </div>
            <div class="tb-pill is-dimension">
              <select
                class="tb-pill-select"
                :value="worksheet.dimension"
                aria-label="Group dimension"
                @change="onDimChange"
              >
                <option v-for="d in dimensions" :key="d" :value="d">
                  Group: {{ DIMENSION_LABELS[d] }}
                </option>
              </select>
            </div>
          </template>

          <template v-else-if="isHistogram">
            <span class="tb-pill is-measure">CNT(Students)</span>
          </template>

          <template v-else-if="isBoxplot">
            <div v-if="!worksheet.swapped" class="tb-pill is-measure">
              <select
                class="tb-pill-select"
                :value="worksheet.metricField"
                aria-label="Box plot numeric field"
                @change="onNumericFieldChange('metricField', $event)"
              >
                <option v-for="f in numericFields" :key="f" :value="f">
                  DIST({{ NUMERIC_FIELD_LABELS[f] }})
                </option>
              </select>
            </div>
            <div v-else class="tb-pill is-dimension">
              <select
                class="tb-pill-select"
                :value="worksheet.dimension"
                aria-label="Rows dimension"
                @change="onDimChange"
              >
                <option v-for="d in dimensions" :key="d" :value="d">
                  {{ DIMENSION_LABELS[d] }}
                </option>
              </select>
            </div>
          </template>

          <template v-else>
            <div v-if="!worksheet.swapped" class="tb-pill is-measure">
              <select
                class="tb-pill-select"
                :value="worksheet.measure"
                aria-label="Rows measure"
                @change="onMeasChange"
              >
                <option v-for="m in measures" :key="m" :value="m">
                  {{ WORKSHEET_MEASURE_PILL_LABELS[m] }}
                </option>
              </select>
            </div>
            <div v-else class="tb-pill is-dimension">
              <select
                class="tb-pill-select"
                :value="worksheet.dimension"
                aria-label="Rows dimension"
                @change="onDimChange"
              >
                <option v-for="d in dimensions" :key="d" :value="d">
                  {{ DIMENSION_LABELS[d] }}
                </option>
              </select>
              <button
                type="button"
                class="tb-pill-btn"
                :title="`Sort (${worksheet.sort})`"
                @click="emit('cycle-sort')"
              >
                {{ sortBadge || "⇅" }}
              </button>
            </div>
          </template>
        </template>
        <span v-else class="tb-shelf-empty">
          Drop a measure or dimension here
        </span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.tb-shelves {
  display: flex;
  flex-direction: column;
  background: var(--tb-card);
  color: var(--tb-ink);
  font-family: var(--app-sans);
}

.tb-shelf {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
  min-block-size: 2rem;
  padding: 0.25rem 0.6rem;
  border-block-end: 1px solid var(--tb-card-border);
  background: var(--tb-card);
  transition: background-color 120ms ease;
}

.tb-shelf:last-child {
  border-block-end: 0;
}

.tb-shelf.is-dragover,
.tb-breakdown-zone.is-dragover {
  background: color-mix(in srgb, var(--tb-accent) 12%, var(--tb-card));
}

.tb-shelf-label {
  color: var(--tb-muted);
  font-size: 0.68rem;
  font-weight: 600;
}

.tb-shelf-body {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  min-inline-size: 0;
}

.tb-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  max-inline-size: 100%;
  padding: 0.12rem 0.45rem;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 1.3;
}

.tb-pill.is-dimension {
  background: var(--tb-pill-dimension);
  color: var(--tb-pill-dimension-fg);
}

.tb-pill.is-measure {
  background: var(--tb-pill-measure);
  color: var(--tb-pill-measure-fg);
}

.tb-pill.is-breakdown {
  background: #6d28d9;
  color: #ffffff;
}

.tb-pill-select {
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.tb-pill-select option {
  background: var(--tb-card);
  color: var(--tb-ink);
}

.tb-pill-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 0.25rem;
  border: 0;
  border-radius: 999px;
  background: rgb(255 255 255 / 0.18);
  color: inherit;
  font: inherit;
  font-size: 0.66rem;
  cursor: pointer;
}

.tb-breakdown-zone {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
}

.tb-split-select,
.tb-shelf-chip {
  padding: 0.12rem 0.45rem;
  border: 1px dashed var(--tb-card-border);
  border-radius: 999px;
  background: var(--tb-shelf);
  color: var(--tb-muted);
  font-size: 0.69rem;
}

.tb-split-select {
  cursor: pointer;
}

.tb-shelf-swap {
  padding: 0.15rem 0.4rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 3px;
  background: var(--tb-shelf);
  color: var(--tb-muted);
  font-size: 0.74rem;
  cursor: pointer;
}

@media (hover: hover) {
  .tb-shelf-swap:hover {
    background: var(--tb-hover);
    color: var(--tb-ink);
  }
}

.tb-shelf-empty {
  color: var(--tb-muted);
  font-size: 0.71rem;
  font-style: italic;
}

.tb-pill-select:focus-visible,
.tb-pill-btn:focus-visible,
.tb-split-select:focus-visible,
.tb-shelf-swap:focus-visible {
  outline: 2px solid var(--tb-accent-strong);
  outline-offset: 1px;
}
</style>
