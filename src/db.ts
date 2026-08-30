import { Pool } from "pg";

export const db = new Pool({
  host: "localhost",
  port: 5433,
  user: "postgres",
  password: "admin",
  database: "mswdo",
});

export async function testDatabaseConnection() {
  try {
    const result = await db.query("SELECT NOW()");

    console.log("✅ PostgreSQL connected!");
    console.log("Database time:", result.rows[0].now);
  } catch (error) {
    console.error("❌ PostgreSQL connection failed:");
    console.error(error);
  }
}
