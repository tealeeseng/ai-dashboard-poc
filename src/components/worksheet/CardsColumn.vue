<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import {
  DIMENSION_LABELS,
  FILTER_LABELS,
  FILTER_OPTIONS,
  dimensionSchema,
  type Dimension,
  type FilterKey,
  type Filters,
} from "@/lib/dashboard";
import { formatFilterChip } from "@/lib/chartEngine";
import {
  COLOR_ENCODING_LABELS,
  MARK_TYPES,
  MARK_TYPE_LABELS,
  NUMERIC_FIELD_LABELS,
  WORKSHEET_MEASURE_LABELS,
  numericFieldSchema,
  resolveAutoChartType,
  worksheetMeasureSchema,
  type CardsColumnEmits,
  type CardsColumnProps,
  type ColorEncoding,
  type MarkType,
  type NumericField,
  type PageDimension,
  type WorksheetMeasure,
} from "@/lib/worksheet";

const props = defineProps<CardsColumnProps>();
const emit = defineEmits<CardsColumnEmits>();

const playing = ref(false);
let playTimer: ReturnType<typeof setInterval> | null = null;

const dimensions = dimensionSchema.options;
const numericFields = numericFieldSchema.options;
const measures = worksheetMeasureSchema.options;

const resolvedType = computed(() => resolveAutoChartType(props.worksheet));

const PAGE_SLICES: Record<
  Exclude<PageDimension, "none">,
  readonly { value: string; label: string }[]
> = {
  school: [
    { value: "GP", label: "GP · Gabriel Pereira" },
    { value: "MS", label: "MS · Mousinho da Silveira" },
  ],
  sex: [
    { value: "F", label: "Female" },
    { value: "M", label: "Male" },
  ],
};

const currentSlices = computed(() => {
  if (props.worksheet.pageBy === "none") return [];
  return PAGE_SLICES[props.worksheet.pageBy];
});

const currentSliceLabel = computed(() => {
  if (props.worksheet.pageBy === "none") return null;
  const list = currentSlices.value;
  return list[props.worksheet.pageIndex % list.length]?.label ?? null;
});

function stopPlayback(): void {
  playing.value = false;
  if (playTimer !== null) {
    clearInterval(playTimer);
    playTimer = null;
  }
}

function applyPageSlice(by: PageDimension, index: number): void {
  if (by === "none") {
    emit("update-worksheet", { pageBy: "none", pageIndex: 0 });
    return;
  }
  const list = PAGE_SLICES[by];
  const normalized = ((index % list.length) + list.length) % list.length;
  const slice = list[normalized];
  if (!slice) return;

  emit("update-worksheet", { pageBy: by, pageIndex: normalized });
  const filterPatch: Partial<Filters> =
    by === "school"
      ? { school: slice.value as Filters["school"] }
      : { sex: slice.value as Filters["sex"] };
  emit("update-filters", filterPatch);
}

function onPageByChange(event: Event): void {
  stopPlayback();
  const next = (event.target as HTMLSelectElement).value as PageDimension;
  if (next === "none") {
    const prev = props.worksheet.pageBy;
    emit("update-worksheet", { pageBy: "none", pageIndex: 0 });
    if (prev === "school") emit("update-filters", { school: "all" });
    else if (prev === "sex") emit("update-filters", { sex: "all" });
    return;
  }
  applyPageSlice(next, 0);
}

function stepPage(delta: number): void {
  if (props.worksheet.pageBy === "none") return;
  applyPageSlice(props.worksheet.pageBy, props.worksheet.pageIndex + delta);
}

function togglePlay(): void {
  if (props.worksheet.pageBy === "none") return;
  if (playing.value) {
    stopPlayback();
    return;
  }
  playing.value = true;
  playTimer = setInterval(() => {
    stepPage(1);
  }, 2400);
}

watch(
  () => props.worksheet.id,
  () => {
    stopPlayback();
  },
);

onBeforeUnmount(() => {
  stopPlayback();
});

const FILTER_KEYS = Object.keys(FILTER_LABELS) as FilterKey[];

const activeFilters = computed(() => {
  const list: { key: FilterKey; label: string }[] = [];
  for (const key of FILTER_KEYS) {
    const value = props.worksheet.filters[key];
    if (value === "all") continue;
    const options: readonly { value: string; label: string }[] =
      FILTER_OPTIONS[key];
    list.push({
      key,
      label: options.find((opt) => opt.value === value)?.label ?? value,
    });
  }
  return list;
});

const totalFilterCount = computed(
  () => activeFilters.value.length + props.worksheet.fieldFilters.length,
);

function cycleColorEncoding(): void {
  const order: readonly ColorEncoding[] = ["threshold", "group", "uniform"];
  const idx = order.indexOf(props.worksheet.colorEncoding);
  const next = order[(idx + 1) % order.length] ?? "threshold";
  emit("update-worksheet", { colorEncoding: next, breakdown: null });
}

function onMarkTypeChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value as MarkType;
  emit("update-worksheet", { markType: value });
}

const colorModeValue = computed(() => {
  if (props.worksheet.breakdown) {
    return `breakdown:${props.worksheet.breakdown}`;
  }
  return `enc:${props.worksheet.colorEncoding}`;
});

function onColorModeChange(event: Event): void {
  const val = (event.target as HTMLSelectElement).value;
  if (val.startsWith("breakdown:")) {
    const dim = val.slice("breakdown:".length) as Dimension;
    emit("update-worksheet", { breakdown: dim, populated: true });
    return;
  }
  const enc = val.slice("enc:".length) as ColorEncoding;
  emit("update-worksheet", { colorEncoding: enc, breakdown: null });
}
</script>

<template>
  <section class="tb-cards-col" aria-label="Worksheet cards" :aria-busy="pending">
    <div class="tb-card">
      <div class="tb-card-head">
        <h2 class="tb-card-title">Pages</h2>
      </div>
      <div class="tb-card-body">
        <label class="tb-card-field">
          <span class="visually-hidden">Page by dimension</span>
          <select
            class="tb-card-select"
            :value="worksheet.pageBy"
            aria-label="Page by"
            @change="onPageByChange"
          >
            <option value="none">No pages</option>
            <option value="school">Page by School</option>
            <option value="sex">Page by Sex</option>
          </select>
        </label>

        <div v-if="worksheet.pageBy !== 'none'" class="tb-page-controls">
          <span class="tb-pill-badge">{{ currentSliceLabel }}</span>
          <div class="tb-page-buttons">
            <button
              type="button"
              class="tb-mini-btn"
              aria-label="Previous page"
              @click="stepPage(-1)"
            >
              ◁
            </button>
            <button
              type="button"
              class="tb-mini-btn"
              :aria-label="playing ? 'Pause pages' : 'Play pages'"
              :aria-pressed="playing"
              @click="togglePlay"
            >
              {{ playing ? "⏸" : "▶" }}
            </button>
            <button
              type="button"
              class="tb-mini-btn"
              aria-label="Next page"
              @click="stepPage(1)"
            >
              ▷
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="tb-card">
      <div class="tb-card-head">
        <h2 class="tb-card-title">Filters</h2>
        <button
          v-if="totalFilterCount > 0"
          type="button"
          class="tb-card-link"
          @click="emit('clear-all-filters')"
        >
          Clear
        </button>
      </div>
      <div class="tb-card-body">
        <ul v-if="totalFilterCount > 0" class="tb-filter-pills">
          <li
            v-for="item in activeFilters"
            :key="item.key"
            class="tb-filter-pill"
          >
            <span class="tb-filter-pill-text">
              {{ FILTER_LABELS[item.key] }}: {{ item.label }}
            </span>
            <button
              type="button"
              class="tb-pill-x"
              :aria-label="`Remove ${FILTER_LABELS[item.key]} filter`"
              @click="emit('clear-filter', item.key)"
            >
              ×
            </button>
          </li>
          <li
            v-for="(ff, idx) in worksheet.fieldFilters"
            :key="`ff-${idx}`"
            class="tb-filter-pill is-dynamic"
          >
            <span class="tb-filter-pill-text">
              {{ formatFilterChip(ff) }}
            </span>
            <button
              type="button"
              class="tb-pill-x"
              :aria-label="`Remove ${ff.field} filter`"
              @click="emit('remove-field-filter', idx)"
            >
              ×
            </button>
          </li>
        </ul>
        <p v-else class="tb-card-empty">All 397 students</p>
        <button
          type="button"
          class="tb-card-action"
          @click="emit('edit-filters')"
        >
          Edit filters…
        </button>
      </div>
    </div>

    <div class="tb-card tb-marks-card">
      <div class="tb-card-head">
        <h2 class="tb-card-title">Marks</h2>
      </div>
      <div class="tb-card-body">
        <label class="tb-card-field">
          <span class="visually-hidden">Chart type</span>
          <select
            class="tb-card-select"
            :value="worksheet.markType"
            aria-label="Chart type"
            @change="onMarkTypeChange"
          >
            <option v-for="type in MARK_TYPES" :key="type" :value="type">
              {{ MARK_TYPE_LABELS[type] }}
            </option>
          </select>
        </label>

        <label class="tb-card-field">
          <span class="tb-sub-label">Color / Split</span>
          <select
            class="tb-card-select"
            :value="colorModeValue"
            aria-label="Color or breakdown dimension"
            @change="onColorModeChange"
          >
            <optgroup label="Color rule">
              <option value="enc:threshold">Pass threshold</option>
              <option value="enc:group">Group palette</option>
              <option value="enc:uniform">Single blue</option>
            </optgroup>
            <optgroup label="Split by dimension">
              <option
                v-for="d in dimensions"
                :key="d"
                :value="`breakdown:${d}`"
              >
                Split: {{ DIMENSION_LABELS[d] }}
              </option>
            </optgroup>
          </select>
        </label>

        <!-- Context-sensitive chart options -->
        <div v-if="resolvedType === 'stacked-bar'" class="tb-context-opts">
          <label class="tb-check-row">
            <input
              type="checkbox"
              :checked="worksheet.stackedNormalized"
              @change="
                emit('update-worksheet', {
                  stackedNormalized: ($event.target as HTMLInputElement).checked,
                })
              "
            />
            <span>100% Normalized</span>
          </label>
        </div>

        <div v-else-if="resolvedType === 'pie'" class="tb-context-opts">
          <label class="tb-check-row">
            <input
              type="checkbox"
              :checked="worksheet.donut"
              @change="
                emit('update-worksheet', {
                  donut: ($event.target as HTMLInputElement).checked,
                })
              "
            />
            <span>Donut ring</span>
          </label>
        </div>

        <div v-else-if="resolvedType === 'line'" class="tb-context-opts">
          <label class="tb-check-row">
            <input
              type="checkbox"
              :checked="worksheet.lineTrajectory"
              @change="
                emit('update-worksheet', {
                  lineTrajectory: ($event.target as HTMLInputElement).checked,
                })
              "
            />
            <span>G1 → G2 → G3 slope</span>
          </label>
        </div>

        <div v-else-if="resolvedType === 'scatter'" class="tb-context-opts">
          <div class="tb-seg-row" role="group" aria-label="Scatter granularity">
            <button
              type="button"
              class="tb-seg-btn"
              :aria-pressed="worksheet.granularity === 'student'"
              @click="emit('update-worksheet', { granularity: 'student' })"
            >
              Students
            </button>
            <button
              type="button"
              class="tb-seg-btn"
              :aria-pressed="worksheet.granularity === 'group'"
              @click="emit('update-worksheet', { granularity: 'group' })"
            >
              Groups
            </button>
          </div>
          <template v-if="worksheet.granularity === 'student'">
            <select
              class="tb-card-select"
              :value="worksheet.xField"
              aria-label="X numeric field"
              @change="
                emit('update-worksheet', {
                  xField: ($event.target as HTMLSelectElement).value as NumericField,
                })
              "
            >
              <option v-for="f in numericFields" :key="f" :value="f">
                X: {{ NUMERIC_FIELD_LABELS[f] }}
              </option>
            </select>
            <select
              class="tb-card-select"
              :value="worksheet.yField"
              aria-label="Y numeric field"
              @change="
                emit('update-worksheet', {
                  yField: ($event.target as HTMLSelectElement).value as NumericField,
                })
              "
            >
              <option v-for="f in numericFields" :key="f" :value="f">
                Y: {{ NUMERIC_FIELD_LABELS[f] }}
              </option>
            </select>
          </template>
          <template v-else>
            <select
              class="tb-card-select"
              :value="worksheet.xMeasure"
              aria-label="X measure"
              @change="
                emit('update-worksheet', {
                  xMeasure: ($event.target as HTMLSelectElement).value as WorksheetMeasure,
                })
              "
            >
              <option v-for="m in measures" :key="m" :value="m">
                X: {{ WORKSHEET_MEASURE_LABELS[m] }}
              </option>
            </select>
          </template>
          <label class="tb-check-row">
            <input
              type="checkbox"
              :checked="worksheet.showTrendLine"
              @change="
                emit('update-worksheet', {
                  showTrendLine: ($event.target as HTMLInputElement).checked,
                })
              "
            />
            <span>Trend line (R²)</span>
          </label>
        </div>

        <div
          v-else-if="resolvedType === 'histogram' || resolvedType === 'boxplot'"
          class="tb-context-opts"
        >
          <select
            class="tb-card-select"
            :value="worksheet.metricField"
            aria-label="Distribution field"
            @change="
              emit('update-worksheet', {
                metricField: ($event.target as HTMLSelectElement).value as NumericField,
              })
            "
          >
            <option v-for="f in numericFields" :key="f" :value="f">
              Field: {{ NUMERIC_FIELD_LABELS[f] }}
            </option>
          </select>
          <select
            v-if="resolvedType === 'histogram'"
            class="tb-card-select"
            :value="worksheet.bins"
            aria-label="Histogram bins"
            @change="
              emit('update-worksheet', {
                bins: Number(($event.target as HTMLSelectElement).value),
              })
            "
          >
            <option v-for="b in [5, 8, 10, 12, 15, 20]" :key="b" :value="b">
              {{ b }} bins
            </option>
          </select>
        </div>

        <div class="tb-marks-grid" role="group" aria-label="Mark encodings">
          <button
            type="button"
            class="tb-mark-tile is-active"
            :title="`Color: ${COLOR_ENCODING_LABELS[worksheet.colorEncoding]} (click to cycle)`"
            @click="cycleColorEncoding"
          >
            <span class="tb-mark-glyph" aria-hidden="true">●</span>
            <span>Color</span>
          </button>

          <button
            type="button"
            class="tb-mark-tile"
            :aria-pressed="worksheet.sizeByStudents"
            title="Scale bubbles by student count"
            @click="
              emit('update-worksheet', {
                sizeByStudents: !worksheet.sizeByStudents,
              })
            "
          >
            <span class="tb-mark-glyph" aria-hidden="true">◐</span>
            <span>Size</span>
          </button>

          <button
            type="button"
            class="tb-mark-tile"
            :aria-pressed="worksheet.showLabels"
            title="Show mark value labels"
            @click="
              emit('update-worksheet', { showLabels: !worksheet.showLabels })
            "
          >
            <span class="tb-mark-glyph" aria-hidden="true">T</span>
            <span>Label</span>
          </button>

          <button
            type="button"
            class="tb-mark-tile"
            :aria-pressed="worksheet.showTotals"
            title="Show cohort KPI totals strip"
            @click="
              emit('update-worksheet', { showTotals: !worksheet.showTotals })
            "
          >
            <span class="tb-mark-glyph" aria-hidden="true">⋮</span>
            <span>Detail</span>
          </button>

          <button
            type="button"
            class="tb-mark-tile"
            :aria-pressed="worksheet.showTooltip"
            title="Show hover details on marks"
            @click="
              emit('update-worksheet', { showTooltip: !worksheet.showTooltip })
            "
          >
            <span class="tb-mark-glyph" aria-hidden="true">💬</span>
            <span>Tooltip</span>
          </button>
        </div>

        <ul class="tb-encoding-list">
          <li class="tb-encoding-row">
            <span class="tb-encoding-dot" aria-hidden="true">●</span>
            <span>
              {{
                worksheet.breakdown
                  ? `Split: ${DIMENSION_LABELS[worksheet.breakdown]}`
                  : resolvedType === "scatter" &&
                      worksheet.granularity === "student" &&
                      worksheet.colorEncoding === "group"
                    ? `Color: ${DIMENSION_LABELS[worksheet.dimension]}`
                    : `Color: ${COLOR_ENCODING_LABELS[worksheet.colorEncoding]}`
              }}
            </span>
          </li>
          <li v-if="worksheet.showLabels" class="tb-encoding-row">
            <span class="tb-encoding-glyph" aria-hidden="true">T</span>
            <span>Label: Values</span>
          </li>
          <li v-if="worksheet.sizeByStudents" class="tb-encoding-row">
            <span class="tb-encoding-glyph" aria-hidden="true">◐</span>
            <span>Size: Students</span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
.tb-cards-col {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  min-inline-size: 0;
  color: var(--tb-ink);
  font-family: var(--app-sans);
  font-size: 0.72rem;
}

.tb-card {
  border: 1px solid var(--tb-card-border);
  background: var(--tb-card);
  box-shadow: var(--tb-shadow);
}

.tb-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  padding: 0.35rem 0.5rem;
  border-block-end: 1px solid var(--tb-card-border);
  background: var(--tb-shelf);
}

.tb-card-title {
  margin: 0;
  color: var(--tb-ink);
  font-size: 0.7rem;
  font-weight: 600;
}

.tb-card-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--tb-accent-strong);
  font: inherit;
  font-size: 0.66rem;
  cursor: pointer;
}

.tb-card-body {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.45rem 0.5rem;
}

.tb-card-field {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.tb-sub-label {
  color: var(--tb-muted);
  font-size: 0.62rem;
  font-weight: 600;
  text-transform: uppercase;
}

.tb-card-select {
  inline-size: 100%;
  min-block-size: 1.65rem;
  padding: 0.15rem 0.35rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 3px;
  background: var(--tb-shelf);
  color: var(--tb-ink);
  font: inherit;
  font-size: 0.7rem;
}

.tb-context-opts {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.tb-check-row {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.7rem;
  cursor: pointer;
}

.tb-seg-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.2rem;
}

.tb-seg-btn {
  padding: 0.2rem 0.35rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 3px;
  background: var(--tb-shelf);
  color: var(--tb-ink);
  font: inherit;
  font-size: 0.66rem;
  cursor: pointer;
}

.tb-seg-btn[aria-pressed="true"] {
  border-color: var(--tb-accent);
  background: var(--tb-accent);
  color: var(--tb-on-accent);
  font-weight: 600;
}

.tb-page-controls {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.tb-pill-badge {
  padding: 0.18rem 0.45rem;
  border-radius: 999px;
  background: var(--tb-pill-dimension);
  color: var(--tb-pill-dimension-fg);
  font-size: 0.68rem;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tb-page-buttons {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.25rem;
}

.tb-mini-btn {
  min-block-size: 1.5rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 3px;
  background: var(--tb-shelf);
  color: var(--tb-ink);
  font-size: 0.72rem;
  cursor: pointer;
}

.tb-mini-btn[aria-pressed="true"] {
  border-color: var(--tb-accent);
  background: var(--tb-accent);
  color: var(--tb-on-accent);
}

.tb-filter-pills {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tb-filter-pill {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.25rem;
  padding: 0.15rem 0.25rem 0.15rem 0.45rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 3px;
  background: var(--tb-shelf);
  font-size: 0.68rem;
}

.tb-filter-pill.is-dynamic {
  border-color: var(--tb-accent);
}

.tb-filter-pill-text {
  min-inline-size: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tb-pill-x {
  flex: none;
  inline-size: 1.15rem;
  block-size: 1.15rem;
  padding: 0;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: var(--tb-muted);
  cursor: pointer;
}

@media (hover: hover) {
  .tb-pill-x:hover {
    background: var(--tb-hover);
    color: var(--tb-ink);
  }
}

.tb-card-empty {
  margin: 0;
  color: var(--tb-muted);
  font-size: 0.69rem;
}

.tb-card-action {
  padding: 0.25rem 0.45rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 3px;
  background: var(--tb-shelf);
  color: var(--tb-ink);
  font: inherit;
  font-size: 0.69rem;
  cursor: pointer;
}

@media (hover: hover) {
  .tb-card-action:hover,
  .tb-mini-btn:hover {
    background: var(--tb-hover);
  }
}

.tb-marks-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.25rem;
}

.tb-mark-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.15rem;
  min-block-size: 2.3rem;
  padding: 0.2rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 3px;
  background: var(--tb-shelf);
  color: var(--tb-ink);
  font: inherit;
  font-size: 0.62rem;
  cursor: pointer;
}

.tb-mark-tile.is-active,
.tb-mark-tile[aria-pressed="true"] {
  border-color: var(--tb-accent);
  background: color-mix(in srgb, var(--tb-accent) 14%, var(--tb-card));
}

.tb-mark-glyph {
  font-size: 0.85rem;
  line-height: 1;
}

.tb-encoding-list {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  margin: 0;
  padding: 0.25rem 0 0;
  border-block-start: 1px solid var(--tb-card-border);
  list-style: none;
  color: var(--tb-muted);
  font-size: 0.66rem;
}

.tb-encoding-row {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.tb-encoding-dot {
  color: var(--tb-accent);
}

.tb-encoding-glyph {
  inline-size: 0.75rem;
  text-align: center;
  color: var(--tb-ink);
}
</style>
