import { onMounted, ref } from "vue";
import {
  DEFAULT_FILTERS,
  type AnalysisQuery,
  type DashboardData,
  type Dimension,
  type Filters,
  type Measure,
} from "@/lib/dashboard";

export function useDashboardData({
  autoLoad = true,
}: { autoLoad?: boolean } = {}) {
  const filters = ref<Filters>({ ...DEFAULT_FILTERS });
  const dimension = ref<Dimension>("studytime");
  const measure = ref<Measure>("avgG3");
  const data = ref<DashboardData | null>(null);
  const pending = ref(autoLoad);
  const error = ref<string | null>(null);

  let controller: AbortController | null = null;
  let requestId = 0;

  async function load(
    nextFilters: Filters,
    nextDimension: Dimension,
    nextMeasure: Measure,
  ): Promise<DashboardData | null> {
    controller?.abort();
    const current = ++requestId;
    const active = new AbortController();
    controller = active;
    pending.value = true;
    error.value = null;

    try {
      const query = new URLSearchParams({
        school: nextFilters.school,
        sex: nextFilters.sex,
        support: nextFilters.support,
        dimension: nextDimension,
        measure: nextMeasure,
      });
      const response = await fetch(`/api/dashboard?${query}`, {
        signal: active.signal,
      });
      if (!response.ok) {
        throw new Error(`Dashboard request failed with ${response.status}`);
      }
      const payload = (await response.json()) as DashboardData;
      if (current !== requestId) return null;
      data.value = payload;
      return payload;
    } catch {
      if (active.signal.aborted) return null;
      if (current === requestId) {
        error.value =
          "Could not refresh dashboard data. Check that Postgres and the runtime server are running.";
      }
      return null;
    } finally {
      if (current === requestId) pending.value = false;
    }
  }

  function apply(patch: Partial<Filters>): Promise<DashboardData | null> {
    const next: Filters = { ...filters.value, ...patch };
    filters.value = next;
    return load(next, dimension.value, measure.value);
  }

  function setAnalysis(
    patch: Partial<AnalysisQuery>,
  ): Promise<DashboardData | null> {
    const nextDimension = patch.dimension ?? dimension.value;
    const nextMeasure = patch.measure ?? measure.value;
    dimension.value = nextDimension;
    measure.value = nextMeasure;
    return load(filters.value, nextDimension, nextMeasure);
  }

  function setQuery(patch: {
    filters?: Partial<Filters>;
    dimension?: Dimension;
    measure?: Measure;
  }): Promise<DashboardData | null> {
    const nextFilters: Filters = patch.filters
      ? { ...filters.value, ...patch.filters }
      : filters.value;
    const nextDimension = patch.dimension ?? dimension.value;
    const nextMeasure = patch.measure ?? measure.value;
    filters.value = nextFilters;
    dimension.value = nextDimension;
    measure.value = nextMeasure;
    return load(nextFilters, nextDimension, nextMeasure);
  }

  function restore(
    nextFilters: Filters,
    nextDimension: Dimension,
    nextMeasure: Measure,
    cachedData: DashboardData | null,
  ): void {
    controller?.abort();
    controller = null;
    requestId++;
    pending.value = false;
    error.value = null;
    filters.value = { ...nextFilters };
    dimension.value = nextDimension;
    measure.value = nextMeasure;
    data.value = cachedData;
  }

  function reset(): Promise<DashboardData | null> {
    return apply({ ...DEFAULT_FILTERS });
  }

  function retry(): Promise<DashboardData | null> {
    return load(filters.value, dimension.value, measure.value);
  }

  if (autoLoad) {
    onMounted(() => {
      void load(filters.value, dimension.value, measure.value);
    });
  }

  return {
    filters,
    dimension,
    measure,
    data,
    pending,
    error,
    apply,
    setAnalysis,
    setQuery,
    restore,
    reset,
    retry,
  };
}
