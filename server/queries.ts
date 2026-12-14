import type {
  AnalysisQuery,
  AnalysisResult,
  AnalysisRow,
  DashboardData,
  DashboardQuery,
  Dimension,
  Filters,
  GradeBucket,
  HeatmapCell,
  HeatmapSupport,
  Kpis,
  Measure,
  SchoolSexAverage,
  StudyTimeAverage,
} from "../src/lib/dashboard";
import {
  EDU_LABELS,
  HEATMAP_SUPPORTS,
  SEX_LABELS,
  STUDY_TIME_LABELS,
  TRAVEL_TIME_LABELS,
} from "../src/lib/dashboard";
import { pool } from "./db";

type KpiRow = {
  students: number;
  avg_g3: number | null;
  pass_rate: number | null;
  avg_absences: number | null;
};

type GradeRow = { label: string; count: number };

type StudyTimeRow = {
  studytime: number;
  students: number;
  avg_g3: number | null;
};

type SchoolSexRow = {
  school: string;
  sex: string;
  students: number;
  avg_g3: number | null;
  pass_rate: number | null;
};

type AnalysisDbRow = {
  group_key: string | number | boolean;
  students: number;
  avg_g3: number | null;
  pass_rate: number | null;
  avg_absences: number | null;
  avg_g1: number | null;
  avg_g2: number | null;
};

type HeatmapDbRow = {
  studytime: number;
  support: HeatmapSupport;
  students: number;
  avg_g3: number | null;
  pass_rate: number | null;
};

const GRADE_BANDS = ["0-4", "5-9", "10-13", "14-16", "17-20"] as const;

export const DIMENSION_COLUMNS: Record<Dimension, string> = {
  school: "school",
  sex: "sex",
  age: "age",
  address: "address",
  famsize: "famsize",
  pstatus: "pstatus",
  medu: "medu",
  fedu: "fedu",
  mjob: "mjob",
  fjob: "fjob",
  reason: "reason",
  guardian: "guardian",
  traveltime: "traveltime",
  studytime: "studytime",
  failures: "failures",
  schoolsup: "schoolsup",
  famsup: "famsup",
  paid: "paid",
  activities: "activities",
  nursery: "nursery",
  higher: "higher",
  internet: "internet",
  romantic: "romantic",
  famrel: "famrel",
  freetime: "freetime",
  goout: "goout",
  dalc: "dalc",
  walc: "walc",
  health: "health",
};

const DIMENSION_VALUE_LABELS: Partial<Record<Dimension, Record<string, string>>> = {
  address: { U: "Urban", R: "Rural" },
  famsize: { GT3: ">3", LE3: "≤3" },
  pstatus: { T: "Together", A: "Apart" },
  mjob: {
    at_home: "At home",
    health: "Health",
    other: "Other",
    services: "Services",
    teacher: "Teacher",
  },
  fjob: {
    at_home: "At home",
    health: "Health",
    other: "Other",
    services: "Services",
    teacher: "Teacher",
  },
  reason: {
    course: "Course",
    home: "Home",
    reputation: "Reputation",
    other: "Other",
  },
  guardian: { mother: "Mother", father: "Father", other: "Other" },
};

const MEASURE_KEYS = {
  students: "students",
  avgG3: "avgG3",
  passRate: "passRate",
  avgAbsences: "avgAbsences",
  avgG1: "avgG1",
  avgG2: "avgG2",
} as const satisfies Record<Measure, keyof Omit<AnalysisRow, "key" | "label" | "value">>;

function buildWhere(filters: Filters): { sql: string; params: string[] } {
  const clauses: string[] = [];
  const params: string[] = [];

  if (filters.school !== "all") {
    params.push(filters.school);
    clauses.push(`school = $${params.length}`);
  }
  if (filters.sex !== "all") {
    params.push(filters.sex);
    clauses.push(`sex = $${params.length}`);
  }
  if (filters.support !== "all") {
    // Closed union validated by filtersSchema; never interpolate user text here.
    clauses.push(filters.support === "schoolsup" ? "schoolsup = true" : "famsup = true");
  }

  return {
    sql: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

export function formatDimensionValue(
  dimension: Dimension,
  value: string | number | boolean,
): string {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (dimension === "studytime") {
    return STUDY_TIME_LABELS[Number(value)] ?? String(value);
  }
  if (dimension === "medu" || dimension === "fedu") {
    return EDU_LABELS[Number(value)] ?? String(value);
  }
  if (dimension === "traveltime") {
    return TRAVEL_TIME_LABELS[Number(value)] ?? String(value);
  }
  if (dimension === "sex") return SEX_LABELS[String(value)] ?? String(value);
  return DIMENSION_VALUE_LABELS[dimension]?.[String(value)] ?? String(value);
}

function toAnalysisRows(analysis: AnalysisQuery, rows: AnalysisDbRow[]): AnalysisRow[] {
  return rows.map((row) => {
    const base = {
      students: row.students,
      avgG3: row.avg_g3,
      passRate: row.pass_rate,
      avgAbsences: row.avg_absences,
      avgG1: row.avg_g1,
      avgG2: row.avg_g2,
    };
    return {
      key: String(row.group_key),
      label: formatDimensionValue(analysis.dimension, row.group_key),
      ...base,
      value: base[MEASURE_KEYS[analysis.measure]],
    };
  });
}

export async function getDashboardData(query: DashboardQuery): Promise<DashboardData> {
  const where = buildWhere(query);
  const analysis: AnalysisQuery = {
    dimension: query.dimension,
    measure: query.measure,
  };

  const [kpiResult, gradeResult, studyTimeResult, schoolSexResult, analysisResult, heatmapResult] =
    await Promise.all([
      pool.query<KpiRow>(
        `SELECT
           count(*)::int AS students,
           round(avg(g3)::numeric, 2)::float8 AS avg_g3,
           round((100.0 * avg((g3 >= 10)::int))::numeric, 1)::float8 AS pass_rate,
           round(avg(absences)::numeric, 1)::float8 AS avg_absences
         FROM maths ${where.sql}`,
        where.params,
      ),
      pool.query<GradeRow>(
        `SELECT
           CASE
             WHEN g3 < 5 THEN '0-4'
             WHEN g3 < 10 THEN '5-9'
             WHEN g3 < 14 THEN '10-13'
             WHEN g3 < 17 THEN '14-16'
             ELSE '17-20'
           END AS label,
           count(*)::int AS count
         FROM maths ${where.sql}
         GROUP BY label
         ORDER BY min(g3)`,
        where.params,
      ),
      pool.query<StudyTimeRow>(
        `SELECT
           studytime,
           count(*)::int AS students,
           round(avg(g3)::numeric, 2)::float8 AS avg_g3
         FROM maths ${where.sql}
         GROUP BY studytime
         ORDER BY studytime`,
        where.params,
      ),
      pool.query<SchoolSexRow>(
        `SELECT
           school,
           sex,
           count(*)::int AS students,
           round(avg(g3)::numeric, 2)::float8 AS avg_g3,
           round((100.0 * avg((g3 >= 10)::int))::numeric, 1)::float8 AS pass_rate
         FROM maths ${where.sql}
         GROUP BY school, sex
         ORDER BY school, sex`,
        where.params,
      ),
      pool.query<AnalysisDbRow>(
        `SELECT
           ${DIMENSION_COLUMNS[analysis.dimension]} AS group_key,
           count(*)::int AS students,
           round(avg(g3)::numeric, 2)::float8 AS avg_g3,
           round((100.0 * avg((g3 >= 10)::int))::numeric, 1)::float8 AS pass_rate,
           round(avg(absences)::numeric, 1)::float8 AS avg_absences,
           round(avg(g1)::numeric, 2)::float8 AS avg_g1,
           round(avg(g2)::numeric, 2)::float8 AS avg_g2
         FROM maths ${where.sql}
         GROUP BY group_key
         ORDER BY group_key`,
        where.params,
      ),
      pool.query<HeatmapDbRow>(
        `SELECT
           studytime,
           CASE
             WHEN schoolsup AND famsup THEN 'both'
             WHEN schoolsup THEN 'school'
             WHEN famsup THEN 'family'
             ELSE 'none'
           END AS support,
           count(*)::int AS students,
           round(avg(g3)::numeric, 2)::float8 AS avg_g3,
           round((100.0 * avg((g3 >= 10)::int))::numeric, 1)::float8 AS pass_rate
         FROM maths ${where.sql}
         GROUP BY studytime, support
         ORDER BY studytime, support`,
        where.params,
      ),
    ]);

  const kpi = kpiResult.rows[0];
  const kpis: Kpis = {
    students: kpi.students,
    avgG3: kpi.avg_g3,
    passRate: kpi.pass_rate,
    avgAbsences: kpi.avg_absences,
  };

  const gradeCounts = new Map(gradeResult.rows.map((row) => [row.label, row.count]));
  const gradeDistribution: GradeBucket[] = GRADE_BANDS.map((label) => ({
    label,
    count: gradeCounts.get(label) ?? 0,
  }));

  const byStudyTime: StudyTimeAverage[] = studyTimeResult.rows.map((row) => ({
    studytime: row.studytime,
    students: row.students,
    avgG3: row.avg_g3,
  }));

  const bySchoolSex: SchoolSexAverage[] = schoolSexResult.rows.map((row) => ({
    school: row.school,
    sex: row.sex,
    students: row.students,
    avgG3: row.avg_g3,
    passRate: row.pass_rate,
  }));

  const heatmapByKey = new Map(
    heatmapResult.rows.map((row) => [`${row.studytime}:${row.support}`, row]),
  );
  const heatmap: HeatmapCell[] = [1, 2, 3, 4].flatMap((studytime) =>
    HEATMAP_SUPPORTS.map((support) => {
      const row = heatmapByKey.get(`${studytime}:${support}`);
      return {
        studytime,
        support,
        students: row?.students ?? 0,
        avgG3: row?.avg_g3 ?? null,
        passRate: row?.pass_rate ?? null,
      };
    }),
  );

  const analysisResultRows: AnalysisResult = {
    dimension: analysis.dimension,
    measure: analysis.measure,
    rows: toAnalysisRows(analysis, analysisResult.rows),
  };

  return {
    filters: { school: query.school, sex: query.sex, support: query.support },
    analysis: analysisResultRows,
    kpis,
    gradeDistribution,
    byStudyTime,
    bySchoolSex,
    heatmap,
  };
}
