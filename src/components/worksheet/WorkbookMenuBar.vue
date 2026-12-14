<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from "vue";
import type {
  MenuBarEmits,
  MenuBarProps,
  MenuDefinition,
} from "@/lib/worksheet";

const props = defineProps<MenuBarProps>();
const emit = defineEmits<MenuBarEmits>();

const idPrefix = useId();
const rootEl = ref<HTMLElement | null>(null);
const triggerEls = ref<HTMLButtonElement[]>([]);
const dropdownEl = ref<HTMLUListElement | null>(null);
const openIndex = ref<number | null>(null);
const activeTriggerIndex = ref(0);

const visibleMenus = computed(() =>
  props.menus.filter((menu) => menu.commands.length > 0),
);

const openMenu = computed(() => {
  const index = openIndex.value;
  return index === null ? null : (visibleMenus.value[index] ?? null);
});

function setTriggerRef(el: unknown, index: number): void {
  if (el instanceof HTMLButtonElement) {
    triggerEls.value[index] = el;
  }
}

function focusTrigger(index: number): void {
  activeTriggerIndex.value = index;
  triggerEls.value[index]?.focus();
}

function toggleMenu(index: number, menu: MenuDefinition): void {
  activeTriggerIndex.value = index;
  if (openMenu.value === menu) {
    closeMenu();
    return;
  }
  openIndex.value = index;
}

function closeMenu(): void {
  openIndex.value = null;
}

function closeAndFocusTrigger(): void {
  const index = openIndex.value ?? activeTriggerIndex.value;
  closeMenu();
  focusTrigger(index);
}

function selectCommand(id: string): void {
  emit("command", id);
  closeAndFocusTrigger();
}

function menuItemButtons(): HTMLButtonElement[] {
  if (!dropdownEl.value) return [];
  return Array.from(
    dropdownEl.value.querySelectorAll<HTMLButtonElement>(
      "button.tb-item:not(:disabled)",
    ),
  );
}

async function openAndFocusItem(
  menuIndex: number,
  position: "first" | "last",
): Promise<void> {
  activeTriggerIndex.value = menuIndex;
  openIndex.value = menuIndex;
  await nextTick();
  const items = menuItemButtons();
  const target = position === "last" ? items[items.length - 1] : items[0];
  target?.focus();
}

function moveTrigger(fromIndex: number, delta: number): void {
  const count = visibleMenus.value.length;
  if (count === 0) return;
  const nextIndex = (fromIndex + delta + count) % count;
  const wasOpen = openIndex.value !== null;
  activeTriggerIndex.value = nextIndex;
  if (wasOpen) {
    openIndex.value = nextIndex;
  }
  triggerEls.value[nextIndex]?.focus();
}

function onTriggerHover(index: number): void {
  if (openIndex.value === null || openIndex.value === index) return;
  activeTriggerIndex.value = index;
  openIndex.value = index;
  triggerEls.value[index]?.focus();
}

function onTriggerKeyDown(index: number, event: KeyboardEvent): void {
  switch (event.key) {
    case "ArrowRight":
      event.preventDefault();
      moveTrigger(index, 1);
      break;
    case "ArrowLeft":
      event.preventDefault();
      moveTrigger(index, -1);
      break;
    case "ArrowDown":
    case "Home":
      event.preventDefault();
      void openAndFocusItem(index, "first");
      break;
    case "End":
      event.preventDefault();
      void openAndFocusItem(index, "last");
      break;
    case "Escape":
      if (openIndex.value !== null) {
        event.preventDefault();
        closeAndFocusTrigger();
      }
      break;
  }
}

function onMenuKeyDown(event: KeyboardEvent): void {
  const items = menuItemButtons();
  const current = items.indexOf(document.activeElement as HTMLButtonElement);
  switch (event.key) {
    case "ArrowDown": {
      event.preventDefault();
      if (items.length === 0) return;
      items[(current + 1) % items.length]?.focus();
      break;
    }
    case "ArrowUp": {
      event.preventDefault();
      if (items.length === 0) return;
      items[(current - 1 + items.length) % items.length]?.focus();
      break;
    }
    case "Home":
      event.preventDefault();
      items[0]?.focus();
      break;
    case "End":
      event.preventDefault();
      items[items.length - 1]?.focus();
      break;
    case "ArrowRight": {
      event.preventDefault();
      const idx = openIndex.value ?? activeTriggerIndex.value;
      moveTrigger(idx, 1);
      break;
    }
    case "ArrowLeft": {
      event.preventDefault();
      const idx = openIndex.value ?? activeTriggerIndex.value;
      moveTrigger(idx, -1);
      break;
    }
    case "Escape":
      event.preventDefault();
      event.stopPropagation();
      closeAndFocusTrigger();
      break;
    case "Tab":
      closeMenu();
      break;
  }
}

function onPointerDown(event: PointerEvent): void {
  if (openMenu.value === null) return;
  const root = rootEl.value;
  const target = event.target;
  if (root !== null && target instanceof Node && root.contains(target)) return;
  closeMenu();
}

onMounted(() => {
  document.addEventListener("pointerdown", onPointerDown);
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onPointerDown);
});
</script>

<template>
  <div
    ref="rootEl"
    class="tb-menubar"
    role="menubar"
    aria-label="Worksheet menu"
  >
    <div
      v-for="(menu, index) in visibleMenus"
      :key="menu.label"
      class="tb-menu"
      role="none"
    >
      <button
        :id="`${idPrefix}-trigger-${index}`"
        :ref="(el) => setTriggerRef(el, index)"
        type="button"
        role="menuitem"
        class="tb-trigger"
        aria-haspopup="menu"
        :aria-expanded="openMenu === menu"
        :tabindex="index === activeTriggerIndex ? 0 : -1"
        @click="toggleMenu(index, menu)"
        @pointerenter="onTriggerHover(index)"
        @keydown="onTriggerKeyDown(index, $event)"
      >
        {{ menu.label }}
      </button>

      <ul
        v-if="openMenu === menu"
        :id="`${idPrefix}-menu-${index}`"
        ref="dropdownEl"
        class="tb-dropdown"
        role="menu"
        :aria-labelledby="`${idPrefix}-trigger-${index}`"
        @keydown="onMenuKeyDown"
      >
        <template v-for="command in menu.commands" :key="command.id">
          <li
            v-if="command.separatorBefore"
            class="tb-separator"
            role="separator"
          />
          <li role="none">
            <button
              type="button"
              class="tb-item"
              :role="
                command.checked === undefined ? 'menuitem' : 'menuitemcheckbox'
              "
              :aria-checked="command.checked"
              :disabled="command.disabled"
              @click="selectCommand(command.id)"
            >
              <span
                v-if="command.checked !== undefined"
                class="tb-check"
                aria-hidden="true"
              >{{ command.checked ? "✓" : "" }}</span>
              {{ command.label }}
            </button>
          </li>
        </template>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.tb-menubar {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0;
  min-block-size: 1.75rem;
  padding-inline: 0.25rem;
  border-block-end: 1px solid var(--tb-card-border);
  background: var(--tb-shelf);
  color: var(--tb-ink);
  font-family: var(--app-sans);
  font-size: 0.75rem;
  line-height: 1;
}

.tb-menu {
  position: relative;
}

.tb-trigger {
  display: inline-flex;
  align-items: center;
  block-size: 1.75rem;
  padding-inline: 0.625rem;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

@media (hover: hover) {
  .tb-trigger:hover {
    background: var(--tb-hover);
  }
}

.tb-trigger[aria-expanded="true"] {
  background: var(--tb-card);
  box-shadow: inset 0 -2px 0 var(--tb-accent);
}

.tb-trigger:focus-visible {
  outline: 2px solid var(--tb-accent-strong);
  outline-offset: -2px;
}

.tb-dropdown {
  position: absolute;
  z-index: 30;
  inset-block-start: 100%;
  inset-inline-start: 0;
  min-inline-size: 13.5rem;
  margin: 0;
  padding: 0.25rem;
  border: 1px solid var(--tb-card-border);
  border-radius: 4px;
  background: var(--tb-card);
  box-shadow: var(--tb-shadow);
  list-style: none;
}

.tb-item {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  inline-size: 100%;
  padding: 0.35rem 0.5rem;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: var(--tb-ink);
  font: inherit;
  text-align: start;
  white-space: nowrap;
  cursor: pointer;
}

@media (hover: hover) {
  .tb-item:hover:not(:disabled) {
    background: var(--tb-hover);
  }
}

.tb-item:disabled {
  color: var(--tb-muted);
  cursor: default;
}

.tb-item:focus-visible {
  outline: 2px solid var(--tb-accent-strong);
  outline-offset: -2px;
}

.tb-check {
  flex: none;
  inline-size: 0.875rem;
  color: var(--tb-accent-strong);
  text-align: center;
}

.tb-separator {
  block-size: 0;
  margin: 0.25rem 0;
  border-block-start: 1px solid var(--tb-card-border);
}
</style>
