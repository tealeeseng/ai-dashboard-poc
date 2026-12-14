<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, RouterView, useRoute } from "vue-router";

const route = useRoute();
const isWorkbookShell = computed(() => route.name === "ask");
</script>

<template>
  <a class="skip-link" href="#main">Skip to content</a>

  <div class="app-shell" :class="{ 'is-workbook-shell': isWorkbookShell }">
    <header class="site-header">
      <RouterLink class="brand" to="/">UCI maths · data lab</RouterLink>

      <nav class="site-nav" aria-label="Primary">
        <RouterLink to="/">Dashboard</RouterLink>
        <RouterLink to="/ask">Ask the data</RouterLink>
      </nav>

      <p class="source-pill">
        <span class="status-dot" aria-hidden="true" />
        Live from Postgres
      </p>
    </header>

    <main id="main">
      <RouterView />
    </main>

    <footer class="app-footer">
      <p>
        Dataset: UCI Student Performance (mathematics), 397 rows in Postgres.
      </p>
      <p>Aggregates computed server-side. No raw SQL reaches the model.</p>
    </footer>
  </div>
</template>
