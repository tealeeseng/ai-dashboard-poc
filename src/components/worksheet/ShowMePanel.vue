<script setup lang="ts">
import { computed, ref, useId, watch } from "vue";
import {
  MARK_TYPES,
  MARK_TYPE_META,
  type MarkType,
  type ShowMeEmits,
  type ShowMeProps,
} from "@/lib/worksheet";

const props = defineProps<ShowMeProps>();
const emit = defineEmits<ShowMeEmits>();

const popoverId = useId();
const triggerEl = ref<HTMLButtonElement | null>(null);
const popoverEl = ref<HTMLElement | null>(null);
const open = ref(false);
const fallbackCoords = ref<{ top: string; left: string } | null>(null);

const supportsAnchor = computed(
  () =>
    typeof CSS !== "undefined" &&
    CSS.supports("position-area", "block-end"),
);

function positionFallback(): void {
  if (supportsAnchor.value || !triggerEl.value || !popoverEl.value) return;
  const rect = triggerEl.value.getBoundingClientRect();
  const panelWidth = popoverEl.value.offsetWidth || 460;
  const panelHeight = popoverEl.value.offsetHeight || 380;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  let left = rect.right - panelWidth;
  left = Math.max(8, Math.min(left, viewportWidth - panelWidth - 8));

  let top = rect.bottom + 6;
  if (top + panelHeight > viewportHeight - 8) {
    top = Math.max(8, rect.top - panelHeight - 6);
  }

  fallbackCoords.value = { top: `${top}px`, left: `${left}px` };
}

function onToggle(event: Event): void {
  const toggleEvent = event as ToggleEvent;
  open.value = toggleEvent.newState === "open";
  if (open.value) {
    positionFallback();
  }
}

function choose(type: MarkType): void {
  if (props.disabled) return;
  emit("update:markType", type);
  popoverEl.value?.hidePopover();
  triggerEl.value?.focus();
}

watch(
  () => props.disabled,
  (disabled) => {
    if (disabled && open.value) {
      popoverEl.value?.hidePopover();
    }
  },
);
</script>

<template>
  <div class="tb-showme">
    <button
      ref="triggerEl"
      type="button"
      class="tb-showme-trigger"
      :popovertarget="popoverId"
      :aria-expanded="open"
      :disabled="disabled"
    >
      <span class="tb-showme-glyph" aria-hidden="true">▣</span>
      <span>Show Me</span>
    </button>

    <div
      :id="popoverId"
      ref="popoverEl"
      popover="auto"
      class="tb-showme-popover"
      :style="supportsAnchor ? undefined : fallbackCoords ?? undefined"
      role="group"
      aria-label="Chart mark types"
      @toggle="onToggle"
    >
      <header class="tb-showme-head">
        <span class="tb-showme-title">Show Me</span>
        <span class="tb-showme-sub">13 dynamic chart geometries</span>
      </header>

      <div class="tb-showme-grid">
        <button
          v-for="type in MARK_TYPES"
          :key="type"
          type="button"
          class="tb-showme-card"
          :aria-pressed="type === markType"
          @click="choose(type)"
        >
          <svg
            class="tb-showme-thumb"
            viewBox="0 0 40 28"
            aria-hidden="true"
            focusable="false"
          >
            <template v-if="type === 'automatic'">
              <rect x="4" y="14" width="6" height="10" fill="currentColor" opacity="0.85" />
              <rect x="13" y="8" width="6" height="16" fill="currentColor" opacity="0.85" />
              <rect x="22" y="11" width="6" height="13" fill="currentColor" opacity="0.55" />
              <polyline points="6,9 16,4 26,8 35,3" fill="none" stroke="currentColor" stroke-width="1.8" />
            </template>
            <template v-else-if="type === 'bar'">
              <rect x="4" y="13" width="6" height="11" fill="currentColor" />
              <rect x="13" y="6" width="6" height="18" fill="currentColor" />
              <rect x="22" y="10" width="6" height="14" fill="currentColor" />
              <rect x="31" y="16" width="5" height="8" fill="currentColor" opacity="0.7" />
            </template>
            <template v-else-if="type === 'stacked-bar'">
              <rect x="5" y="15" width="7" height="9" fill="currentColor" />
              <rect x="5" y="9" width="7" height="5" fill="currentColor" opacity="0.5" />
              <rect x="16" y="12" width="7" height="12" fill="currentColor" />
              <rect x="16" y="5" width="7" height="6" fill="currentColor" opacity="0.5" />
              <rect x="27" y="16" width="7" height="8" fill="currentColor" />
              <rect x="27" y="10" width="7" height="5" fill="currentColor" opacity="0.5" />
            </template>
            <template v-else-if="type === 'line'">
              <polyline points="4,20 15,12 25,15 36,6" fill="none" stroke="currentColor" stroke-width="2" />
              <circle cx="4" cy="20" r="2" fill="currentColor" />
              <circle cx="15" cy="12" r="2" fill="currentColor" />
              <circle cx="25" cy="15" r="2" fill="currentColor" />
              <circle cx="36" cy="6" r="2" fill="currentColor" />
            </template>
            <template v-else-if="type === 'area'">
              <polygon points="4,24 4,18 15,11 26,14 36,6 36,24" fill="currentColor" opacity="0.35" />
              <polyline points="4,18 15,11 26,14 36,6" fill="none" stroke="currentColor" stroke-width="1.8" />
            </template>
            <template v-else-if="type === 'scatter'">
              <circle cx="9" cy="19" r="3" fill="currentColor" opacity="0.85" />
              <circle cx="18" cy="12" r="4" fill="currentColor" opacity="0.85" />
              <circle cx="29" cy="15" r="3" fill="currentColor" opacity="0.65" />
              <circle cx="27" cy="7" r="2.5" fill="currentColor" opacity="0.65" />
              <line x1="6" y1="21" x2="34" y2="7" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 2" />
            </template>
            <template v-else-if="type === 'pie'">
              <circle cx="20" cy="14" r="10" fill="currentColor" opacity="0.25" />
              <path d="M20,14 L20,4 A10,10 0 0,1 29,18 Z" fill="currentColor" />
              <path d="M20,14 L29,18 A10,10 0 0,1 13,21 Z" fill="currentColor" opacity="0.6" />
            </template>
            <template v-else-if="type === 'heatmap'">
              <rect x="4" y="5" width="9" height="8" fill="currentColor" opacity="0.3" />
              <rect x="15" y="5" width="9" height="8" fill="currentColor" opacity="0.85" />
              <rect x="26" y="5" width="9" height="8" fill="currentColor" opacity="0.55" />
              <rect x="4" y="15" width="9" height="8" fill="currentColor" opacity="0.9" />
              <rect x="15" y="15" width="9" height="8" fill="currentColor" opacity="0.45" />
              <rect x="26" y="15" width="9" height="8" fill="currentColor" opacity="0.7" />
            </template>
            <template v-else-if="type === 'treemap'">
              <rect x="4" y="4" width="18" height="20" fill="currentColor" opacity="0.9" />
              <rect x="24" y="4" width="12" height="11" fill="currentColor" opacity="0.6" />
              <rect x="24" y="17" width="12" height="7" fill="currentColor" opacity="0.4" />
            </template>
            <template v-else-if="type === 'histogram'">
              <rect x="4" y="18" width="6" height="6" fill="currentColor" opacity="0.55" />
              <rect x="11" y="11" width="6" height="13" fill="currentColor" opacity="0.8" />
              <rect x="18" y="6" width="6" height="18" fill="currentColor" />
              <rect x="25" y="13" width="6" height="11" fill="currentColor" opacity="0.8" />
              <rect x="32" y="20" width="4" height="4" fill="currentColor" opacity="0.5" />
            </template>
            <template v-else-if="type === 'boxplot'">
              <line x1="12" y1="5" x2="12" y2="23" stroke="currentColor" stroke-width="1.5" />
              <rect x="8" y="10" width="8" height="8" fill="currentColor" opacity="0.65" stroke="currentColor" stroke-width="1.2" />
              <line x1="28" y1="7" x2="28" y2="22" stroke="currentColor" stroke-width="1.5" />
              <rect x="24" y="11" width="8" height="7" fill="currentColor" opacity="0.65" stroke="currentColor" stroke-width="1.2" />
            </template>
            <template v-else-if="type === 'lollipop'">
              <line x1="9" y1="24" x2="9" y2="12" stroke="currentColor" stroke-width="1.8" />
              <circle cx="9" cy="11" r="3" fill="currentColor" />
              <line x1="20" y1="24" x2="20" y2="7" stroke="currentColor" stroke-width="1.8" />
              <circle cx="20" cy="6" r="3" fill="currentColor" />
              <line x1="31" y1="24" x2="31" y2="15" stroke="currentColor" stroke-width="1.8" />
              <circle cx="31" cy="14" r="3" fill="currentColor" />
            </template>
            <template v-else>
              <rect x="4" y="5" width="32" height="5" fill="currentColor" opacity="0.25" />
              <rect x="4" y="12" width="14" height="4" fill="currentColor" opacity="0.7" />
              <rect x="21" y="12" width="15" height="4" fill="currentColor" opacity="0.45" />
              <rect x="4" y="19" width="14" height="4" fill="currentColor" opacity="0.5" />
              <rect x="21" y="19" width="15" height="4" fill="currentColor" opacity="0.85" />
            </template>
          </svg>
          <span class="tb-showme-card-meta">
            <span class="tb-showme-card-name">{{ MARK_TYPE_META[type].title }}</span>
            <span class="tb-showme-card-hint">{{ MARK_TYPE_META[type].hint }}</span>
          </span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tb-showme {
  position: relative;
  display: inline-flex;
}

.tb-showme-trigger {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-block-size: 1.625rem;
  padding: 0 0.55rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 3px;
  background: var(--tb-card);
  color: var(--tb-ink);
  font-family: var(--app-sans);
  font-size: 0.74rem;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
}

.tb-showme-glyph {
  color: var(--tb-accent);
}

@media (hover: hover) {
  .tb-showme-trigger:hover:not(:disabled) {
    background: var(--tb-hover);
  }
}

.tb-showme-trigger[aria-expanded="true"] {
  border-color: var(--tb-accent-strong);
  background: var(--tb-accent);
  color: var(--tb-on-accent);
}

.tb-showme-trigger[aria-expanded="true"] .tb-showme-glyph {
  color: var(--tb-on-accent);
}

.tb-showme-trigger:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.tb-showme-popover {
  inline-size: min(33rem, calc(100vw - 1rem));
  max-block-size: calc(100dvh - 4rem);
  overflow-y: auto;
  padding: 0.65rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 4px;
  background: var(--tb-card);
  color: var(--tb-ink);
  box-shadow: 0 10px 28px rgb(0 0 0 / 0.18);
}

@supports (position-area: block-end) {
  .tb-showme-popover {
    inset: auto;
    margin: 4px 0 0;
    position-area: block-end span-inline-start;
    position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
  }
}

@supports not (position-area: block-end) {
  .tb-showme-popover {
    position: fixed;
    inset: auto;
    margin: 0;
  }
}

.tb-showme-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  padding-block-end: 0.45rem;
  margin-block-end: 0.5rem;
  border-block-end: 1px solid var(--tb-card-border);
}

.tb-showme-title {
  font-size: 0.8rem;
  font-weight: 600;
}

.tb-showme-sub {
  color: var(--tb-muted);
  font-size: 0.68rem;
}

.tb-showme-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.35rem;
}

@media (max-width: 560px) {
  .tb-showme-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.tb-showme-card {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.35rem;
  padding: 0.4rem;
  border: 1px solid transparent;
  border-radius: 3px;
  background: var(--tb-shelf);
  color: var(--tb-ink);
  text-align: start;
  cursor: pointer;
}

@media (hover: hover) {
  .tb-showme-card:hover {
    border-color: var(--tb-card-border);
    background: var(--tb-hover);
  }
}

.tb-showme-card[aria-pressed="true"] {
  border-color: var(--tb-accent);
  background: color-mix(in srgb, var(--tb-accent) 14%, var(--tb-card));
}

.tb-showme-thumb {
  inline-size: 100%;
  block-size: 2rem;
  padding: 2px;
  border: 1px solid var(--tb-card-border);
  border-radius: 2px;
  background: var(--tb-card);
  color: var(--tb-accent);
}

.tb-showme-card-meta {
  display: flex;
  flex-direction: column;
  gap: 0.08rem;
  min-inline-size: 0;
}

.tb-showme-card-name {
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 1.15;
}

.tb-showme-card-hint {
  color: var(--tb-muted);
  font-size: 0.63rem;
  line-height: 1.15;
}

.tb-showme-trigger:focus-visible,
.tb-showme-card:focus-visible {
  outline: 2px solid var(--tb-accent-strong);
  outline-offset: 2px;
}
</style>
