import { z } from "zod";

export const schoolSchema = z.enum(["all", "GP", "MS"]);
export const sexSchema = z.enum(["all", "F", "M"]);
export const supportSchema = z.enum(["all", "schoolsup", "famsup"]);

export const filtersSchema = z.object({
  school: schoolSchema.default("all"),
  sex: sexSchema.default("all"),
  support: supportSchema.default("all"),
});

export type Filters = z.infer<typeof filtersSchema>;
export type FilterKey = keyof Filters;

export const DEFAULT_FILTERS: Filters = {
  school: "all",
  sex: "all",
  support: "all",
};

export const FILTER_LABELS: Record<FilterKey, string> = {
  school: "School",
  sex: "Sex",
  support: "Support",
};

type FilterOption<K extends FilterKey> = { value: Filters[K]; label: string };

export const FILTER_OPTIONS: { [K in FilterKey]: readonly FilterOption<K>[] } = {
  school: [
    { value: "all", label: "All schools" },
    { value: "GP", label: "Gabriel Pereira" },
    { value: "MS", label: "Mousinho da Silveira" },
  ],
  sex: [
    { value: "all", label: "All students" },
    { value: "F", label: "Female" },
    { value: "M", label: "Male" },
  ],
  support: [
    { value: "all", label: "Any support" },
    { value: "schoolsup", label: "School support" },
    { value: "famsup", label: "Family support" },
  ],
};

export const SEX_LABELS: Record<string, string> = {
  F: "Female",
  M: "Male",
};

export const STUDY_TIME_LABELS: Record<number, string> = {
  1: "<2 h",
  2: "2–5 h",
  3: "5–10 h",
  4: ">10 h",
};

export const EDU_LABELS: Record<number, string> = {
  0: "None",
  1: "Primary",
  2: "5th–9th",
  3: "Secondary",
  4: "Higher",
};

export const TRAVEL_TIME_LABELS: Record<number, string> = {
  1: "<15 min",
  2: "15–30 min",
  3: "30–60 min",
  4: ">1 h",
};

export const dimensionSchema = z.enum([
  "school",
  "sex",
  "age",
  "address",
  "famsize",
  "pstatus",
  "medu",
  "fedu",
  "mjob",
  "fjob",
  "reason",
  "guardian",
  "traveltime",
  "studytime",
  "failures",
  "schoolsup",
  "famsup",
  "paid",
  "activities",
  "nursery",
  "higher",
  "internet",
  "romantic",
  "famrel",
  "freetime",
  "goout",
  "dalc",
  "walc",
  "health",
]);

export type Dimension = z.infer<typeof dimensionSchema>;

export const DIMENSION_LABELS: Record<Dimension, string> = {
  school: "School",
  sex: "Sex",
  age: "Age",
  address: "Address",
  famsize: "Family size",
  pstatus: "Parents together",
  medu: "Mother's education",
  fedu: "Father's education",
  mjob: "Mother's job",
  fjob: "Father's job",
  reason: "Reason for school",
  guardian: "Guardian",
  traveltime: "Travel time",
  studytime: "Weekly study time",
  failures: "Past failures",
  schoolsup: "School support",
  famsup: "Family support",
  paid: "Paid classes",
  activities: "Activities",
  nursery: "Nursery",
  higher: "Higher education",
  internet: "Internet",
  romantic: "Romantic relationship",
  famrel: "Family relationship",
  freetime: "Free time",
  goout: "Going out",
  dalc: "Workday alcohol",
  walc: "Weekend alcohol",
  health: "Health",
};

export const measureSchema = z.enum([
  "students",
  "avgG3",
  "passRate",
  "avgAbsences",
  "avgG1",
  "avgG2",
]);

export type Measure = z.infer<typeof measureSchema>;

export const MEASURE_LABELS: Record<Measure, string> = {
  students: "Students",
  avgG3: "Average final grade",
  passRate: "Pass rate",
  avgAbsences: "Average absences",
  avgG1: "Average first-period grade",
  avgG2: "Average second-period grade",
};

export const analysisSchema = z.object({
  dimension: dimensionSchema.default("studytime"),
  measure: measureSchema.default("avgG3"),
});

export type AnalysisQuery = z.infer<typeof analysisSchema>;

export const dashboardQuerySchema = filtersSchema.extend(analysisSchema.shape);

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

export type Kpis = {
  students: number;
  avgG3: number | null;
  passRate: number | null;
  avgAbsences: number | null;
};

export type GradeBucket = { label: string; count: number };

export type StudyTimeAverage = {
  studytime: number;
  students: number;
  avgG3: number | null;
};

export type SchoolSexAverage = {
  school: string;
  sex: string;
  students: number;
  avgG3: number | null;
  passRate: number | null;
};

export type AnalysisRow = {
  key: string;
  label: string;
  students: number;
  avgG3: number | null;
  passRate: number | null;
  avgAbsences: number | null;
  avgG1: number | null;
  avgG2: number | null;
  value: number | null;
};

export type AnalysisResult = {
  dimension: Dimension;
  measure: Measure;
  rows: AnalysisRow[];
};

export type HeatmapSupport = "none" | "school" | "family" | "both";

export const HEATMAP_SUPPORTS: readonly HeatmapSupport[] = [
  "none",
  "school",
  "family",
  "both",
];

export const HEATMAP_SUPPORT_LABELS: Record<HeatmapSupport, string> = {
  none: "No support",
  school: "School",
  family: "Family",
  both: "Both",
};

export type HeatmapCell = {
  studytime: number;
  support: HeatmapSupport;
  students: number;
  avgG3: number | null;
  passRate: number | null;
};

export type DashboardData = {
  filters: Filters;
  analysis: AnalysisResult;
  kpis: Kpis;
  gradeDistribution: GradeBucket[];
  byStudyTime: StudyTimeAverage[];
  bySchoolSex: SchoolSexAverage[];
  heatmap: HeatmapCell[];
};
