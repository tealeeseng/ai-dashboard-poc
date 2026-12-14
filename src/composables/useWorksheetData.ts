import { ref } from "vue";
import type {
  WorksheetConfig,
  WorksheetQueryRequest,
  WorksheetQueryResponse,
} from "@/lib/worksheet";

export function toWorksheetQueryRequest(
  cfg: WorksheetConfig,
): WorksheetQueryRequest {
  return {
    dimension: cfg.dimension,
    breakdown: cfg.breakdown,
    measure: cfg.measure,
    xMeasure: cfg.xMeasure,
    xField: cfg.xField,
    yField: cfg.yField,
    metricField: cfg.metricField,
    chartType: cfg.markType,
    granularity: cfg.granularity,
    bins: cfg.bins,
    filters: cfg.filters,
    fieldFilters: cfg.fieldFilters,
  };
}

export async function fetchWorksheetData(
  cfg: WorksheetConfig,
  signal?: AbortSignal,
): Promise<WorksheetQueryResponse> {
  const response = await fetch("/api/worksheet", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(toWorksheetQueryRequest(cfg)),
    signal,
  });
  if (!response.ok) {
    throw new Error(`Worksheet request failed with ${response.status}`);
  }
  return (await response.json()) as WorksheetQueryResponse;
}

export function useWorksheetData() {
  const data = ref<WorksheetQueryResponse | null>(null);
  const pending = ref(false);
  const error = ref<string | null>(null);

  let controller: AbortController | null = null;
  let requestId = 0;

  async function loadWorksheet(
    cfg: WorksheetConfig,
  ): Promise<WorksheetQueryResponse | null> {
    controller?.abort();
    const current = ++requestId;
    const active = new AbortController();
    controller = active;
    pending.value = true;
    error.value = null;

    try {
      const payload = await fetchWorksheetData(cfg, active.signal);
      if (current !== requestId) return null;
      data.value = payload;
      return payload;
    } catch {
      if (active.signal.aborted) return null;
      if (current === requestId) {
        error.value =
          "Could not load worksheet data. Check that Postgres and the runtime server are running.";
      }
      return null;
    } finally {
      if (current === requestId) pending.value = false;
    }
  }

  function restore(cached: WorksheetQueryResponse | null): void {
    controller?.abort();
    controller = null;
    requestId++;
    pending.value = false;
    error.value = null;
    data.value = cached;
  }

  return {
    data,
    pending,
    error,
    loadWorksheet,
    restore,
  };
}
