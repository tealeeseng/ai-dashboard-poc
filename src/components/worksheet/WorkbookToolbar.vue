<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import {
  FIT_MODE_LABELS,
  fitModeSchema,
  type FitMode,
  type SortOrder,
  type ToolbarEmits,
  type ToolbarProps,
} from "@/lib/worksheet";

const props = defineProps<ToolbarProps>();
const emit = defineEmits<ToolbarEmits>();

const toolbarEl = ref<HTMLElement | null>(null);
const fitModes = fitModeSchema.options;

function onFitChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value as FitMode;
  emit("set-fit", value);
}

function toggleSort(order: Exclude<SortOrder, "none">): void {
  if (!props.isWorksheet) return;
  emit("set-sort", props.sort === order ? "none" : order);
}

function onUndo(): void {
  if (!props.canUndo || !props.isWorksheet) return;
  emit("undo");
}

function onRedo(): void {
  if (!props.canRedo || !props.isWorksheet) return;
  emit("redo");
}

function onRefresh(): void {
  if (props.pending) return;
  emit("refresh");
}

function onClearSheet(): void {
  if (!props.isWorksheet) return;
  emit("clear-sheet");
}

function onSwap(): void {
  if (!props.isWorksheet) return;
  emit("swap");
}

function onToggleLabels(): void {
  if (!props.isWorksheet) return;
  emit("toggle-labels");
}

function toolbarControls(): HTMLElement[] {
  if (!toolbarEl.value) return [];
  return Array.from(
    toolbarEl.value.querySelectorAll<HTMLElement>("button, select"),
  );
}

function onFocusIn(event: FocusEvent): void {
  if ("focusGroup" in HTMLElement.prototype) return;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const items = toolbarControls();
  if (!items.includes(target)) return;
  for (const item of items) {
    item.tabIndex = item === target ? 0 : -1;
  }
}

function onKeyDown(event: KeyboardEvent): void {
  if ("focusGroup" in HTMLElement.prototype) return;
  const bar = toolbarEl.value;
  if (!bar) return;
  const items = toolbarControls();
  if (items.length === 0) return;

  const rtl = getComputedStyle(bar).direction === "rtl";
  const step =
    event.key === "ArrowRight"
      ? rtl
        ? -1
        : 1
      : event.key === "ArrowLeft"
        ? rtl
          ? 1
          : -1
        : null;

  if (step === null && event.key !== "Home" && event.key !== "End") return;
  const current = items.indexOf(document.activeElement as HTMLElement);
  if (current < 0) return;

  // Allow Left/Right inside native <select> unless moving between controls
  if (
    document.activeElement instanceof HTMLSelectElement &&
    (event.key === "ArrowUp" || event.key === "ArrowDown")
  ) {
    return;
  }

  event.preventDefault();
  const nextIndex =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? items.length - 1
        : (current + (step ?? 0) + items.length) % items.length;
  items[nextIndex]?.focus();
}

onMounted(() => {
  if ("focusGroup" in HTMLElement.prototype) return;
  const items = toolbarControls();
  items.forEach((item, index) => {
    item.tabIndex = index === 0 ? 0 : -1;
  });
  toolbarEl.value?.addEventListener("focusin", onFocusIn);
  toolbarEl.value?.addEventListener("keydown", onKeyDown);
});

onBeforeUnmount(() => {
  toolbarEl.value?.removeEventListener("focusin", onFocusIn);
  toolbarEl.value?.removeEventListener("keydown", onKeyDown);
});
</script>

<template>
  <div
    ref="toolbarEl"
    class="tb-toolbar"
    role="toolbar"
    aria-label="Worksheet toolbar"
    v-bind="{ focusgroup: 'toolbar wrap' } as Record<string, string>"
  >
    <div class="tb-group" role="group" aria-label="History">
      <button
        type="button"
        class="tb-button tb-icon-btn"
        aria-label="Undo"
        title="Undo (Ctrl+Z)"
        :aria-disabled="!canUndo || !isWorksheet ? 'true' : undefined"
        @click="onUndo"
      >
        ↶
      </button>
      <button
        type="button"
        class="tb-button tb-icon-btn"
        aria-label="Redo"
        title="Redo (Ctrl+Shift+Z)"
        :aria-disabled="!canRedo || !isWorksheet ? 'true' : undefined"
        @click="onRedo"
      >
        ↷
      </button>
    </div>

    <span class="tb-divider" role="separator" aria-orientation="vertical" />

    <div class="tb-group" role="group" aria-label="Data">
      <button
        type="button"
        class="tb-button"
        :aria-disabled="pending ? 'true' : undefined"
        title="Refresh data from Postgres"
        @click="onRefresh"
      >
        ↻ Refresh
      </button>
      <button
        type="button"
        class="tb-button"
        :aria-disabled="!isWorksheet ? 'true' : undefined"
        title="Clear worksheet to empty state"
        @click="onClearSheet"
      >
        Clear
      </button>
    </div>

    <span class="tb-divider" role="separator" aria-orientation="vertical" />

    <div class="tb-group" role="group" aria-label="Sheets">
      <button
        type="button"
        class="tb-button"
        title="Create a new worksheet"
        @click="emit('new-worksheet')"
      >
        +▭ New Sheet
      </button>
    </div>

    <span class="tb-divider" role="separator" aria-orientation="vertical" />

    <div class="tb-group" role="group" aria-label="Shelves and sort">
      <button
        type="button"
        class="tb-button tb-toggle"
        :aria-pressed="swapped"
        :aria-disabled="!isWorksheet ? 'true' : undefined"
        title="Swap Rows and Columns"
        @click="onSwap"
      >
        ⇄ Swap
      </button>
      <button
        type="button"
        class="tb-button tb-toggle"
        :aria-pressed="sort === 'desc'"
        :aria-disabled="!isWorksheet ? 'true' : undefined"
        title="Sort descending by measure"
        @click="toggleSort('desc')"
      >
        ⇕ Desc
      </button>
      <button
        type="button"
        class="tb-button tb-toggle"
        :aria-pressed="sort === 'asc'"
        :aria-disabled="!isWorksheet ? 'true' : undefined"
        title="Sort ascending by measure"
        @click="toggleSort('asc')"
      >
        ⇅ Asc
      </button>
    </div>

    <span class="tb-divider" role="separator" aria-orientation="vertical" />

    <div class="tb-group" role="group" aria-label="View options">
      <button
        type="button"
        class="tb-button tb-toggle"
        :aria-pressed="showLabels"
        :aria-disabled="!isWorksheet ? 'true' : undefined"
        title="Show Mark Labels"
        @click="onToggleLabels"
      >
        T Labels
      </button>

      <label class="tb-fit-label">
        <span class="visually-hidden">Fit view</span>
        <select
          class="tb-select"
          :value="fit"
          :disabled="!isWorksheet"
          aria-label="Fit view"
          @change="onFitChange"
        >
          <option v-for="mode in fitModes" :key="mode" :value="mode">
            {{ FIT_MODE_LABELS[mode] }}
          </option>
        </select>
      </label>

      <button
        type="button"
        class="tb-button tb-toggle"
        :aria-pressed="showDataPane"
        title="Toggle Data & Analytics sidebar"
        @click="emit('toggle-data-pane')"
      >
        Side Bar
      </button>

      <button
        type="button"
        class="tb-button tb-toggle"
        :aria-pressed="presentation"
        title="Toggle Presentation Mode"
        @click="emit('toggle-presentation')"
      >
        ⛶ Present
      </button>
    </div>

    <div class="tb-toolbar-end" role="group" aria-label="Panels and Show Me">
      <button
        type="button"
        class="tb-button tb-toggle"
        :aria-pressed="showRightPanel"
        title="Toggle Conversation and Cards panel"
        @click="emit('toggle-right-panel')"
      >
        Conversation
      </button>
      <slot name="end" />
    </div>
  </div>
</template>

<style scoped>
.tb-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
  padding: 0.25rem 0.5rem;
  border-block-end: 1px solid var(--tb-card-border);
  background: var(--tb-shelf);
  color: var(--tb-ink);
  font-family: var(--app-sans);
  font-size: 0.74rem;
  line-height: 1;
}

.tb-group,
.tb-toolbar-end {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
}

.tb-toolbar-end {
  margin-inline-start: auto;
}

.tb-button,
.tb-select {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-inline-size: 1.625rem;
  min-block-size: 1.625rem;
  padding-inline: 0.5rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 3px;
  background: var(--tb-card);
  color: var(--tb-ink);
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}

.tb-icon-btn {
  padding-inline: 0.4rem;
  font-size: 0.85rem;
}

.tb-select {
  padding-inline: 0.4rem;
}

@media (hover: hover) {
  .tb-button:hover:not([aria-disabled="true"]),
  .tb-select:hover:not(:disabled) {
    background: var(--tb-hover);
  }
}

.tb-button[aria-disabled="true"],
.tb-select:disabled {
  border-color: var(--tb-card-border);
  background: transparent;
  color: var(--tb-muted);
  opacity: 0.55;
  cursor: default;
}

.tb-button:focus-visible,
.tb-select:focus-visible {
  outline: 2px solid var(--tb-accent-strong);
  outline-offset: 2px;
}

.tb-button.tb-toggle[aria-pressed="true"] {
  border-color: var(--tb-accent-strong);
  background: var(--tb-accent);
  color: var(--tb-on-accent);
}

@media (hover: hover) {
  .tb-button.tb-toggle[aria-pressed="true"]:hover:not([aria-disabled="true"]) {
    border-color: var(--tb-accent-strong);
    background: var(--tb-accent-strong);
  }
}

.tb-divider {
  flex: none;
  inline-size: 1px;
  block-size: 1.2rem;
  margin-inline: 0.15rem;
  border-inline-start: 1px solid var(--tb-card-border);
}

@media (pointer: coarse) {
  .tb-button,
  .tb-select {
    min-inline-size: 2.25rem;
    min-block-size: 2.25rem;
  }
}
</style>
