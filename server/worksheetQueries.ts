import { z } from "zod";
import {
  dimensionSchema,
  filtersSchema,
  type Filters,
  type Kpis,
} from "../src/lib/dashboard";
import {
  NUMERIC_FIELD_LABELS,
  WORKSHEET_MEASURE_LABELS,
  fieldFilterSchema,
  granularitySchema,
  markTypeSchema,
  numericFieldSchema,
  worksheetMeasureSchema,
  type BoxPlotGroup,
  type FieldFilter,
  type FilterField,
  type HistogramBin,
  type NumericField,
  type ScatterPoint,
  type ScatterRegression,
  type WorksheetGroupRow,
  type WorksheetMatrixCell,
  type WorksheetMeasure,
  type WorksheetQueryRequest,
  type WorksheetQueryResponse,
} from "../src/lib/worksheet";
import { pool } from "./db";
import { DIMENSION_COLUMNS, formatDimensionValue } from "./queries";

export const worksheetQueryRequestSchema = z.object({
  dimension: dimensionSchema.default("studytime"),
  breakdown: dimensionSchema.nullable().default(null),
  measure: worksheetMeasureSchema.default("avgG3"),
  xMeasure: worksheetMeasureSchema.default("passRate"),
  xField: numericFieldSchema.default("g1"),
  yField: numericFieldSchema.default("g3"),
  metricField: numericFieldSchema.default("g3"),
  chartType: markTypeSchema.default("automatic"),
  granularity: granularitySchema.default("student"),
  bins: z.number().int().min(2).max(25).default(10),
  filters: filtersSchema.default({ school: "all", sex: "all", support: "all" }),
  fieldFilters: z.array(fieldFilterSchema).max(12).default([]),
});

type ColumnMeta = { col: string; kind: "text" | "bool" | "num" };

const ALL_COLUMN_META: Record<FilterField, ColumnMeta> = {
  school: { col: "school", kind: "text" },
  sex: { col: "sex", kind: "text" },
  age: { col: "age", kind: "num" },
  address: { col: "address", kind: "text" },
  famsize: { col: "famsize", kind: "text" },
  pstatus: { col: "pstatus", kind: "text" },
  medu: { col: "medu", kind: "num" },
  fedu: { col: "fedu", kind: "num" },
  mjob: { col: "mjob", kind: "text" },
  fjob: { col: "fjob", kind: "text" },
  reason: { col: "reason", kind: "text" },
  guardian: { col: "guardian", kind: "text" },
  traveltime: { col: "traveltime", kind: "num" },
  studytime: { col: "studytime", kind: "num" },
  failures: { col: "failures", kind: "num" },
  schoolsup: { col: "schoolsup", kind: "bool" },
  famsup: { col: "famsup", kind: "bool" },
  paid: { col: "paid", kind: "bool" },
  activities: { col: "activities", kind: "bool" },
  nursery: { col: "nursery", kind: "bool" },
  higher: { col: "higher", kind: "bool" },
  internet: { col: "internet", kind: "bool" },
  romantic: { col: "romantic", kind: "bool" },
  famrel: { col: "famrel", kind: "num" },
  freetime: { col: "freetime", kind: "num" },
  goout: { col: "goout", kind: "num" },
  dalc: { col: "dalc", kind: "num" },
  walc: { col: "walc", kind: "num" },
  health: { col: "health", kind: "num" },
  absences: { col: "absences", kind: "num" },
  g1: { col: "g1", kind: "num" },
  g2: { col: "g2", kind: "num" },
  g3: { col: "g3", kind: "num" },
};

const NUMERIC_COLUMNS: Record<NumericField, string> = {
  g3: "g3",
  g2: "g2",
  g1: "g1",
  absences: "absences",
  age: "age",
  failures: "failures",
  studytime: "studytime",
  traveltime: "traveltime",
  medu: "medu",
  fedu: "fedu",
  famrel: "famrel",
  freetime: "freetime",
  goout: "goout",
  dalc: "dalc",
  walc: "walc",
  health: "health",
};

const MEASURE_KEYS: Record<
  WorksheetMeasure,
  keyof Omit<WorksheetGroupRow, "key" | "label" | "value">
> = {
  students: "students",
  avgG3: "avgG3",
  passRate: "passRate",
  avgAbsences: "avgAbsences",
  avgG1: "avgG1",
  avgG2: "avgG2",
  medianG3: "medianG3",
  avgFailures: "avgFailures",
  totalAbsences: "totalAbsences",
};

function coerceSingleValue(
  kind: ColumnMeta["kind"],
  raw: string | number | boolean,
): string | number | boolean | null {
  if (kind === "bool") {
    if (typeof raw === "boolean") return raw;
    const s = String(raw).trim().toLowerCase();
    if (s === "true" || s === "yes" || s === "1") return true;
    if (s === "false" || s === "no" || s === "0") return false;
    return null;
  }
  if (kind === "num") {
    const n = typeof raw === "number" ? raw : Number(String(raw).trim());
    return Number.isFinite(n) ? n : null;
  }
  return String(raw).trim();
}

function buildDynamicWhere(
  filters: Filters,
  fieldFilters: readonly FieldFilter[],
): { sql: string; params: unknown[] } {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filters.school !== "all") {
    params.push(filters.school);
    clauses.push(`school = $${params.length}`);
  }
  if (filters.sex !== "all") {
    params.push(filters.sex);
    clauses.push(`sex = $${params.length}`);
  }
  if (filters.support !== "all") {
    clauses.push(
      filters.support === "schoolsup" ? "schoolsup = true" : "famsup = true",
    );
  }

  for (const ff of fieldFilters) {
    const meta = ALL_COLUMN_META[ff.field];
    if (!meta) continue;

    if (ff.op === "in") {
      const arr = Array.isArray(ff.value) ? ff.value : [ff.value];
      const coerced = arr
        .map((v) => coerceSingleValue(meta.kind, v))
        .filter((v): v is string | number | boolean => v !== null);
      if (coerced.length === 0) continue;
      params.push(coerced);
      clauses.push(`${meta.col} = ANY($${params.length})`);
      continue;
    }

    const singleRaw = Array.isArray(ff.value) ? ff.value[0] : ff.value;
    if (singleRaw === undefined) continue;
    const coerced = coerceSingleValue(meta.kind, singleRaw);
    if (coerced === null) continue;

    if ((ff.op === "gt" || ff.op === "gte" || ff.op === "lt" || ff.op === "lte") && meta.kind !== "num") {
      continue;
    }

    const opSql =
      ff.op === "eq"
        ? "="
        : ff.op === "neq"
          ? "<>"
          : ff.op === "gt"
            ? ">"
            : ff.op === "gte"
              ? ">="
              : ff.op === "lt"
                ? "<"
                : "<=";
    params.push(coerced);
    clauses.push(`${meta.col} ${opSql} $${params.length}`);
  }

  return {
    sql: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

type AggregateDbRow = {
  students: number;
  avg_g3: number | null;
  pass_rate: number | null;
  avg_absences: number | null;
  avg_g1: number | null;
  avg_g2: number | null;
  median_g3: number | null;
  avg_failures: number | null;
  total_absences: number;
};

type GroupDbRow = AggregateDbRow & {
  group_key: string | number | boolean;
};

type MatrixDbRow = AggregateDbRow & {
  row_key: string | number | boolean;
  col_key: string | number | boolean;
};

const AGGREGATE_SELECT_SQL = `
  count(*)::int AS students,
  round(avg(g3)::numeric, 2)::float8 AS avg_g3,
  round((100.0 * avg((g3 >= 10)::int))::numeric, 1)::float8 AS pass_rate,
  round(avg(absences)::numeric, 1)::float8 AS avg_absences,
  round(avg(g1)::numeric, 2)::float8 AS avg_g1,
  round(avg(g2)::numeric, 2)::float8 AS avg_g2,
  round((percentile_cont(0.5) WITHIN GROUP (ORDER BY g3))::numeric, 2)::float8 AS median_g3,
  round(avg(failures)::numeric, 2)::float8 AS avg_failures,
  coalesce(sum(absences), 0)::int AS total_absences
`;

function pickMeasureValue(
  row: Omit<WorksheetGroupRow, "key" | "label" | "value">,
  measure: WorksheetMeasure,
): number | null {
  return row[MEASURE_KEYS[measure]];
}

function mapAggRow(row: AggregateDbRow) {
  return {
    students: row.students,
    avgG3: row.avg_g3,
    passRate: row.pass_rate,
    avgAbsences: row.avg_absences,
    avgG1: row.avg_g1,
    avgG2: row.avg_g2,
    medianG3: row.median_g3,
    avgFailures: row.avg_failures,
    totalAbsences: row.total_absences,
  };
}

function computeRegression(
  pts: readonly { x: number; y: number }[],
): ScatterRegression | null {
  const n = pts.length;
  if (n < 2) return null;
  let sumX = 0;
  let sumY = 0;
  for (const p of pts) {
    sumX += p.x;
    sumY += p.y;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let sXX = 0;
  let sYY = 0;
  let sXY = 0;
  for (const p of pts) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    sXX += dx * dx;
    sYY += dy * dy;
    sXY += dx * dy;
  }
  if (sXX <= 0) return null;
  const slope = sXY / sXX;
  const intercept = meanY - slope * meanX;
  const r2 = sYY > 0 ? Math.min(1, Math.max(0, (sXY * sXY) / (sXX * sYY))) : 1;
  return {
    slope: Math.round(slope * 1000) / 1000,
    intercept: Math.round(intercept * 1000) / 1000,
    r2: Math.round(r2 * 1000) / 1000,
  };
}

async function queryHistogram(
  req: WorksheetQueryRequest,
  where: { sql: string; params: unknown[] },
): Promise<WorksheetQueryResponse["histogram"]> {
  const col = NUMERIC_COLUMNS[req.metricField];
  const statsRes = await pool.query<{
    min_val: number | null;
    max_val: number | null;
    mean_val: number | null;
    cnt: number;
  }>(
    `SELECT min(${col})::float8 AS min_val, max(${col})::float8 AS max_val, round(avg(${col})::numeric, 2)::float8 AS mean_val, count(${col})::int AS cnt FROM maths ${where.sql}`,
    where.params,
  );
  const stats = statsRes.rows[0];
  if (!stats || stats.cnt === 0 || stats.min_val === null || stats.max_val === null) {
    return { field: req.metricField, mean: null, bins: [] };
  }

  const minVal = stats.min_val;
  const maxVal = stats.max_val;
  const breakdownCol = req.breakdown ? DIMENSION_COLUMNS[req.breakdown] : null;
  const isDiscreteSmall =
    Number.isInteger(minVal) &&
    Number.isInteger(maxVal) &&
    maxVal - minVal + 1 <= req.bins;

  if (isDiscreteSmall) {
    const selectSlice = breakdownCol
      ? `${breakdownCol} AS slice_key,`
      : `'all' AS slice_key,`;
    const groupSlice = breakdownCol ? `, slice_key` : "";
    const res = await pool.query<{
      bin_val: number;
      slice_key: string | number | boolean;
      cnt: number;
    }>(
      `SELECT ${col}::int AS bin_val, ${selectSlice} count(*)::int AS cnt FROM maths ${where.sql} GROUP BY bin_val${groupSlice} ORDER BY bin_val`,
      where.params,
    );

    const binMap = new Map<number, HistogramBin>();
    for (let v = minVal; v <= maxVal; v++) {
      binMap.set(v, {
        label: String(v),
        lo: v,
        hi: v,
        count: 0,
        slices: [],
      });
    }
    for (const row of res.rows) {
      const bin = binMap.get(row.bin_val);
      if (!bin) continue;
      bin.count += row.cnt;
      if (req.breakdown) {
        bin.slices.push({
          seriesKey: String(row.slice_key),
          seriesLabel: formatDimensionValue(req.breakdown, row.slice_key),
          count: row.cnt,
        });
      }
    }
    return {
      field: req.metricField,
      mean: stats.mean_val,
      bins: Array.from(binMap.values()),
    };
  }

  if (minVal === maxVal) {
    return {
      field: req.metricField,
      mean: stats.mean_val,
      bins: [
        {
          label: String(minVal),
          lo: minVal,
          hi: maxVal,
          count: stats.cnt,
          slices: [],
        },
      ],
    };
  }

  const numBins = req.bins;
  const hiExclusive = maxVal + 0.0001;
  const pLo = where.params.length + 1;
  const pHi = where.params.length + 2;
  const pBins = where.params.length + 3;
  const bucketExpr = `width_bucket(${col}::float8, $${pLo}::float8, $${pHi}::float8, $${pBins}::int)`;
  const selectSlice = breakdownCol
    ? `${breakdownCol} AS slice_key,`
    : `'all' AS slice_key,`;
  const groupSlice = breakdownCol ? `, slice_key` : "";

  const res = await pool.query<{
    bucket: number;
    slice_key: string | number | boolean;
    cnt: number;
  }>(
    `SELECT ${bucketExpr} AS bucket, ${selectSlice} count(*)::int AS cnt FROM maths ${where.sql} GROUP BY bucket${groupSlice} ORDER BY bucket`,
    [...where.params, minVal, hiExclusive, numBins],
  );

  const span = maxVal - minVal;
  const bins: HistogramBin[] = Array.from({ length: numBins }, (_, i) => {
    const lo = Math.round((minVal + (i * span) / numBins) * 10) / 10;
    const hi = Math.round((minVal + ((i + 1) * span) / numBins) * 10) / 10;
    return {
      label: `${lo}–${hi}`,
      lo,
      hi,
      count: 0,
      slices: [],
    };
  });

  for (const row of res.rows) {
    const idx = Math.max(0, Math.min(numBins - 1, row.bucket - 1));
    const bin = bins[idx];
    if (!bin) continue;
    bin.count += row.cnt;
    if (req.breakdown) {
      bin.slices.push({
        seriesKey: String(row.slice_key),
        seriesLabel: formatDimensionValue(req.breakdown, row.slice_key),
        count: row.cnt,
      });
    }
  }

  return {
    field: req.metricField,
    mean: stats.mean_val,
    bins,
  };
}

async function queryBoxPlots(
  req: WorksheetQueryRequest,
  where: { sql: string; params: unknown[] },
): Promise<WorksheetQueryResponse["boxplots"]> {
  const dimCol = DIMENSION_COLUMNS[req.dimension];
  const metricCol = NUMERIC_COLUMNS[req.metricField];
  const res = await pool.query<{
    group_key: string | number | boolean;
    cnt: number;
    min_val: number;
    q1_val: number;
    med_val: number;
    q3_val: number;
    max_val: number;
    mean_val: number;
  }>(
    `SELECT
       ${dimCol} AS group_key,
       count(${metricCol})::int AS cnt,
       min(${metricCol})::float8 AS min_val,
       round((percentile_cont(0.25) WITHIN GROUP (ORDER BY ${metricCol}))::numeric, 2)::float8 AS q1_val,
       round((percentile_cont(0.5) WITHIN GROUP (ORDER BY ${metricCol}))::numeric, 2)::float8 AS med_val,
       round((percentile_cont(0.75) WITHIN GROUP (ORDER BY ${metricCol}))::numeric, 2)::float8 AS q3_val,
       max(${metricCol})::float8 AS max_val,
       round(avg(${metricCol})::numeric, 2)::float8 AS mean_val
     FROM maths ${where.sql}
     GROUP BY group_key
     ORDER BY group_key`,
    where.params,
  );

  const groups: BoxPlotGroup[] = res.rows
    .filter((r) => r.cnt > 0)
    .map((r) => ({
      key: String(r.group_key),
      label: formatDimensionValue(req.dimension, r.group_key),
      count: r.cnt,
      min: r.min_val,
      q1: r.q1_val,
      median: r.med_val,
      q3: r.q3_val,
      max: r.max_val,
      mean: r.mean_val,
    }));

  return { field: req.metricField, groups };
}

async function queryStudentScatter(
  req: WorksheetQueryRequest,
  where: { sql: string; params: unknown[] },
): Promise<WorksheetQueryResponse["scatter"]> {
  const xCol = NUMERIC_COLUMNS[req.xField];
  const yCol = NUMERIC_COLUMNS[req.yField];
  const colorDim = req.breakdown ?? req.dimension;
  const colorCol = DIMENSION_COLUMNS[colorDim];

  const res = await pool.query<{
    x_val: number;
    y_val: number;
    color_key: string | number | boolean;
    school: string;
    sex: string;
    age: number;
  }>(
    `SELECT
       ${xCol}::float8 AS x_val,
       ${yCol}::float8 AS y_val,
       ${colorCol} AS color_key,
       school,
       sex,
       age
     FROM maths ${where.sql}
     LIMIT 400`,
    where.params,
  );

  const points: ScatterPoint[] = res.rows.map((row, index) => {
    const seriesLabel = formatDimensionValue(colorDim, row.color_key);
    return {
      id: `s-${index}`,
      label: `Student #${index + 1} (${row.school}, ${row.sex}, age ${row.age})`,
      x: row.x_val,
      y: row.y_val,
      size: 1,
      seriesKey: String(row.color_key),
      seriesLabel,
      details: `${NUMERIC_FIELD_LABELS[req.xField]}: ${row.x_val} · ${NUMERIC_FIELD_LABELS[req.yField]}: ${row.y_val}`,
    };
  });

  return {
    granularity: "student",
    xLabel: NUMERIC_FIELD_LABELS[req.xField],
    yLabel: NUMERIC_FIELD_LABELS[req.yField],
    points,
    regression: computeRegression(points),
  };
}

export async function getWorksheetData(
  req: WorksheetQueryRequest,
): Promise<WorksheetQueryResponse> {
  const where = buildDynamicWhere(req.filters, req.fieldFilters);
  const dimCol = DIMENSION_COLUMNS[req.dimension];

  const [kpiRes, groupRes, matrixRes, histogram, boxplots, studentScatter] =
    await Promise.all([
      pool.query<AggregateDbRow>(
        `SELECT ${AGGREGATE_SELECT_SQL} FROM maths ${where.sql}`,
        where.params,
      ),
      pool.query<GroupDbRow>(
        `SELECT ${dimCol} AS group_key, ${AGGREGATE_SELECT_SQL}
         FROM maths ${where.sql}
         GROUP BY group_key
         ORDER BY group_key`,
        where.params,
      ),
      req.breakdown
        ? pool.query<MatrixDbRow>(
            `SELECT
               ${dimCol} AS row_key,
               ${DIMENSION_COLUMNS[req.breakdown]} AS col_key,
               ${AGGREGATE_SELECT_SQL}
             FROM maths ${where.sql}
             GROUP BY row_key, col_key
             ORDER BY row_key, col_key`,
            where.params,
          )
        : Promise.resolve(null),
      req.chartType === "histogram"
        ? queryHistogram(req, where)
        : Promise.resolve(null),
      req.chartType === "boxplot"
        ? queryBoxPlots(req, where)
        : Promise.resolve(null),
      req.chartType === "scatter" && req.granularity === "student"
        ? queryStudentScatter(req, where)
        : Promise.resolve(null),
    ]);

  const kpiRow = kpiRes.rows[0];
  const kpis: Kpis = {
    students: kpiRow?.students ?? 0,
    avgG3: kpiRow?.avg_g3 ?? null,
    passRate: kpiRow?.pass_rate ?? null,
    avgAbsences: kpiRow?.avg_absences ?? null,
  };

  const groups: WorksheetGroupRow[] = groupRes.rows.map((row) => {
    const base = mapAggRow(row);
    return {
      key: String(row.group_key),
      label: formatDimensionValue(req.dimension, row.group_key),
      ...base,
      value: pickMeasureValue(base, req.measure),
    };
  });

  const matrix: WorksheetMatrixCell[] = [];
  const seriesMap = new Map<string, string>();
  if (matrixRes && req.breakdown) {
    for (const row of matrixRes.rows) {
      const base = mapAggRow(row);
      const colKey = String(row.col_key);
      const colLabel = formatDimensionValue(req.breakdown, row.col_key);
      seriesMap.set(colKey, colLabel);
      matrix.push({
        rowKey: String(row.row_key),
        rowLabel: formatDimensionValue(req.dimension, row.row_key),
        colKey,
        colLabel,
        ...base,
        value: pickMeasureValue(base, req.measure),
      });
    }
  }

  const breakdownSeries = Array.from(seriesMap.entries()).map(([key, label]) => ({
    key,
    label,
  }));

  let scatter = studentScatter;
  if (req.chartType === "scatter" && req.granularity === "group") {
    const points: ScatterPoint[] = groups
      .map((g) => {
        const x = pickMeasureValue(g, req.xMeasure);
        const y = pickMeasureValue(g, req.measure);
        if (x === null || y === null) return null;
        return {
          id: g.key,
          label: g.label,
          x,
          y,
          size: g.students,
          seriesKey: g.key,
          seriesLabel: g.label,
          details: `${g.students} students`,
        };
      })
      .filter((p): p is ScatterPoint => p !== null);

    scatter = {
      granularity: "group",
      xLabel: WORKSHEET_MEASURE_LABELS[req.xMeasure],
      yLabel: WORKSHEET_MEASURE_LABELS[req.measure],
      points,
      regression: computeRegression(points),
    };
  }

  return {
    kpis,
    groups,
    matrix,
    breakdownSeries,
    histogram,
    boxplots,
    scatter,
  };
}
