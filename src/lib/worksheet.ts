import { z } from "zod";
import {
  DEFAULT_FILTERS,
  type AnalysisQuery,
  type FilterKey,
  type Filters,
  type Kpis,
} from "./dashboard";
import type { TableFields } from "./schema";

/** Views AnalysisExplorer (home dashboard) can render. */
export type ExplorerView = "bars" | "bubble" | "slope";

/** All 13 chart / mark types supported by the worksheet engine. */
export const markTypeSchema = z.enum([
  "automatic",
  "bar",
  "stacked-bar",
  "line",
  "area",
  "scatter",
  "pie",
  "heatmap",
  "treemap",
  "histogram",
  "boxplot",
  "lollipop",
  "text",
]);

export type MarkType = z.infer<typeof markTypeSchema>;

/** Concrete (non-automatic) chart types rendered by DynamicChart. */
export type ConcreteChartType = Exclude<MarkType, "automatic">;

export const MARK_TYPES: readonly MarkType[] = markTypeSchema.options;

export const MARK_TYPE_LABELS: Record<MarkType, string> = {
  automatic: "Automatic",
  bar: "Bar",
  "stacked-bar": "Stacked Bar",
  line: "Line",
  area: "Area",
  scatter: "Scatter / Bubble",
  pie: "Pie / Donut",
  heatmap: "Heatmap",
  treemap: "Treemap",
  histogram: "Histogram",
  boxplot: "Box Plot",
  lollipop: "Lollipop",
  text: "Text / Pivot",
};

export const MARK_TYPE_META: Record<
  MarkType,
  { title: string; hint: string }
> = {
  automatic: {
    title: "Automatic",
    hint: "Smart pick from fields",
  },
  bar: {
    title: "Bar Chart",
    hint: "1 Dim (+ optional split)",
  },
  "stacked-bar": {
    title: "Stacked Bar",
    hint: "Dimension × Breakdown",
  },
  line: {
    title: "Line Chart",
    hint: "Series or G1→G2→G3",
  },
  area: {
    title: "Area Chart",
    hint: "Cumulative trend",
  },
  scatter: {
    title: "Scatter / Bubble",
    hint: "Student X vs Y or Group",
  },
  pie: {
    title: "Pie / Donut",
    hint: "Part-to-whole share",
  },
  heatmap: {
    title: "2D Heatmap",
    hint: "Dimension × Breakdown",
  },
  treemap: {
    title: "Treemap",
    hint: "Proportional area tiles",
  },
  histogram: {
    title: "Histogram",
    hint: "Numeric distribution",
  },
  boxplot: {
    title: "Box Plot",
    hint: "Min / Q1 / Med / Q3 / Max",
  },
  lollipop: {
    title: "Lollipop",
    hint: "Clean ranked dots",
  },
  text: {
    title: "Text / Pivot",
    hint: "1D metrics or 2D matrix",
  },
};

export function normalizeMarkType(value: string): MarkType {
  if (value === "circle") return "scatter";
  const parsed = markTypeSchema.safeParse(value);
  return parsed.success ? parsed.data : "automatic";
}

export const worksheetMeasureSchema = z.enum([
  "students",
  "avgG3",
  "passRate",
  "avgAbsences",
  "avgG1",
  "avgG2",
  "medianG3",
  "avgFailures",
  "totalAbsences",
]);

export type WorksheetMeasure = z.infer<typeof worksheetMeasureSchema>;

export const WORKSHEET_MEASURE_LABELS: Record<WorksheetMeasure, string> = {
  students: "Students",
  avgG3: "Average final grade",
  passRate: "Pass rate",
  avgAbsences: "Average absences",
  avgG1: "Average first-period grade",
  avgG2: "Average second-period grade",
  medianG3: "Median final grade",
  avgFailures: "Average failures",
  totalAbsences: "Total absences",
};

export const WORKSHEET_MEASURE_PILL_LABELS: Record<WorksheetMeasure, string> = {
  students: "CNT(Students)",
  avgG3: "AVG(Final grade)",
  passRate: "AVG(Pass rate)",
  avgAbsences: "AVG(Absences)",
  avgG1: "AVG(G1)",
  avgG2: "AVG(G2)",
  medianG3: "MED(Final grade)",
  avgFailures: "AVG(Failures)",
  totalAbsences: "SUM(Absences)",
};


export const fieldFilterOpSchema = z.enum([
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "in",
]);

export type FieldFilterOp = z.infer<typeof fieldFilterOpSchema>;

export const fieldFilterValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.union([z.string(), z.number(), z.boolean()])),
]);

export const fieldFilterSchema = z.object({
  field: z.string().min(1),
  op: fieldFilterOpSchema,
  value: fieldFilterValueSchema,
});

export type FieldFilter = z.infer<typeof fieldFilterSchema>;

export const granularitySchema = z.enum(["group", "student"]);
export type Granularity = z.infer<typeof granularitySchema>;

export const sortOrderSchema = z.enum(["none", "desc", "asc"]);
export type SortOrder = z.infer<typeof sortOrderSchema>;

export const fitModeSchema = z.enum([
  "standard",
  "fit-width",
  "fit-height",
  "entire-view",
]);
export type FitMode = z.infer<typeof fitModeSchema>;

export const FIT_MODE_LABELS: Record<FitMode, string> = {
  standard: "Standard",
  "fit-width": "Fit Width",
  "fit-height": "Fit Height",
  "entire-view": "Entire View",
};

export const colorEncodingSchema = z.enum(["threshold", "group", "uniform"]);
export type ColorEncoding = z.infer<typeof colorEncodingSchema>;

export const COLOR_ENCODING_LABELS: Record<ColorEncoding, string> = {
  threshold: "Pass threshold",
  group: "Group color",
  uniform: "Single blue",
};

export type PageDimension = "none" | "school" | "sex";
export type RightPanelTab = "conversation" | "cards";
export type SidebarTab = "data" | "analytics";
export type SheetKind = "datasource" | "worksheet" | "dashboard";

export const DEFAULT_ANALYSIS: AnalysisQuery = {
  dimension: "studytime",
  measure: "avgG3",
};

export type WorksheetConfig = {
  id: string;
  name: string;
  populated: boolean;
  dimension: string;
  breakdown: string | null;
  measure: WorksheetMeasure;
  xMeasure: WorksheetMeasure;
  xField: string;
  yField: string;
  metricField: string;
  granularity: Granularity;
  bins: number;
  filters: Filters;
  fieldFilters: FieldFilter[];
  swapped: boolean;
  markType: MarkType;
  sort: SortOrder;
  fit: FitMode;
  colorEncoding: ColorEncoding;
  stackedNormalized: boolean;
  donut: boolean;
  lineTrajectory: boolean;
  showLabels: boolean;
  sizeByStudents: boolean;
  showTooltip: boolean;
  showAverageLine: boolean;
  showPassLine: boolean;
  showTrendLine: boolean;
  showTotals: boolean;
  topN: number | null;
  passThreshold: number;
  pageBy: PageDimension;
  pageIndex: number;
  customTitle: string | null;
};

function defaultField(
  fields: TableFields,
  preferred: string,
  available: readonly string[],
): string {
  return available.includes(preferred) ? preferred : (available[0] ?? "");
}

export function createDefaultWorksheet(
  id: string,
  name: string,
  fields: TableFields,
): WorksheetConfig {
  return {
    id,
    name,
    populated: false,
    dimension: defaultField(fields, "studytime", fields.dimensions),
    breakdown: null,
    measure: "avgG3",
    xMeasure: "passRate",
    xField: defaultField(fields, "g1", fields.numericFields),
    yField: defaultField(fields, "g3", fields.numericFields),
    metricField: defaultField(fields, "g3", fields.numericFields),
    granularity: "student",
    bins: 10,
    filters: { ...DEFAULT_FILTERS },
    fieldFilters: [],
    swapped: false,
    markType: "automatic",
    sort: "none",
    fit: "standard",
    colorEncoding: "threshold",
    stackedNormalized: false,
    donut: false,
    lineTrajectory: false,
    showLabels: true,
    sizeByStudents: true,
    showTooltip: true,
    showAverageLine: false,
    showPassLine: true,
    showTrendLine: true,
    showTotals: true,
    topN: null,
    passThreshold: 10,
    pageBy: "none",
    pageIndex: 0,
    customTitle: null,
  };
}

export function cloneWorksheetConfig(cfg: WorksheetConfig): WorksheetConfig {
  return {
    ...cfg,
    filters: { ...cfg.filters },
    fieldFilters: cfg.fieldFilters.map((f) => ({
      ...f,
      value: Array.isArray(f.value) ? [...f.value] : f.value,
    })),
  };
}

export function resolveAutoChartType(
  cfg: WorksheetConfig,
  groupCount = 0,
  seriesCount = 0,
): ConcreteChartType {
  if (cfg.markType !== "automatic") return cfg.markType;
  if (cfg.breakdown && seriesCount > 1) {
    return seriesCount <= 5 && groupCount <= 8 ? "bar" : "heatmap";
  }
  if (groupCount > 8) return "lollipop";
  return "bar";
}

/* ── Dynamic Worksheet API types ─────────────────────────────────────── */

export type WorksheetQueryRequest = {
  dimension: string;
  breakdown: string | null;
  measure: WorksheetMeasure;
  xMeasure: WorksheetMeasure;
  xField: string;
  yField: string;
  metricField: string;
  chartType: MarkType;
  granularity: Granularity;
  bins: number;
  filters: Filters;
  fieldFilters: FieldFilter[];
};

export type WorksheetGroupRow = {
  key: string;
  label: string;
  students: number;
  avgG3: number | null;
  passRate: number | null;
  avgAbsences: number | null;
  avgG1: number | null;
  avgG2: number | null;
  medianG3: number | null;
  avgFailures: number | null;
  totalAbsences: number;
  value: number | null;
};

export type WorksheetMatrixCell = {
  rowKey: string;
  rowLabel: string;
  colKey: string;
  colLabel: string;
  students: number;
  avgG3: number | null;
  passRate: number | null;
  avgAbsences: number | null;
  avgG1: number | null;
  avgG2: number | null;
  medianG3: number | null;
  avgFailures: number | null;
  totalAbsences: number;
  value: number | null;
};

export type HistogramBinSlice = {
  seriesKey: string;
  seriesLabel: string;
  count: number;
};

export type HistogramBin = {
  label: string;
  lo: number;
  hi: number;
  count: number;
  slices: HistogramBinSlice[];
};

export type BoxPlotGroup = {
  key: string;
  label: string;
  count: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  mean: number;
};

export type ScatterPoint = {
  id: string;
  label: string;
  x: number;
  y: number;
  size: number;
  seriesKey: string;
  seriesLabel: string;
  details: string;
};

export type ScatterRegression = {
  slope: number;
  intercept: number;
  r2: number;
};

export type WorksheetQueryResponse = {
  kpis: Kpis;
  groups: WorksheetGroupRow[];
  matrix: WorksheetMatrixCell[];
  breakdownSeries: { key: string; label: string }[];
  histogram: {
    field: string;
    mean: number | null;
    bins: HistogramBin[];
  } | null;
  boxplots: {
    field: string;
    groups: BoxPlotGroup[];
  } | null;
  scatter: {
    granularity: Granularity;
    xLabel: string;
    yLabel: string;
    points: ScatterPoint[];
    regression: ScatterRegression | null;
  } | null;
};

export interface SheetTab {
  id: string;
  label: string;
  kind: SheetKind;
}

export interface MenuCommand {
  id: string;
  label: string;
  disabled?: boolean;
  checked?: boolean;
  separatorBefore?: boolean;
}

export interface MenuDefinition {
  label: string;
  commands: readonly MenuCommand[];
}

/* ── Component contracts ───────────────────────────────────────────────
   Every worksheet/*.vue component declares its props and emits from these
   types. The integrator builds the same objects, so a mismatch fails
   `vue-tsc` instead of failing silently at runtime. */

export interface MenuBarProps {
  menus: readonly MenuDefinition[];
}

export interface MenuBarEmits {
  command: [id: string];
}

export interface ToolbarProps {
  pending: boolean;
  canUndo: boolean;
  canRedo: boolean;
  canReset: boolean;
  swapped: boolean;
  sort: SortOrder;
  showLabels: boolean;
  fit: FitMode;
  showDataPane: boolean;
  showRightPanel: boolean;
  presentation: boolean;
  isWorksheet: boolean;
}

export interface ToolbarEmits {
  undo: [];
  redo: [];
  refresh: [];
  "clear-sheet": [];
  "new-worksheet": [];
  swap: [];
  "set-sort": [order: SortOrder];
  "toggle-labels": [];
  "set-fit": [fit: FitMode];
  "toggle-data-pane": [];
  "toggle-right-panel": [];
  "toggle-presentation": [];
}

export interface DataPaneProps {
  activeTab: SidebarTab;
  dimensions: readonly string[];
  measures: readonly WorksheetMeasure[];
  activeDimension: string;
  activeMeasure: WorksheetMeasure;
  activeBreakdown: string | null;
  dataSource: string;
  showAverageLine: boolean;
  showPassLine: boolean;
  showTrendLine: boolean;
  showTotals: boolean;
  markType: MarkType;
  topN: number | null;
  passThreshold: number;
}

export interface DataPaneEmits {
  "update:activeTab": [tab: SidebarTab];
  "pick-dimension": [dimension: string];
  "pick-measure": [measure: WorksheetMeasure];
  "toggle-average-line": [];
  "toggle-pass-line": [];
  "toggle-trend-line": [];
  "toggle-totals": [];
  "set-mark-type": [markType: MarkType];
  "open-cards": [];
}

export interface CardsColumnProps {
  worksheet: WorksheetConfig;
  pending: boolean;
}

export interface CardsColumnEmits {
  "update-worksheet": [patch: Partial<WorksheetConfig>];
  "update-filters": [patch: Partial<Filters>];
  "clear-filter": [key: FilterKey];
  "remove-field-filter": [index: number];
  "clear-all-filters": [];
  "edit-filters": [];
}

export interface ShelvesBarProps {
  worksheet: WorksheetConfig;
  pending: boolean;
}

export interface ShelvesBarEmits {
  "pick-dimension": [dimension: string];
  "pick-measure": [measure: WorksheetMeasure];
  "update-worksheet": [patch: Partial<WorksheetConfig>];
  swap: [];
  "cycle-sort": [];
}

export interface ShowMeProps {
  markType: MarkType;
  disabled?: boolean;
}

export interface ShowMeEmits {
  "update:markType": [value: MarkType];
}

export interface WorksheetCanvasProps {
  worksheet: WorksheetConfig;
  data: WorksheetQueryResponse | null;
  pending: boolean;
  error: string | null;
}

export interface WorksheetCanvasEmits {
  retry: [];
  "load-default": [];
  "update-worksheet": [patch: Partial<WorksheetConfig>];
}

export interface DataSourceViewProps {
  dataSource: string;
  worksheet: WorksheetConfig;
  data: WorksheetQueryResponse | null;
  pending: boolean;
}

export interface DataSourceViewEmits {
  refresh: [];
  "open-worksheet": [];
}

export interface SheetTabsProps {
  tabs: readonly SheetTab[];
  activeId: string;
}

export interface SheetTabsEmits {
  select: [id: string];
  "new-worksheet": [];
}

export interface StatusBarProps {
  marks: number | null;
  rows: number | null;
  columns: number | null;
  aggregateSummary: string | null;
  dataSource: string;
  pending: boolean;
}
