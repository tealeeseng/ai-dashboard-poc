import { tableSchemaSchema, type ColumnKind, type TableSchema } from "../src/lib/schema";
import { pool } from "./db";

export class TableNotFoundError extends Error {
  constructor(table: string) {
    super(`Table not found in current schema: ${table}`);
    this.name = "TableNotFoundError";
  }
}

const NUMERIC_DATA_TYPES: Record<string, true> = {
  smallint: true,
  integer: true,
  bigint: true,
  decimal: true,
  numeric: true,
  real: true,
  "double precision": true,
  smallserial: true,
  serial: true,
  bigserial: true,
};

const NUMERIC_UDT_NAMES: Record<string, true> = {
  int2: true,
  int4: true,
  int8: true,
  numeric: true,
  float4: true,
  float8: true,
};

function toColumnKind(dataType: string, udtName: string): ColumnKind {
  if (dataType === "boolean" || udtName === "bool") return "bool";
  if (NUMERIC_DATA_TYPES[dataType] || NUMERIC_UDT_NAMES[udtName]) {
    return "num";
  }
  return "text";
}

export function quoteIdentifier(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

export function configuredTableName(): string {
  return process.env.TABLE_NAME ?? "maths";
}

type SchemaColumnRow = {
  column_name: string;
  data_type: string;
  udt_name: string;
  is_nullable: "YES" | "NO";
  ordinal_position: number;
};

export async function getTableSchema(): Promise<TableSchema> {
  const table = configuredTableName();
  const res = await pool.query<SchemaColumnRow>(
    `SELECT column_name,
            data_type,
            udt_name,
            is_nullable,
            ordinal_position
       FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = $1
      ORDER BY ordinal_position`,
    [table],
  );

  if (res.rows.length === 0) {
    throw new TableNotFoundError(table);
  }

  return tableSchemaSchema.parse({
    table,
    columns: res.rows.map((row) => ({
      name: row.column_name,
      dataType: row.data_type === "USER-DEFINED" ? row.udt_name : row.data_type,
      kind: toColumnKind(row.data_type, row.udt_name),
      nullable: row.is_nullable === "YES",
      ordinal: row.ordinal_position,
    })),
  });
}
