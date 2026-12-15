import { computed, ref } from "vue";
import {
  deriveTableFields,
  tableSchemaSchema,
  type TableFields,
  type TableSchema,
} from "@/lib/schema";

const schema = ref<TableSchema | null>(null);
const fields = computed<TableFields | null>(() =>
  schema.value ? deriveTableFields(schema.value) : null,
);
const loading = ref(false);
const error = ref<string | null>(null);
let inFlight: Promise<void> | null = null;

export async function loadTableSchema(force = false): Promise<void> {
  if (!force && schema.value) return;
  if (inFlight) return inFlight;

  loading.value = true;
  error.value = null;
  inFlight = (async () => {
    try {
      const response = await fetch("/api/schema");
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          payload?.error ?? `Schema request failed with ${response.status}`,
        );
      }
      schema.value = tableSchemaSchema.parse(await response.json());
    } catch (err) {
      error.value =
        err instanceof Error ? err.message : "Could not load table schema";
    } finally {
      loading.value = false;
      inFlight = null;
    }
  })();
  return inFlight;
}

export function useTableSchema() {
  return { schema, fields, loading, error, load: loadTableSchema };
}

export function useTableFields(): TableFields {
  const value = fields.value;
  if (!value) {
    throw new Error("Table schema was not loaded before mounting the workspace");
  }
  return value;
}
