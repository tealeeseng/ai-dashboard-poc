import { z } from "zod";

export const columnKindSchema = z.enum(["text", "num", "bool"]);
export type ColumnKind = z.infer<typeof columnKindSchema>;

export const tableColumnSchema = z.object({
  name: z.string().min(1),
  dataType: z.string().min(1),
  kind: columnKindSchema,
  nullable: z.boolean(),
  ordinal: z.number().int().positive(),
});
export type TableColumn = z.infer<typeof tableColumnSchema>;

export const tableSchemaSchema = z.object({
  table: z.string().min(1),
  columns: z.array(tableColumnSchema).min(1),
});
export type TableSchema = z.infer<typeof tableSchemaSchema>;

export type TableFields = {
  table: string;
  columns: TableColumn[];
  dimensions: string[];
  numericFields: string[];
  filterFields: string[];
  kinds: Record<string, ColumnKind>;
  labels: Record<string, string>;
};

export const FIELD_LABEL_OVERRIDES: Record<string, string> = {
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
  absences: "Absences",
  g1: "G1 grade",
  g2: "G2 grade",
  g3: "G3 grade",
};

export function humanizeColumnName(name: string): string {
  const spaced = name
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim();
  if (!spaced) return name;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function defaultColumnLabel(name: string): string {
  return FIELD_LABEL_OVERRIDES[name] ?? humanizeColumnName(name);
}

export function deriveTableFields(schema: TableSchema): TableFields {
  const names = schema.columns.map((column) => column.name);
  const kinds: Record<string, ColumnKind> = {};
  const labels: Record<string, string> = {};
  for (const column of schema.columns) {
    kinds[column.name] = column.kind;
    labels[column.name] = defaultColumnLabel(column.name);
  }
  return {
    table: schema.table,
    columns: schema.columns,
    dimensions: [...names],
    numericFields: schema.columns
      .filter((column) => column.kind === "num")
      .map((column) => column.name),
    filterFields: [...names],
    kinds,
    labels,
  };
}

export function createFieldEnumSchema(names: readonly string[]) {
  if (names.length === 0) return z.never();
  return z.enum(names as [string, ...string[]]);
}
