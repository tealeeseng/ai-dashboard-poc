<script setup lang="ts">
import { ref } from "vue";
import { CopilotKitProvider } from "@copilotkit/vue/v2";
import "@copilotkit/vue/styles.css";
import AskWorkspace from "@/components/AskWorkspace.vue";

const runtimeUrl =
  import.meta.env.VITE_COPILOT_RUNTIME_URL ?? "/api/copilotkit";

const chatError = ref<string | null>(null);

function onCopilotError({ error }: { error: Error }): void {
  console.error("Copilot error:", error);
  chatError.value = error.message;
}
</script>

<template>
  <CopilotKitProvider
    :runtime-url="runtimeUrl"
    :enable-inspector="false"
    :on-error="onCopilotError"
  >
    <AskWorkspace
      :chat-error="chatError"
      @clear-error="chatError = null"
    />
  </CopilotKitProvider>
</template>
