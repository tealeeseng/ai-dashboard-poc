import { Pool } from "pg";

const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://dashboard:dashboard@localhost:5432/dashboard";

export const pool = new Pool({ connectionString, max: 5 });

pool.on("error", (error) => {
  console.error("Unexpected Postgres pool error", error);
});
