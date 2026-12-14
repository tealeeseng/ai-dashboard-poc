<script setup lang="ts">
import { RouterLink } from "vue-router";
import Dashboard from "@/components/Dashboard.vue";

const datasetFacts = [
  { label: "Variables", value: "33" },
  { label: "Grade scale", value: "0–20" },
  { label: "Pass mark", value: "10" },
  { label: "Engine", value: "Postgres live" },
];
</script>

<template>
  <header class="app-header">
    <div class="header-top">
      <div class="header-copy">
        <p class="eyebrow">UCI student performance · mathematics</p>
        <h1>Grades, <br />in motion.</h1>
        <p class="lede">
          Filter the cohort and explore 23 dimensions. The copilot has its own
          live page.
        </p>
      </div>
      <div class="header-side">
        <RouterLink class="header-cta" to="/ask">Ask the data →</RouterLink>
        <p class="header-note">Postgres → Node → Vue</p>
      </div>
    </div>

    <dl class="dataset-strip">
      <div v-for="fact in datasetFacts" :key="fact.label">
        <dt>{{ fact.label }}</dt>
        <dd>{{ fact.value }}</dd>
      </div>
    </dl>
  </header>

  <Dashboard />
</template>
