<script setup lang="ts">
import { onMounted, ref } from "vue";
import { CopilotKitProvider } from "@copilotkit/vue/v2";
import "@copilotkit/vue/styles.css";
import AskWorkspace from "@/components/AskWorkspace.vue";
import { useTableSchema } from "@/composables/useTableSchema";

const runtimeUrl =
  import.meta.env.VITE_COPILOT_RUNTIME_URL ?? "/api/copilotkit";

const chatError = ref<string | null>(null);
const { schema, loading, error, load } = useTableSchema();

function onCopilotError({ error }: { error: Error }): void {
  console.error("Copilot error:", error);
  chatError.value = error.message;
}

onMounted(() => {
  void load();
});
</script>

<template>
  <CopilotKitProvider
    v-if="schema"
    :runtime-url="runtimeUrl"
    :enable-inspector="false"
    :on-error="onCopilotError"
  >
    <AskWorkspace
      :chat-error="chatError"
      @clear-error="chatError = null"
    />
  </CopilotKitProvider>
  <div v-else class="ask-workbook">
    <div class="ask-empty" :role="error ? 'alert' : 'status'">
      <template v-if="error">
        <p class="ask-empty-title">Could not load the table schema.</p>
        <p class="ask-empty-copy">{{ error }}</p>
        <div class="tb-empty-actions">
          <button
            type="button"
            class="tb-load-btn"
            :disabled="loading"
            @click="load(true)"
          >
            Retry
          </button>
        </div>
      </template>
      <template v-else>
        <p class="ask-empty-title">Loading table schema…</p>
        <p class="ask-empty-copy">Introspecting the database table columns.</p>
      </template>
    </div>
  </div>
</template>
