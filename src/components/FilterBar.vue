<script setup lang="ts">
import { computed } from "vue";
import {
  DEFAULT_FILTERS,
  FILTER_OPTIONS,
  type FilterKey,
  type Filters,
} from "@/lib/dashboard";
import { formatNumber } from "@/lib/format";

const props = defineProps<{
  filters: Filters;
  studentCount: number | null;
  pending: boolean;
}>();

const emit = defineEmits<{
  change: [patch: Partial<Filters>];
  reset: [];
}>();

const isDefault = computed(() =>
  (Object.keys(DEFAULT_FILTERS) as FilterKey[]).every(
    (key) => props.filters[key] === DEFAULT_FILTERS[key],
  ),
);

function onFilterChange(key: FilterKey, event: Event): void {
  const value = (event.target as HTMLSelectElement).value;
  emit("change", { [key]: value } as Partial<Filters>);
}
</script>

<template>
  <section class="filters" aria-labelledby="filters-title" :aria-busy="pending">
    <h2 id="filters-title" class="visually-hidden">Filters</h2>

    <div class="filter-field">
      <label for="filter-school">School</label>
      <select
        id="filter-school"
        :value="filters.school"
        @change="onFilterChange('school', $event)"
      >
        <option
          v-for="option in FILTER_OPTIONS.school"
          :key="option.value"
          :value="option.value"
        >
          {{ option.label }}
        </option>
      </select>
    </div>

    <div class="filter-field">
      <label for="filter-sex">Sex</label>
      <select
        id="filter-sex"
        :value="filters.sex"
        @change="onFilterChange('sex', $event)"
      >
        <option
          v-for="option in FILTER_OPTIONS.sex"
          :key="option.value"
          :value="option.value"
        >
          {{ option.label }}
        </option>
      </select>
    </div>

    <div class="filter-field">
      <label for="filter-support">Support</label>
      <select
        id="filter-support"
        :value="filters.support"
        @change="onFilterChange('support', $event)"
      >
        <option
          v-for="option in FILTER_OPTIONS.support"
          :key="option.value"
          :value="option.value"
        >
          {{ option.label }}
        </option>
      </select>
    </div>

    <button
      type="button"
      class="reset-button"
      :disabled="isDefault"
      @click="emit('reset')"
    >
      Reset filters
    </button>

    <p
      v-if="studentCount !== null"
      class="filter-status"
      role="status"
      aria-live="polite"
    >
      Showing {{ formatNumber(studentCount) }} students
    </p>
    <p v-else-if="pending" class="filter-status" aria-hidden="true">
      Loading cohort…
    </p>
  </section>
</template>
