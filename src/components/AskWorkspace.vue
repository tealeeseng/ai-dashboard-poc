<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import {
  CopilotChat,
  useAgentContext,
  useFrontendTool,
} from "@copilotkit/vue/v2";
import { z } from "zod";
import {
  DEFAULT_FILTERS,
  measureSchema,
  schoolSchema,
  sexSchema,
  supportSchema,
  type FilterKey,
  type Filters,
} from "@/lib/dashboard";
import { formatFilterChip, seriesColor } from "@/lib/chartEngine";
import { formatAverage, formatNumber, formatPercent } from "@/lib/format";
import { createFieldEnumSchema } from "@/lib/schema";
import {
  COLOR_ENCODING_LABELS,
  WORKSHEET_MEASURE_LABELS,
  cloneWorksheetConfig,
  colorEncodingSchema,
  createDefaultWorksheet,
  fieldFilterOpSchema,
  granularitySchema,
  markTypeSchema,
  resolveAutoChartType,
  sortOrderSchema,
  worksheetMeasureSchema,
  type FieldFilter,
  type FieldFilterOp,
  type MarkType,
  type MenuDefinition,
  type RightPanelTab,
  type SheetTab,
  type SidebarTab,
  type SortOrder,
  type WorksheetConfig,
  type WorksheetMeasure,
  type WorksheetQueryResponse,
} from "@/lib/worksheet";
import { useTableFields } from "@/composables/useTableSchema";
import {
  fetchWorksheetData,
  useWorksheetData,
} from "@/composables/useWorksheetData";
import FilterBar from "./FilterBar.vue";
import CardsColumn from "./worksheet/CardsColumn.vue";
import DataPane from "./worksheet/DataPane.vue";
import DataSourceView from "./worksheet/DataSourceView.vue";
import DynamicChart from "./worksheet/DynamicChart.vue";
import SheetTabs from "./worksheet/SheetTabs.vue";
import ShelvesBar from "./worksheet/ShelvesBar.vue";
import ShowMePanel from "./worksheet/ShowMePanel.vue";
import StatusBar from "./worksheet/StatusBar.vue";
import WorkbookMenuBar from "./worksheet/WorkbookMenuBar.vue";
import WorkbookToolbar from "./worksheet/WorkbookToolbar.vue";
import WorksheetCanvas from "./worksheet/WorksheetCanvas.vue";

defineProps<{ chatError: string | null }>();
const emit = defineEmits<{ "clear-error": [] }>();

const { data, pending, error, loadWorksheet, restore } = useWorksheetData();
const fields = useTableFields();
const fieldLabel = (name: string) => fields.labels[name] ?? name;

const dataSource = `${fields.table} · Postgres`;

const initialSheet = createDefaultWorksheet("sheet-1", "Worksheet 1", fields);
const worksheets = ref<WorksheetConfig[]>([initialSheet]);
const sheetDataCache = ref<Record<string, WorksheetQueryResponse | null>>({});
const undoStacks = ref<Record<string, WorksheetConfig[]>>({});
const redoStacks = ref<Record<string, WorksheetConfig[]>>({});

const activeTabId = ref<string>("sheet-1");
const activeWorksheetId = ref<string>("sheet-1");
const sidebarTab = ref<SidebarTab>("data");
const rightTab = ref<RightPanelTab>("conversation");
const showDataPane = ref(true);
const showRightPanel = ref(true);
const presentation = ref(false);
const helpDialogEl = ref<HTMLDialogElement | null>(null);
const rightTabEls = ref<HTMLButtonElement[]>([]);

// Dynamic field filter builder inputs (Cards tab)
const newFilterField = ref<string>(
  fields.filterFields.includes("failures")
    ? "failures"
    : (fields.filterFields[0] ?? ""),
);
const newFilterOp = ref<FieldFilterOp>("gt");
const newFilterValue = ref<string>("0");

const filterFields = fields.filterFields;

const activeWorksheet = computed<WorksheetConfig>(() => {
  return (
    worksheets.value.find((sheet) => sheet.id === activeWorksheetId.value) ??
    worksheets.value[0]!
  );
});

const isWorksheetTab = computed(
  () => activeTabId.value !== "datasource" && activeTabId.value !== "dashboard",
);

const sheetTabs = computed<readonly SheetTab[]>(() => [
  { id: "datasource", label: "Data Source", kind: "datasource" },
  ...worksheets.value.map((sheet) => ({
    id: sheet.id,
    label: sheet.name,
    kind: "worksheet" as const,
  })),
  { id: "dashboard", label: "Dashboard", kind: "dashboard" },
]);

const dimensions = fields.dimensions;
const measures = worksheetMeasureSchema.options;

const populatedSheets = computed(() =>
  worksheets.value
    .filter((sheet) => sheet.populated && sheetDataCache.value[sheet.id])
    .map((sheet) => ({
      sheet,
      data: sheetDataCache.value[sheet.id]!,
    })),
);

const canUndo = computed(
  () => (undoStacks.value[activeWorksheet.value.id]?.length ?? 0) > 0,
);
const canRedo = computed(
  () => (redoStacks.value[activeWorksheet.value.id]?.length ?? 0) > 0,
);
const canResetFilters = computed(() => {
  const f = activeWorksheet.value.filters;
  return (
    activeWorksheet.value.fieldFilters.length > 0 ||
    (Object.keys(DEFAULT_FILTERS) as FilterKey[]).some(
      (key) => f[key] !== DEFAULT_FILTERS[key],
    )
  );
});

const menus = computed<readonly MenuDefinition[]>(() => [
  {
    label: "Worksheet",
    commands: [
      { id: "new-worksheet", label: "New Worksheet" },
      {
        id: "duplicate-worksheet",
        label: "Duplicate Worksheet",
        disabled: !isWorksheetTab.value,
      },
      {
        id: "clear-sheet",
        label: "Clear Sheet",
        disabled: !activeWorksheet.value.populated,
        separatorBefore: true,
      },
      {
        id: "swap",
        label: "Swap Rows & Columns",
        checked: activeWorksheet.value.swapped,
        separatorBefore: true,
      },
      {
        id: "toggle-labels",
        label: "Show Mark Labels",
        checked: activeWorksheet.value.showLabels,
      },
      {
        id: "toggle-totals",
        label: "Show Totals / KPIs",
        checked: activeWorksheet.value.showTotals,
      },
      {
        id: "toggle-data-pane",
        label: "Show Side Bar",
        checked: showDataPane.value,
        separatorBefore: true,
      },
      {
        id: "toggle-right-panel",
        label: "Show Conversation & Cards",
        checked: showRightPanel.value,
      },
      {
        id: "toggle-presentation",
        label: "Presentation Mode",
        checked: presentation.value,
      },
    ],
  },
  {
    label: "Help",
    commands: [
      { id: "open-help", label: "Worksheet & Copilot Guide…" },
      { id: "load-default", label: "Load Sample Worksheet", separatorBefore: true },
    ],
  },
]);

function pushUndo(sheet: WorksheetConfig): void {
  const stack = undoStacks.value[sheet.id] ?? [];
  undoStacks.value[sheet.id] = [
    ...stack.slice(-19),
    cloneWorksheetConfig(sheet),
  ];
  redoStacks.value[sheet.id] = [];
}

function replaceWorksheet(next: WorksheetConfig): void {
  worksheets.value = worksheets.value.map((sheet) =>
    sheet.id === next.id ? next : sheet,
  );
}

function querySignature(cfg: WorksheetConfig): string {
  return JSON.stringify({
    dimension: cfg.dimension,
    breakdown: cfg.breakdown,
    measure: cfg.measure,
    xMeasure: cfg.xMeasure,
    xField: cfg.xField,
    yField: cfg.yField,
    metricField: cfg.metricField,
    markType: cfg.markType,
    granularity: cfg.granularity,
    bins: cfg.bins,
    filters: cfg.filters,
    fieldFilters: cfg.fieldFilters,
  });
}

const sheetQuerySigCache = ref<Record<string, string>>({});

async function syncQueryIfNeeded(
  target: WorksheetConfig,
  forceFetch = false,
): Promise<WorksheetQueryResponse | null> {
  if (!target.populated) {
    restore(null);
    sheetDataCache.value[target.id] = null;
    delete sheetQuerySigCache.value[target.id];
    return null;
  }

  const sig = querySignature(target);
  const cached = sheetDataCache.value[target.id];
  if (!forceFetch && cached && sheetQuerySigCache.value[target.id] === sig) {
    restore(cached);
    return cached;
  }

  const fetched = await loadWorksheet(target);
  if (fetched) {
    sheetDataCache.value[target.id] = fetched;
    sheetQuerySigCache.value[target.id] = sig;
  }
  return fetched;
}

async function mutateWorksheet(
  patch: Partial<WorksheetConfig>,
  options: { recordUndo?: boolean; forceFetch?: boolean } = {},
): Promise<WorksheetQueryResponse | null> {
  const current = activeWorksheet.value;
  if (options.recordUndo !== false) {
    pushUndo(current);
  }
  const next: WorksheetConfig = {
    ...cloneWorksheetConfig(current),
    ...patch,
    filters: patch.filters ? { ...patch.filters } : { ...current.filters },
    fieldFilters: patch.fieldFilters
      ? patch.fieldFilters.map((f) => ({ ...f }))
      : current.fieldFilters.map((f) => ({ ...f })),
  };
  replaceWorksheet(next);
  return syncQueryIfNeeded(next, options.forceFetch);
}

function applyChartSelection(markType: MarkType): void {
  const current = activeWorksheet.value;
  const patch: Partial<WorksheetConfig> = {
    markType,
    populated: true,
  };
  if (
    (markType === "stacked-bar" || markType === "heatmap") &&
    !current.breakdown
  ) {
    patch.breakdown = current.dimension === "sex" ? "school" : "sex";
  }
  void mutateWorksheet(patch);
}

function createWorksheet(copyFrom?: WorksheetConfig): WorksheetConfig {
  const nextNum = worksheets.value.length + 1;
  const id = `sheet-${Date.now()}-${nextNum}`;
  const name = `Worksheet ${nextNum}`;
  const created = copyFrom
    ? { ...cloneWorksheetConfig(copyFrom), id, name }
    : createDefaultWorksheet(id, name, fields);
  worksheets.value = [...worksheets.value, created];
  activeWorksheetId.value = id;
  activeTabId.value = id;
  if (copyFrom && sheetDataCache.value[copyFrom.id]) {
    sheetDataCache.value[id] = sheetDataCache.value[copyFrom.id] ?? null;
    sheetQuerySigCache.value[id] = querySignature(created);
  }
  restore(sheetDataCache.value[id] ?? null);
  return created;
}

function selectSheetTab(id: string): void {
  activeTabId.value = id;
  if (id === "datasource" || id === "dashboard") return;
  const target = worksheets.value.find((s) => s.id === id);
  if (!target) return;
  activeWorksheetId.value = target.id;
  void syncQueryIfNeeded(target);
}

async function undo(): Promise<void> {
  const sheet = activeWorksheet.value;
  const stack = undoStacks.value[sheet.id] ?? [];
  const prev = stack[stack.length - 1];
  if (!prev) return;
  undoStacks.value[sheet.id] = stack.slice(0, -1);
  redoStacks.value[sheet.id] = [
    ...(redoStacks.value[sheet.id] ?? []),
    cloneWorksheetConfig(sheet),
  ];
  replaceWorksheet(prev);
  await syncQueryIfNeeded(prev);
}

async function redo(): Promise<void> {
  const sheet = activeWorksheet.value;
  const stack = redoStacks.value[sheet.id] ?? [];
  const next = stack[stack.length - 1];
  if (!next) return;
  redoStacks.value[sheet.id] = stack.slice(0, -1);
  undoStacks.value[sheet.id] = [
    ...(undoStacks.value[sheet.id] ?? []),
    cloneWorksheetConfig(sheet),
  ];
  replaceWorksheet(next);
  await syncQueryIfNeeded(next);
}

function refresh(): void {
  const sheet = activeWorksheet.value;
  if (!sheet.populated) {
    void mutateWorksheet(
      { populated: true },
      { recordUndo: false, forceFetch: true },
    );
    return;
  }
  void syncQueryIfNeeded(sheet, true);
}

function clearSheet(): void {
  const current = activeWorksheet.value;
  const blank = createDefaultWorksheet(current.id, current.name, fields);
  pushUndo(current);
  replaceWorksheet(blank);
  sheetDataCache.value[current.id] = null;
  delete sheetQuerySigCache.value[current.id];
  restore(null);
}

function loadDefaultWorksheet(): void {
  if (!isWorksheetTab.value) {
    activeTabId.value = activeWorksheet.value.id;
  }
  void mutateWorksheet({ populated: true }, { forceFetch: true });
}

function pickDimension(dimension: string): void {
  if (!isWorksheetTab.value) activeTabId.value = activeWorksheet.value.id;
  const current = activeWorksheet.value;
  const resolved = resolveAutoChartType(
    current,
    data.value?.groups.length ?? 0,
    data.value?.breakdownSeries.length ?? 0,
  );
  const patch: Partial<WorksheetConfig> = { dimension, populated: true };
  if (resolved === "scatter" && current.granularity === "student") {
    patch.breakdown = null;
    patch.colorEncoding = "group";
  }
  void mutateWorksheet(patch);
}

function pickMeasure(measure: WorksheetMeasure): void {
  if (!isWorksheetTab.value) activeTabId.value = activeWorksheet.value.id;
  void mutateWorksheet({ measure, populated: true });
}

function applyFilters(patch: Partial<Filters>): void {
  const nextFilters: Filters = { ...activeWorksheet.value.filters, ...patch };
  void mutateWorksheet({ filters: nextFilters, populated: true });
}

function clearFilter(key: FilterKey): void {
  applyFilters({ [key]: DEFAULT_FILTERS[key] } as Partial<Filters>);
}

function removeFieldFilter(index: number): void {
  const next = activeWorksheet.value.fieldFilters.filter((_, i) => i !== index);
  void mutateWorksheet({ fieldFilters: next });
}

function addFieldFilter(): void {
  const val = newFilterValue.value.trim();
  if (!val) return;
  const next: FieldFilter[] = [
    ...activeWorksheet.value.fieldFilters,
    {
      field: newFilterField.value,
      op: newFilterOp.value,
      value: val,
    },
  ];
  void mutateWorksheet({ fieldFilters: next, populated: true });
}

function resetFilters(): void {
  void mutateWorksheet({
    filters: { ...DEFAULT_FILTERS },
    fieldFilters: [],
  });
}

function cycleSort(): void {
  const order: readonly SortOrder[] = ["none", "desc", "asc"];
  const idx = order.indexOf(activeWorksheet.value.sort);
  const next = order[(idx + 1) % order.length] ?? "none";
  void mutateWorksheet({ sort: next });
}

function runCommand(id: string): void {
  switch (id) {
    case "new-worksheet":
      createWorksheet();
      break;
    case "duplicate-worksheet":
      createWorksheet(activeWorksheet.value);
      break;
    case "clear-sheet":
      clearSheet();
      break;
    case "swap":
      void mutateWorksheet({ swapped: !activeWorksheet.value.swapped });
      break;
    case "toggle-labels":
      void mutateWorksheet({ showLabels: !activeWorksheet.value.showLabels });
      break;
    case "toggle-totals":
      void mutateWorksheet({ showTotals: !activeWorksheet.value.showTotals });
      break;
    case "toggle-data-pane":
      showDataPane.value = !showDataPane.value;
      break;
    case "toggle-right-panel":
      showRightPanel.value = !showRightPanel.value;
      break;
    case "toggle-presentation":
      presentation.value = !presentation.value;
      break;
    case "open-help":
      helpDialogEl.value?.showModal();
      break;
    case "load-default":
      loadDefaultWorksheet();
      break;
  }
}

// Right panel tabs (Conversation | Cards)
const rightTabs: readonly { id: RightPanelTab; label: string }[] = [
  { id: "conversation", label: "Conversation" },
  { id: "cards", label: "Cards" },
];

function setRightTabRef(el: unknown, index: number): void {
  if (el instanceof HTMLButtonElement) {
    rightTabEls.value[index] = el;
  }
}

function onRightTabKeyDown(index: number, event: KeyboardEvent): void {
  let next: number | null = null;
  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    next = (index + 1) % rightTabs.length;
  } else if (event.key === "Home") {
    next = 0;
  } else if (event.key === "End") {
    next = rightTabs.length - 1;
  }
  if (next === null) return;
  event.preventDefault();
  const target = rightTabs[next];
  if (!target) return;
  rightTab.value = target.id;
  rightTabEls.value[next]?.focus();
}

const resolvedActiveType = computed(() =>
  resolveAutoChartType(
    activeWorksheet.value,
    data.value?.groups.length ?? 0,
    data.value?.breakdownSeries.length ?? 0,
  ),
);

const legendItems = computed(() => {
  const sheet = activeWorksheet.value;
  if (sheet.breakdown && data.value && data.value.breakdownSeries.length > 0) {
    return data.value.breakdownSeries.map((s, idx) => ({
      label: s.label,
      color: seriesColor(idx),
    }));
  }
  if (sheet.colorEncoding === "uniform") {
    return [
      {
        label:
          resolvedActiveType.value === "scatter"
            ? sheet.granularity === "student"
              ? "Students"
              : "Groups"
            : WORKSHEET_MEASURE_LABELS[sheet.measure],
        color: "var(--tb-accent)",
      },
    ];
  }
  if (sheet.colorEncoding === "threshold") {
    return [
      {
        label: `At/above pass (${sheet.passThreshold})`,
        color: "var(--tb-accent)",
      },
      { label: "Below threshold", color: "var(--app-warn)" },
    ];
  }
  const rows = data.value?.groups ?? [];
  return rows.slice(0, 8).map((row, index) => ({
    label: row.label,
    color: seriesColor(index),
  }));
});

// Status bar computations
const visibleMarkCount = computed(() => {
  if (!activeWorksheet.value.populated || !data.value) return null;
  const type = resolvedActiveType.value;
  if (type === "scatter" && data.value.scatter) {
    return data.value.scatter.points.length;
  }
  if (type === "histogram" && data.value.histogram) {
    return data.value.histogram.bins.length;
  }
  if (type === "boxplot" && data.value.boxplots) {
    return data.value.boxplots.groups.length;
  }
  const total = data.value.groups.length;
  const topN = activeWorksheet.value.topN;
  const rowsCount = topN && topN > 0 ? Math.min(total, topN) : total;
  if (activeWorksheet.value.breakdown && data.value.breakdownSeries.length > 0) {
    return rowsCount * data.value.breakdownSeries.length;
  }
  return rowsCount;
});

const statusRows = computed(() => {
  if (!activeWorksheet.value.populated || !data.value) return null;
  const total = data.value.groups.length;
  const topN = activeWorksheet.value.topN;
  const count = topN && topN > 0 ? Math.min(total, topN) : total;
  return activeWorksheet.value.swapped ? count : 1;
});

const statusColumns = computed(() => {
  if (!activeWorksheet.value.populated || !data.value) return null;
  const total = data.value.groups.length;
  const topN = activeWorksheet.value.topN;
  const count = topN && topN > 0 ? Math.min(total, topN) : total;
  if (activeWorksheet.value.breakdown && data.value.breakdownSeries.length > 0) {
    return data.value.breakdownSeries.length;
  }
  return activeWorksheet.value.swapped ? 1 : count;
});

const aggregateSummary = computed(() => {
  if (!activeWorksheet.value.populated || !data.value) return null;
  const k = data.value.kpis;
  switch (activeWorksheet.value.measure) {
    case "students":
      return `CNT(Students): ${formatNumber(k.students)}`;
    case "passRate":
      return `Pass rate: ${formatPercent(k.passRate)}`;
    case "avgAbsences":
      return `AVG(Absences): ${formatAverage(k.avgAbsences)}`;
    default:
      return `AVG(G3): ${formatAverage(k.avgG3)}`;
  }
});

// CopilotKit context and frontend tools
useAgentContext({
  description:
    "Interactive student performance workbook. Contains the active worksheet configuration (chart type, Columns/Rows shelves, breakdown split, numeric scatter/histogram/boxplot fields, dynamic fieldFilters, analytics reference lines, Top N), all worksheets, KPIs, and query results.",
  value: () => ({
    activeTabId: activeTabId.value,
    worksheets: worksheets.value.map((w) => ({
      id: w.id,
      name: w.name,
      populated: w.populated,
      dimension: w.dimension,
      breakdown: w.breakdown,
      measure: w.measure,
      markType: w.markType,
    })),
    activeWorksheet: activeWorksheet.value,
    kpis: data.value?.kpis ?? null,
    groups: data.value?.groups ?? null,
    breakdownSeries: data.value?.breakdownSeries ?? null,
    scatterSummary: data.value?.scatter
      ? {
          granularity: data.value.scatter.granularity,
          pointCount: data.value.scatter.points.length,
          regression: data.value.scatter.regression,
        }
      : null,
    histogramSummary: data.value?.histogram ?? null,
    boxplotSummary: data.value?.boxplots ?? null,
    table: fields.table,
    dimensions: fields.dimensions,
    measures: worksheetMeasureSchema.options,
    numericFields: fields.numericFields,
    filterFields: fields.filterFields,
    chartTypes: markTypeSchema.options,
    dimensionLabels: fields.labels,
    fieldKinds: fields.kinds,
    measureLabels: WORKSHEET_MEASURE_LABELS,
    definitions: {
      g1: "first-period grade, 0-20",
      g2: "second-period grade, 0-20",
      g3: "final grade, 0-20; pass mark is 10",
      studytime: "weekly study time: 1 = <2h, 2 = 2-5h, 3 = 5-10h, 4 = >10h",
      passRate: "percentage of students with g3 >= 10",
      absences: "number of school absences",
    },
  }),
});

const dimensionFieldSchema = createFieldEnumSchema(fields.dimensions);
const numericFieldValueSchema = createFieldEnumSchema(fields.numericFields);
const filterFieldValueSchema = createFieldEnumSchema(fields.filterFields);

const toolFieldFilterSchema = z.object({
  field: filterFieldValueSchema,
  op: fieldFilterOpSchema,
  value: z.union([z.string(), z.number(), z.boolean()]),
});

const chartSpecSchema = z.object({
  chartType: markTypeSchema
    .optional()
    .describe("Chart type: automatic, bar, stacked-bar, line, area, scatter, pie, heatmap, treemap, histogram, boxplot, lollipop, text."),
  markType: markTypeSchema.optional().describe("Alias for chartType."),
  dimension: dimensionFieldSchema.optional().describe("Primary grouping dimension."),
  breakdown: dimensionFieldSchema
    .nullable()
    .optional()
    .describe("Secondary breakdown/split dimension for 2D charts (stacked-bar, grouped bar, heatmap, pivot, colored scatter/histogram)."),
  measure: worksheetMeasureSchema
    .optional()
    .describe("Primary aggregate measure."),
  xMeasure: worksheetMeasureSchema
    .optional()
    .describe("X-axis measure for group-level scatter/bubble plots."),
  xField: numericFieldValueSchema
    .optional()
    .describe("X-axis numeric column for student-level scatter plots."),
  yField: numericFieldValueSchema
    .optional()
    .describe("Y-axis numeric column for student-level scatter plots."),
  metricField: numericFieldValueSchema
    .optional()
    .describe("Numeric column for histogram or box plot distributions."),
  granularity: granularitySchema
    .optional()
    .describe("'student' for individual student scatter points, 'group' for aggregated bubbles."),
  bins: z.number().int().min(2).max(25).optional().describe("Histogram bin count."),
  school: schoolSchema.optional(),
  sex: sexSchema.optional(),
  support: supportSchema.optional(),
  fieldFilters: z
    .array(toolFieldFilterSchema)
    .max(12)
    .optional()
    .describe(`Dynamic filters on any of the ${fields.filterFields.length} columns (e.g., { field: 'failures', op: 'gt', value: 0 }).`),
  sort: sortOrderSchema.optional(),
  swapped: z.boolean().optional(),
  colorEncoding: colorEncodingSchema.optional(),
  stackedNormalized: z.boolean().optional(),
  donut: z.boolean().optional(),
  lineTrajectory: z.boolean().optional(),
  showLabels: z.boolean().optional(),
  showAverageLine: z.boolean().optional(),
  showPassLine: z.boolean().optional(),
  showTrendLine: z.boolean().optional(),
  showTotals: z.boolean().optional(),
  topN: z.number().int().min(1).max(30).nullable().optional(),
  passThreshold: z.number().min(0).max(20).optional(),
  title: z.string().max(120).nullable().optional(),
});

const configureWorksheetSchema = chartSpecSchema.extend({
  newSheet: z
    .boolean()
    .optional()
    .describe("True to open a fresh worksheet tab before configuring it."),
  reset: z
    .boolean()
    .optional()
    .describe("True to reset worksheet options and filters back to defaults first."),
});

function buildWorksheetFromSpec(
  base: WorksheetConfig,
  params: z.infer<typeof chartSpecSchema>,
): WorksheetConfig {
  const nextFilters: Filters = {
    school: params.school ?? base.filters.school,
    sex: params.sex ?? base.filters.sex,
    support: params.support ?? base.filters.support,
  };
  const nextChartType = params.chartType ?? params.markType ?? base.markType;
  const dimensionOnlyScatterColor =
    nextChartType === "scatter" &&
    params.dimension !== undefined &&
    params.breakdown === undefined &&
    params.colorEncoding === undefined;

  return {
    ...base,
    populated: true,
    dimension: params.dimension ?? base.dimension,
    breakdown: dimensionOnlyScatterColor
      ? null
      : params.breakdown !== undefined
        ? params.breakdown
        : base.breakdown,
    measure: params.measure ?? base.measure,
    xMeasure: params.xMeasure ?? base.xMeasure,
    xField: params.xField ?? base.xField,
    yField: params.yField ?? base.yField,
    metricField: params.metricField ?? base.metricField,
    granularity: params.granularity ?? base.granularity,
    bins: params.bins ?? base.bins,
    filters: nextFilters,
    fieldFilters:
      params.fieldFilters !== undefined
        ? params.fieldFilters.map((f) => ({ ...f }))
        : base.fieldFilters,
    markType: nextChartType,
    sort: params.sort ?? base.sort,
    swapped: params.swapped ?? base.swapped,
    colorEncoding: dimensionOnlyScatterColor
      ? "group"
      : (params.colorEncoding ?? base.colorEncoding),
    stackedNormalized: params.stackedNormalized ?? base.stackedNormalized,
    donut: params.donut ?? base.donut,
    lineTrajectory: params.lineTrajectory ?? base.lineTrajectory,
    showLabels: params.showLabels ?? base.showLabels,
    showAverageLine: params.showAverageLine ?? base.showAverageLine,
    showPassLine: params.showPassLine ?? base.showPassLine,
    showTrendLine: params.showTrendLine ?? base.showTrendLine,
    showTotals: params.showTotals ?? base.showTotals,
    topN: params.topN !== undefined ? params.topN : base.topN,
    passThreshold: params.passThreshold ?? base.passThreshold,
    customTitle: params.title !== undefined ? params.title : base.customTitle,
  };
}

useFrontendTool(
  {
    name: "configure_worksheet",
    description:
      `Configure or generate any chart on the active worksheet: choose from 13 chart types (bar, stacked-bar, line, area, scatter, pie, heatmap, treemap, histogram, boxplot, lollipop, text, automatic), set dimension, breakdown split, measure, numeric X/Y/metric fields, dynamic fieldFilters on any of the ${fields.filterFields.length} columns, sort, swap, trend/average/pass lines, Top N, or open a new sheet.`,
    parameters: configureWorksheetSchema,
    handler: async (params) => {
      if (params.newSheet) {
        createWorksheet();
      } else if (!isWorksheetTab.value) {
        activeTabId.value = activeWorksheet.value.id;
      }

      const current = activeWorksheet.value;
      const base = params.reset
        ? createDefaultWorksheet(current.id, current.name, fields)
        : cloneWorksheetConfig(current);

      const nextCfg = buildWorksheetFromSpec(base, params);
      const nextData = await mutateWorksheet(nextCfg, { forceFetch: true });
      if (!nextData) {
        return { applied: false, message: "Worksheet could not be refreshed." };
      }
      return {
        applied: true,
        worksheet: activeWorksheet.value,
        kpis: nextData.kpis,
        groups: nextData.groups.slice(0, 12),
        scatter: nextData.scatter
          ? {
              pointCount: nextData.scatter.points.length,
              regression: nextData.scatter.regression,
            }
          : null,
        histogram: nextData.histogram,
        boxplots: nextData.boxplots,
      };
    },
  },
  [activeWorksheet],
);

const buildMultiChartSchema = z.object({
  charts: z
    .array(chartSpecSchema)
    .min(2)
    .max(4)
    .describe("2 to 4 chart specifications to generate and compose on the Dashboard tab."),
});

useFrontendTool(
  {
    name: "build_multi_chart_view",
    description:
      "Create and populate 2 to 4 complementary worksheets in parallel and open the Dashboard tab to display them together as a multi-chart view.",
    parameters: buildMultiChartSchema,
    handler: async ({ charts }) => {
      const createdSheets: WorksheetConfig[] = [];
      const baseTime = Date.now();
      for (let i = 0; i < charts.length; i++) {
        const spec = charts[i]!;
        const id = `sheet-${baseTime}-${i + 1}`;
        const name = spec.title ?? `Chart ${i + 1}`;
        const cfg = buildWorksheetFromSpec(
          createDefaultWorksheet(id, name, fields),
          spec,
        );
        createdSheets.push(cfg);
      }

      const results = await Promise.all(
        createdSheets.map((cfg) => fetchWorksheetData(cfg)),
      );

      worksheets.value = [
        ...worksheets.value.filter((w) => w.populated),
        ...createdSheets,
      ];
      createdSheets.forEach((cfg, idx) => {
        const res = results[idx];
        if (res) {
          sheetDataCache.value[cfg.id] = res;
          sheetQuerySigCache.value[cfg.id] = querySignature(cfg);
        }
      });

      const lastSheet = createdSheets[createdSheets.length - 1];
      if (lastSheet) {
        activeWorksheetId.value = lastSheet.id;
        restore(sheetDataCache.value[lastSheet.id] ?? null);
      }
      activeTabId.value = "dashboard";

      return {
        applied: true,
        dashboardCharts: createdSheets.map((c, idx) => ({
          name: c.name,
          chartType: c.markType,
          kpis: results[idx]?.kpis ?? null,
        })),
      };
    },
  },
  [worksheets],
);

const filterPatchSchema = z.object({
  school: schoolSchema
    .optional()
    .describe("School filter: GP, MS, or all to clear it."),
  sex: sexSchema
    .optional()
    .describe("Student sex filter: F, M, or all to clear it."),
  support: supportSchema
    .optional()
    .describe("Support program filter: schoolsup, famsup, or all to clear it."),
});

useFrontendTool(
  {
    name: "set_dashboard_filters",
    description:
      "Set cohort filters (school, sex, support) on the active worksheet and return refreshed KPIs and groups.",
    parameters: filterPatchSchema,
    handler: async (patch) => {
      if (!isWorksheetTab.value) activeTabId.value = activeWorksheet.value.id;
      const nextFilters: Filters = {
        ...activeWorksheet.value.filters,
        ...patch,
      };
      const next = await mutateWorksheet(
        { filters: nextFilters, populated: true },
        { forceFetch: true },
      );
      if (!next) {
        return { applied: false, message: "Worksheet could not be refreshed." };
      }
      return {
        applied: true,
        filters: nextFilters,
        kpis: next.kpis,
        groups: next.groups.slice(0, 10),
      };
    },
  },
  [activeWorksheet],
);

const analysisPatchSchema = z.object({
  dimension: dimensionFieldSchema
    .optional()
    .describe("Grouping dimension for the worksheet."),
  measure: measureSchema
    .optional()
    .describe("Metric shown by the worksheet."),
});

useFrontendTool(
  {
    name: "set_dashboard_analysis",
    description:
      "Change the grouping dimension or measure on the active worksheet. Returns refreshed groups.",
    parameters: analysisPatchSchema,
    handler: async (patch) => {
      if (!isWorksheetTab.value) activeTabId.value = activeWorksheet.value.id;
      const nextPatch: Partial<WorksheetConfig> = { populated: true };
      if (patch.dimension) nextPatch.dimension = patch.dimension;
      if (patch.measure) nextPatch.measure = patch.measure;
      const next = await mutateWorksheet(nextPatch, { forceFetch: true });
      if (!next) {
        return { applied: false, message: "Worksheet could not be refreshed." };
      }
      return {
        applied: true,
        dimension: activeWorksheet.value.dimension,
        measure: activeWorksheet.value.measure,
        groups: next.groups.slice(0, 10),
      };
    },
  },
  [activeWorksheet],
);

const starterPrompts = [
  "Plot a student scatter chart of G1 vs G3 colored by sex with a trend line.",
  "Show a box plot of final grade (G3) by mother's job, sorted descending.",
  "Build a 2D heatmap of pass rate by study time split by school.",
  "Build a 3-chart dashboard: bar chart of pass rate by school, G3 histogram, and absences vs G3 scatter.",
];

const prefersDark = ref(false);
let schemeQuery: MediaQueryList | null = null;

function onSchemeChange(event: MediaQueryListEvent): void {
  prefersDark.value = event.matches;
}

function onGlobalKeyDown(event: KeyboardEvent): void {
  if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
  const target = event.target as HTMLElement | null;
  if (
    target &&
    (target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" ||
      target.isContentEditable)
  ) {
    return;
  }

  const key = event.key.toLowerCase();
  if (key === "z" && !event.shiftKey) {
    if (canUndo.value && isWorksheetTab.value) {
      event.preventDefault();
      void undo();
    }
  } else if ((key === "z" && event.shiftKey) || key === "y") {
    if (canRedo.value && isWorksheetTab.value) {
      event.preventDefault();
      void redo();
    }
  }
}

onMounted(() => {
  schemeQuery = window.matchMedia("(prefers-color-scheme: dark)");
  prefersDark.value = schemeQuery.matches;
  schemeQuery.addEventListener("change", onSchemeChange);
  window.addEventListener("keydown", onGlobalKeyDown);
});

onUnmounted(() => {
  schemeQuery?.removeEventListener("change", onSchemeChange);
  window.removeEventListener("keydown", onGlobalKeyDown);
});
</script>

<template>
  <div class="ask-workbook" :class="{ 'is-presentation': presentation }">
    <WorkbookMenuBar
      class="ask-menu-bar"
      :menus="menus"
      @command="runCommand"
    />

    <WorkbookToolbar
      class="ask-toolbar"
      :pending="pending"
      :can-undo="canUndo"
      :can-redo="canRedo"
      :can-reset="canResetFilters"
      :swapped="activeWorksheet.swapped"
      :sort="activeWorksheet.sort"
      :show-labels="activeWorksheet.showLabels"
      :fit="activeWorksheet.fit"
      :show-data-pane="showDataPane"
      :show-right-panel="showRightPanel"
      :presentation="presentation"
      :is-worksheet="isWorksheetTab"
      @undo="undo"
      @redo="redo"
      @refresh="refresh"
      @clear-sheet="clearSheet"
      @new-worksheet="createWorksheet()"
      @swap="mutateWorksheet({ swapped: !activeWorksheet.swapped })"
      @set-sort="(sort) => mutateWorksheet({ sort })"
      @toggle-labels="
        mutateWorksheet({ showLabels: !activeWorksheet.showLabels })
      "
      @set-fit="(fit) => mutateWorksheet({ fit })"
      @toggle-data-pane="showDataPane = !showDataPane"
      @toggle-right-panel="showRightPanel = !showRightPanel"
      @toggle-presentation="presentation = !presentation"
    >
      <template #end>
        <ShowMePanel
          :mark-type="activeWorksheet.markType"
          :disabled="!isWorksheetTab"
          @update:markType="applyChartSelection"
        />
      </template>
    </WorkbookToolbar>

    <div class="ask-body" :class="{ 'is-single-main': !isWorksheetTab }">
      <template v-if="isWorksheetTab">
        <DataPane
          v-if="showDataPane"
          class="ask-data-pane"
          :active-tab="sidebarTab"
          :dimensions="dimensions"
          :measures="measures"
          :active-dimension="activeWorksheet.dimension"
          :active-measure="activeWorksheet.measure"
          :active-breakdown="activeWorksheet.breakdown"
          :data-source="dataSource"
          :show-average-line="activeWorksheet.showAverageLine"
          :show-pass-line="activeWorksheet.showPassLine"
          :show-trend-line="activeWorksheet.showTrendLine"
          :show-totals="activeWorksheet.showTotals"
          :mark-type="activeWorksheet.markType"
          :top-n="activeWorksheet.topN"
          :pass-threshold="activeWorksheet.passThreshold"
          @update:active-tab="sidebarTab = $event"
          @pick-dimension="pickDimension"
          @pick-measure="pickMeasure"
          @toggle-average-line="
            mutateWorksheet({
              showAverageLine: !activeWorksheet.showAverageLine,
            })
          "
          @toggle-pass-line="
            mutateWorksheet({ showPassLine: !activeWorksheet.showPassLine })
          "
          @toggle-trend-line="
            mutateWorksheet({ showTrendLine: !activeWorksheet.showTrendLine })
          "
          @toggle-totals="
            mutateWorksheet({ showTotals: !activeWorksheet.showTotals })
          "
          @set-mark-type="applyChartSelection"
          @open-cards="
            showRightPanel = true;
            rightTab = 'cards';
          "
        />

        <CardsColumn
          class="ask-cards-col"
          :worksheet="activeWorksheet"
          :pending="pending"
          @update-worksheet="(patch) => mutateWorksheet(patch)"
          @update-filters="applyFilters"
          @clear-filter="clearFilter"
          @remove-field-filter="removeFieldFilter"
          @clear-all-filters="resetFilters"
          @edit-filters="
            showRightPanel = true;
            rightTab = 'cards';
          "
        />

        <div class="ask-main">
          <ShelvesBar
            class="ask-shelves"
            :worksheet="activeWorksheet"
            :pending="pending"
            @pick-dimension="pickDimension"
            @pick-measure="pickMeasure"
            @update-worksheet="(patch) => mutateWorksheet(patch)"
            @swap="mutateWorksheet({ swapped: !activeWorksheet.swapped })"
            @cycle-sort="cycleSort"
          />

          <WorksheetCanvas
            class="ask-stage"
            :worksheet="activeWorksheet"
            :data="data"
            :pending="pending"
            :error="error"
            @retry="refresh"
            @load-default="loadDefaultWorksheet"
            @update-worksheet="(patch) => mutateWorksheet(patch)"
          />
        </div>
      </template>

      <div v-else-if="activeTabId === 'datasource'" class="ask-main">
        <DataSourceView
          :data-source="dataSource"
          :worksheet="activeWorksheet"
          :data="data"
          :pending="pending"
          @refresh="refresh"
          @open-worksheet="selectSheetTab(activeWorksheet.id)"
        />
      </div>

      <div v-else class="ask-main">
        <section class="tb-dashboard-compose" aria-label="Dashboard overview">
          <header class="tb-dashboard-head">
            <div>
              <p class="section-kicker">Dashboard</p>
              <h1 class="tb-dashboard-title">
                Workbook Overview ({{ populatedSheets.length }}
                {{ populatedSheets.length === 1 ? "sheet" : "sheets" }})
              </h1>
            </div>
            <button
              type="button"
              class="tb-ds-btn"
              @click="selectSheetTab(activeWorksheet.id)"
            >
              Back to {{ activeWorksheet.name }} →
            </button>
          </header>

          <div v-if="populatedSheets.length > 0" class="tb-dashboard-grid">
            <div
              v-for="item in populatedSheets"
              :key="item.sheet.id"
              class="tb-dashboard-tile"
            >
              <div class="tb-dashboard-tile-bar">
                <span class="tb-dashboard-tile-name">{{ item.sheet.name }}</span>
                <button
                  type="button"
                  class="tb-dashboard-jump"
                  @click="selectSheetTab(item.sheet.id)"
                >
                  Edit →
                </button>
              </div>
              <DynamicChart :worksheet="item.sheet" :data="item.data" />
            </div>
          </div>

          <div v-else class="ask-empty">
            <p class="ask-empty-title">No populated worksheets yet.</p>
            <p class="ask-empty-copy">
              Ask the Conversation tab to build one or more charts, or load a
              worksheet first.
            </p>
            <div class="tb-empty-actions">
              <button
                type="button"
                class="tb-load-btn"
                @click="loadDefaultWorksheet"
              >
                Load default worksheet
              </button>
            </div>
          </div>
        </section>
      </div>

      <aside
        v-if="showRightPanel"
        class="ask-right-panel"
        :class="{ dark: prefersDark }"
        aria-label="Conversation and worksheet cards"
      >
        <div class="tb-right-tabs" role="tablist" aria-label="Right panel">
          <button
            v-for="(tab, index) in rightTabs"
            :id="`right-tab-${tab.id}`"
            :key="tab.id"
            :ref="(el) => setRightTabRef(el, index)"
            type="button"
            role="tab"
            class="tb-right-tab"
            :aria-selected="rightTab === tab.id"
            :tabindex="rightTab === tab.id ? 0 : -1"
            @click="rightTab = tab.id"
            @keydown="onRightTabKeyDown(index, $event)"
          >
            {{ tab.label }}
          </button>
        </div>

        <div
          role="tabpanel"
          aria-labelledby="right-tab-conversation"
          class="tb-right-tabpanel"
          :hidden="rightTab !== 'conversation'"
        >
          <div class="tb-right-pane-inner tb-conversation-pane">
            <div class="ask-panel-head">
              <p class="section-kicker">Conversation</p>
              <h2 class="ask-panel-title">Generate &amp; configure charts</h2>
            </div>

            <div v-if="chatError" class="error-banner chat-error" role="alert">
              <p>{{ chatError }}</p>
            </div>

            <CopilotChat
              class="ask-panel-chat"
              @submit-message="emit('clear-error')"
            >
              <template
                #welcome-screen="{
                  modelValue,
                  isRunning,
                  onUpdateModelValue,
                  onSubmitMessage,
                }"
              >
                <div class="chat-welcome">
                  <div>
                    <p class="chat-welcome-title">
                      Ask for any chart in plain language.
                    </p>
                    <p class="chat-welcome-copy">
                      Generate scatter plots, box plots, 2D heatmaps, stacked
                      bars, histograms, treemaps, or multi-chart dashboards.
                    </p>
                  </div>

                  <ul class="chat-prompts">
                    <li v-for="prompt in starterPrompts" :key="prompt">
                      <button
                        type="button"
                        class="chat-prompt"
                        :disabled="isRunning"
                        @click="onSubmitMessage(prompt)"
                      >
                        {{ prompt }}
                      </button>
                    </li>
                  </ul>

                  <form
                    class="chat-welcome-form"
                    @submit.prevent="onSubmitMessage(modelValue)"
                  >
                    <label for="chat-welcome-input" class="visually-hidden">
                      Ask the copilot
                    </label>
                    <input
                      id="chat-welcome-input"
                      :value="modelValue"
                      :disabled="isRunning"
                      placeholder="Describe the chart or breakdown…"
                      @input="
                        onUpdateModelValue(
                          ($event.target as HTMLInputElement).value,
                        )
                      "
                    />
                    <button
                      type="submit"
                      :disabled="isRunning || modelValue.trim().length === 0"
                    >
                      Ask
                    </button>
                  </form>
                </div>
              </template>
            </CopilotChat>
          </div>
        </div>

        <div
          role="tabpanel"
          aria-labelledby="right-tab-cards"
          class="tb-right-tabpanel"
          :hidden="rightTab !== 'cards'"
        >
          <div class="tb-right-pane-inner tb-cards-pane">
            <section class="tb-right-card">
              <header class="tb-right-card-head">
                <h3>Color Legend</h3>
                <span>
                  {{
                    activeWorksheet.breakdown
                      ? fieldLabel(activeWorksheet.breakdown)
                      : COLOR_ENCODING_LABELS[activeWorksheet.colorEncoding]
                  }}
                </span>
              </header>
              <div
                v-if="resolvedActiveType === 'heatmap'"
                class="tb-gradient-legend"
              >
                <span>Low</span>
                <span class="tb-gradient-bar" aria-hidden="true" />
                <span>High</span>
              </div>
              <ul v-else class="tb-legend-list">
                <li
                  v-for="item in legendItems"
                  :key="item.label"
                  class="tb-legend-item"
                >
                  <span
                    class="tb-legend-swatch"
                    :style="{ background: item.color }"
                    aria-hidden="true"
                  />
                  <span>{{ item.label }}</span>
                </li>
              </ul>
            </section>

            <section class="tb-right-card">
              <header class="tb-right-card-head">
                <h3>Quick Cohort Filters</h3>
                <span>Cohort</span>
              </header>
              <FilterBar
                :filters="activeWorksheet.filters"
                :student-count="data?.kpis.students ?? null"
                :pending="pending"
                @change="applyFilters"
                @reset="resetFilters"
              />
            </section>

            <section class="tb-right-card">
              <header class="tb-right-card-head">
                <h3>Field Filters</h3>
                <span>Any of {{ filterFields.length }} columns</span>
              </header>

              <form class="tb-ff-form" @submit.prevent="addFieldFilter">
                <select v-model="newFilterField" aria-label="Filter column">
                  <option v-for="f in filterFields" :key="f" :value="f">
                    {{ fieldLabel(f) }}
                  </option>
                </select>
                <select v-model="newFilterOp" aria-label="Filter operator">
                  <option value="eq">=</option>
                  <option value="neq">≠</option>
                  <option value="gt">&gt;</option>
                  <option value="gte">≥</option>
                  <option value="lt">&lt;</option>
                  <option value="lte">≤</option>
                </select>
                <input
                  v-model="newFilterValue"
                  type="text"
                  placeholder="Value"
                  aria-label="Filter value"
                />
                <button type="submit" class="tb-ff-add">Add</button>
              </form>

              <ul
                v-if="activeWorksheet.fieldFilters.length > 0"
                class="tb-ff-list"
              >
                <li
                  v-for="(ff, idx) in activeWorksheet.fieldFilters"
                  :key="`rff-${idx}`"
                  class="tb-ff-chip"
                >
                  <span>{{ formatFilterChip(ff) }}</span>
                  <button
                    type="button"
                    aria-label="Remove filter"
                    @click="removeFieldFilter(idx)"
                  >
                    ×
                  </button>
                </li>
              </ul>
            </section>

            <section class="tb-right-card">
              <header class="tb-right-card-head">
                <h3>Parameters</h3>
                <span>Worksheet controls</span>
              </header>

              <div class="tb-param-controls">
                <label class="tb-param-field">
                  <span>Top N groups</span>
                  <select
                    :value="activeWorksheet.topN ?? ''"
                    @change="
                      mutateWorksheet({
                        topN: ($event.target as HTMLSelectElement).value
                          ? Number(($event.target as HTMLSelectElement).value)
                          : null,
                      })
                    "
                  >
                    <option value="">All groups</option>
                    <option v-for="n in [2, 3, 4, 5, 8, 10]" :key="n" :value="n">
                      Top {{ n }}
                    </option>
                  </select>
                </label>

                <label class="tb-param-field">
                  <span>Pass threshold ({{ activeWorksheet.passThreshold }})</span>
                  <input
                    type="range"
                    min="6"
                    max="16"
                    step="1"
                    :value="activeWorksheet.passThreshold"
                    @input="
                      mutateWorksheet({
                        passThreshold: Number(
                          ($event.target as HTMLInputElement).value,
                        ),
                      })
                    "
                  />
                </label>

                <label
                  v-if="resolvedActiveType === 'histogram'"
                  class="tb-param-field"
                >
                  <span>Histogram bins ({{ activeWorksheet.bins }})</span>
                  <input
                    type="range"
                    min="4"
                    max="20"
                    step="1"
                    :value="activeWorksheet.bins"
                    @input="
                      mutateWorksheet({
                        bins: Number(($event.target as HTMLInputElement).value),
                      })
                    "
                  />
                </label>
              </div>
            </section>
          </div>
        </div>
      </aside>
    </div>

    <SheetTabs
      class="ask-sheet-tabs"
      :tabs="sheetTabs"
      :active-id="activeTabId"
      @select="selectSheetTab"
      @new-worksheet="createWorksheet()"
    />

    <StatusBar
      class="ask-status"
      :marks="visibleMarkCount"
      :rows="statusRows"
      :columns="statusColumns"
      :aggregate-summary="aggregateSummary"
      :data-source="dataSource"
      :pending="pending"
    />

    <dialog ref="helpDialogEl" class="tb-help-dialog" aria-labelledby="help-title">
      <div class="tb-help-body">
        <header class="tb-help-head">
          <h2 id="help-title">Worksheet &amp; Copilot Guide</h2>
          <button
            type="button"
            class="tb-help-close"
            aria-label="Close guide"
            @click="helpDialogEl?.close()"
          >
            ×
          </button>
        </header>
        <ul class="tb-help-list">
          <li>
            <strong>13 Dynamic Charts:</strong> Open <em>Show Me</em> or use the
            Marks card to switch between Bar, Stacked Bar, Line, Area, Scatter
            (student or group), Pie/Donut, 2D Heatmap, Treemap, Histogram, Box
            Plot, Lollipop, and Pivot Text.
          </li>
          <li>
            <strong>2D Breakdowns:</strong> Drag any dimension onto the Split pill
            or select it in the Marks card to split bars, lines, heatmaps,
            histograms, or pivot tables.
          </li>
          <li>
            <strong>Any-Column Filters:</strong> Open the <em>Cards</em> tab on
            the right to add filters on any of the {{ fields.columns.length }} dataset columns.
          </li>
          <li>
            <strong>Conversation &amp; Multi-Chart Dashboards:</strong> Ask in
            plain language to generate charts or compose a multi-chart Dashboard.
          </li>
        </ul>
      </div>
    </dialog>
  </div>
</template>
