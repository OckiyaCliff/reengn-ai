import { attachDatabasePool } from "@neon/functions";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
});
attachDatabasePool(pool);

export default async function hello(): Promise<Response> {
  const { rows } = await pool.query<{
    db_time: string;
    database_name: string;
  }>("SELECT now()::text AS db_time, current_database() AS database_name");

  return Response.json({
    ok: true,
    service: "neon-functions",
    branch: process.env.NEON_BRANCH ?? null,
    database: rows[0]?.database_name ?? null,
    dbTime: rows[0]?.db_time ?? null,
  });
}
