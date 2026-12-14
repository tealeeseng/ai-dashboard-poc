<script setup lang="ts">
import { ref } from "vue";
import type { SheetTab, SheetTabsEmits, SheetTabsProps } from "@/lib/worksheet";

const props = defineProps<SheetTabsProps>();
const emit = defineEmits<SheetTabsEmits>();

const tabEls = ref<HTMLButtonElement[]>([]);

function setTabRef(el: unknown, index: number): void {
  if (el instanceof HTMLButtonElement) {
    tabEls.value[index] = el;
  }
}

function glyphFor(kind: SheetTab["kind"]): string {
  if (kind === "datasource") return "⊞";
  if (kind === "dashboard") return "▣";
  return "▭";
}

function onTabKeyDown(index: number, event: KeyboardEvent): void {
  const count = props.tabs.length;
  if (count === 0) return;
  let nextIndex: number | null = null;
  if (event.key === "ArrowRight") nextIndex = (index + 1) % count;
  else if (event.key === "ArrowLeft") nextIndex = (index - 1 + count) % count;
  else if (event.key === "Home") nextIndex = 0;
  else if (event.key === "End") nextIndex = count - 1;
  if (nextIndex === null) return;

  event.preventDefault();
  const nextTab = props.tabs[nextIndex];
  if (!nextTab) return;
  emit("select", nextTab.id);
  tabEls.value[nextIndex]?.focus();
}
</script>

<template>
  <div class="tb-sheet-strip">
    <div class="tb-sheet-tabs" role="tablist" aria-label="Sheets">
      <template v-for="(tab, index) in tabs" :key="tab.id">
        <span
          v-if="index === 1 && tabs[0]?.kind === 'datasource'"
          class="tb-sheet-sep"
          aria-hidden="true"
        />
        <button
          :id="'tab-' + tab.id"
          :ref="(el) => setTabRef(el, index)"
          type="button"
          role="tab"
          :aria-selected="tab.id === activeId"
          :tabindex="tab.id === activeId ? 0 : -1"
          class="tb-sheet-tab"
          :class="{ 'is-datasource': tab.kind === 'datasource' }"
          @click="emit('select', tab.id)"
          @keydown="onTabKeyDown(index, $event)"
        >
          <span class="tb-sheet-glyph" aria-hidden="true">{{
            glyphFor(tab.kind)
          }}</span>
          <span class="tb-sheet-label">{{ tab.label }}</span>
        </button>
      </template>
    </div>

    <button
      type="button"
      class="tb-new-sheet"
      aria-label="New worksheet"
      title="New worksheet"
      @click="emit('new-worksheet')"
    >
      +▭
    </button>
  </div>
</template>

<style scoped>
.tb-sheet-strip {
  display: flex;
  align-items: stretch;
  gap: 0.25rem;
  min-block-size: 2.15rem;
  padding: 0 0.5rem;
  background: var(--tb-shelf);
  font-family: var(--app-sans);
}

.tb-sheet-tabs {
  display: flex;
  align-items: stretch;
  gap: 2px;
  min-inline-size: 0;
  overflow-x: auto;
  scrollbar-width: none;
}

.tb-sheet-sep {
  align-self: center;
  inline-size: 1px;
  block-size: 1.15rem;
  margin-inline: 0.2rem;
  background: var(--tb-card-border);
}

.tb-sheet-tab {
  position: relative;
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0.35rem;
  margin: 0;
  padding: 0.35rem 0.75rem;
  border: 1px solid transparent;
  border-top: 0;
  border-bottom: 0;
  border-radius: 0 0 4px 4px;
  background: transparent;
  color: var(--tb-muted);
  font-family: var(--app-sans);
  font-size: 0.76rem;
  line-height: 1.3;
  white-space: nowrap;
  cursor: pointer;
}

@media (hover: hover) {
  .tb-sheet-tab:hover {
    background: var(--tb-hover);
    color: var(--tb-ink);
  }
}

.tb-sheet-tab[aria-selected="true"] {
  border-inline-color: var(--tb-card-border);
  background: var(--tb-card);
  color: var(--tb-ink);
}

.tb-sheet-tab[aria-selected="true"]::after {
  content: "";
  position: absolute;
  inset: 0 0 auto;
  border-block-start: 2px solid var(--tb-accent);
}

.tb-sheet-tab.is-datasource[aria-selected="true"]::after {
  border-block-start-color: var(--tb-pill-measure);
}

.tb-sheet-glyph {
  font-size: 0.85em;
  line-height: 1;
}

.tb-new-sheet {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  align-self: center;
  min-inline-size: 1.75rem;
  min-block-size: 1.5rem;
  padding-inline: 0.4rem;
  border: 1px solid transparent;
  border-radius: 3px;
  background: transparent;
  color: var(--tb-muted);
  font-family: var(--app-sans);
  font-size: 0.74rem;
  cursor: pointer;
}

@media (hover: hover) {
  .tb-new-sheet:hover {
    border-color: var(--tb-card-border);
    background: var(--tb-card);
    color: var(--tb-ink);
  }
}

.tb-sheet-tab:focus-visible,
.tb-new-sheet:focus-visible {
  outline: 2px solid var(--tb-accent-strong);
  outline-offset: -2px;
}
</style>
