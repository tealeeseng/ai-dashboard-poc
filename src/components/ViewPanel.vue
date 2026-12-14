<script setup lang="ts">
defineProps<{
  kicker: string;
  title: string;
  description: string;
  summary: string;
}>();
</script>

<template>
  <article class="view-panel">
    <header class="panel-head">
      <p class="panel-kicker">{{ kicker }}</p>
      <h3>{{ title }}</h3>
      <p class="panel-copy">{{ description }}</p>
    </header>
    <div class="panel-plot" role="img" :aria-label="summary">
      <slot />
    </div>
  </article>
</template>
