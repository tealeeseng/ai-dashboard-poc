import { z } from "zod";
import {
  filtersSchema,
  type Filters,
  type Kpis,
} from "../src/lib/dashboard";
import type { ColumnKind, TableFields } from "../src/lib/schema";
import {
  WORKSHEET_MEASURE_LABELS,
  fieldFilterOpSchema,
  fieldFilterValueSchema,
  granularitySchema,
  markTypeSchema,
  worksheetMeasureSchema,
  type BoxPlotGroup,
  type FieldFilter,
  type HistogramBin,
  type ScatterPoint,
  type ScatterRegression,
  type WorksheetGroupRow,
  type WorksheetMatrixCell,
  type WorksheetMeasure,
  type WorksheetQueryRequest,
  type WorksheetQueryResponse,
} from "../src/lib/worksheet";
import { pool } from "./db";
import { formatDimensionValue } from "./queries";
import { quoteIdentifier } from "./schema";

function allowedFieldSchema(names: readonly string[], label: string) {
  const allowed = new Set(names);
  return z.string().refine((value) => allowed.has(value), {
    message: `${label} must be a column in this table (allowed: ${names.join(", ")})`,
  });
}

function preferredField(names: readonly string[], preferred: string): string {
  return names.includes(preferred) ? preferred : (names[0] ?? "");
}

export function buildWorksheetQueryRequestSchema(fields: TableFields) {
  const dimension = allowedFieldSchema(fields.dimensions, "dimension");
  const numeric = allowedFieldSchema(fields.numericFields, "numeric field");
  const filter = allowedFieldSchema(fields.filterFields, "filter field");

  return z.object({
    dimension: dimension.default(preferredField(fields.dimensions, "studytime")),
    breakdown: dimension.nullable().default(null),
    measure: worksheetMeasureSchema.default("avgG3"),
    xMeasure: worksheetMeasureSchema.default("passRate"),
    xField: numeric.default(preferredField(fields.numericFields, "g1")),
    yField: numeric.default(preferredField(fields.numericFields, "g3")),
    metricField: numeric.default(preferredField(fields.numericFields, "g3")),
    chartType: markTypeSchema.default("automatic"),
    granularity: granularitySchema.default("student"),
    bins: z.number().int().min(2).max(25).default(10),
    filters: filtersSchema.default({ school: "all", sex: "all", support: "all" }),
    fieldFilters: z
      .array(
        z.object({
          field: filter,
          op: fieldFilterOpSchema,
          value: fieldFilterValueSchema,
        }),
      )
      .max(12)
      .default([]),
  });
}

type ColumnMeta = { colSql: string; kind: ColumnKind };

type QueryContext = {
  tableSql: string;
  columns: Record<string, ColumnMeta>;
  labels: Record<string, string>;
};

function buildQueryContext(fields: TableFields): QueryContext {
  const columns: Record<string, ColumnMeta> = {};
  for (const column of fields.columns) {
    columns[column.name] = {
      colSql: quoteIdentifier(column.name),
      kind: column.kind,
    };
  }
  return {
    tableSql: quoteIdentifier(fields.table),
    columns,
    labels: fields.labels,
  };
}

function requireColumn(ctx: QueryContext, name: string): ColumnMeta {
  const column = ctx.columns[name];
  if (!column) throw new Error(`Unknown column: ${name}`);
  return column;
}

function columnLabel(ctx: QueryContext, name: string): string {
  return ctx.labels[name] ?? name;
}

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
  kind: ColumnKind,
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
  ctx: QueryContext,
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
    const meta = ctx.columns[ff.field];
    if (!meta) continue;

    if (ff.op === "in") {
      const arr = Array.isArray(ff.value) ? ff.value : [ff.value];
      const coerced = arr
        .map((v) => coerceSingleValue(meta.kind, v))
        .filter((v): v is string | number | boolean => v !== null);
      if (coerced.length === 0) continue;
      params.push(coerced);
      clauses.push(`${meta.colSql} = ANY($${params.length})`);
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
    clauses.push(`${meta.colSql} ${opSql} $${params.length}`);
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
  ctx: QueryContext,
): Promise<WorksheetQueryResponse["histogram"]> {
  const col = requireColumn(ctx, req.metricField).colSql;
  const statsRes = await pool.query<{
    min_val: number | null;
    max_val: number | null;
    mean_val: number | null;
    cnt: number;
  }>(
    `SELECT min(${col})::float8 AS min_val, max(${col})::float8 AS max_val, round(avg(${col})::numeric, 2)::float8 AS mean_val, count(${col})::int AS cnt FROM ${ctx.tableSql} ${where.sql}`,
    where.params,
  );
  const stats = statsRes.rows[0];
  if (!stats || stats.cnt === 0 || stats.min_val === null || stats.max_val === null) {
    return { field: req.metricField, mean: null, bins: [] };
  }

  const minVal = stats.min_val;
  const maxVal = stats.max_val;
  const breakdownCol = req.breakdown ? requireColumn(ctx, req.breakdown).colSql : null;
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
      `SELECT ${col}::int AS bin_val, ${selectSlice} count(*)::int AS cnt FROM ${ctx.tableSql} ${where.sql} GROUP BY bin_val${groupSlice} ORDER BY bin_val`,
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
    `SELECT ${bucketExpr} AS bucket, ${selectSlice} count(*)::int AS cnt FROM ${ctx.tableSql} ${where.sql} GROUP BY bucket${groupSlice} ORDER BY bucket`,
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
  ctx: QueryContext,
): Promise<WorksheetQueryResponse["boxplots"]> {
  const dimCol = requireColumn(ctx, req.dimension).colSql;
  const metricCol = requireColumn(ctx, req.metricField).colSql;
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
     FROM ${ctx.tableSql} ${where.sql}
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
  ctx: QueryContext,
): Promise<WorksheetQueryResponse["scatter"]> {
  const xCol = requireColumn(ctx, req.xField).colSql;
  const yCol = requireColumn(ctx, req.yField).colSql;
  const colorDim = req.breakdown ?? req.dimension;
  const colorCol = requireColumn(ctx, colorDim).colSql;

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
     FROM ${ctx.tableSql} ${where.sql}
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
      details: `${columnLabel(ctx, req.xField)}: ${row.x_val} · ${columnLabel(ctx, req.yField)}: ${row.y_val}`,
    };
  });

  return {
    granularity: "student",
    xLabel: columnLabel(ctx, req.xField),
    yLabel: columnLabel(ctx, req.yField),
    points,
    regression: computeRegression(points),
  };
}

export async function getWorksheetData(
  req: WorksheetQueryRequest,
  fields: TableFields,
): Promise<WorksheetQueryResponse> {
  const ctx = buildQueryContext(fields);
  const where = buildDynamicWhere(req.filters, req.fieldFilters, ctx);
  const dimCol = requireColumn(ctx, req.dimension).colSql;

  const [kpiRes, groupRes, matrixRes, histogram, boxplots, studentScatter] =
    await Promise.all([
      pool.query<AggregateDbRow>(
        `SELECT ${AGGREGATE_SELECT_SQL} FROM ${ctx.tableSql} ${where.sql}`,
        where.params,
      ),
      pool.query<GroupDbRow>(
        `SELECT ${dimCol} AS group_key, ${AGGREGATE_SELECT_SQL}
         FROM ${ctx.tableSql} ${where.sql}
         GROUP BY group_key
         ORDER BY group_key`,
        where.params,
      ),
      req.breakdown
        ? pool.query<MatrixDbRow>(
            `SELECT
               ${dimCol} AS row_key,
               ${requireColumn(ctx, req.breakdown).colSql} AS col_key,
               ${AGGREGATE_SELECT_SQL}
             FROM ${ctx.tableSql} ${where.sql}
             GROUP BY row_key, col_key
             ORDER BY row_key, col_key`,
            where.params,
          )
        : Promise.resolve(null),
      req.chartType === "histogram"
        ? queryHistogram(req, where, ctx)
        : Promise.resolve(null),
      req.chartType === "boxplot"
        ? queryBoxPlots(req, where, ctx)
        : Promise.resolve(null),
      req.chartType === "scatter" && req.granularity === "student"
        ? queryStudentScatter(req, where, ctx)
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
