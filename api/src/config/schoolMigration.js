import { readFile } from "node:fs/promises";
import db from "./db.js";

export async function migrateSchoolWebsite() {
  const client = await db.connect();
  try {
    await client.query("SELECT pg_advisory_lock(hashtextextended('driveeasy:school-website-migration', 0))");
    try {
      const { rows: [schema] } = await client.query(
        `SELECT to_regclass('school_website_settings') IS NOT NULL
            AND to_regclass('booking_access_requests') IS NOT NULL
            AND EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('bookings')
              AND attname = 'payment_provider_id' AND NOT attisdropped) AS ready`,
      );
      if (schema.ready) return;
      const sql = await readFile(new URL("../../migrations/001_school_website.sql", import.meta.url), "utf8");
      await client.query(sql);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      await client.query("SELECT pg_advisory_unlock(hashtextextended('driveeasy:school-website-migration', 0))");
    }
  } finally {
    client.release();
  }
}
