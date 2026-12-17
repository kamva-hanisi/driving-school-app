import { readFile } from "node:fs/promises";
import { bookingTransaction } from "../utils/schoolWebsite.js";

export async function migrateSchoolWebsite() {
  await bookingTransaction(async (client) => {
    const { rows: [lock] } = await client.query(
      "SELECT pg_try_advisory_xact_lock(hashtextextended('driveeasy:school-website-schema', 0)) AS acquired",
    );
    if (!lock.acquired) {
      const error = new Error("A separate API instance is preparing the website schema.");
      error.code = "MIGRATION_IN_PROGRESS";
      throw error;
    }
    const { rows: [schema] } = await client.query(
      `SELECT to_regclass('school_website_settings') IS NOT NULL
          AND to_regclass('booking_access_requests') IS NOT NULL
          AND EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('bookings')
            AND attname = 'payment_provider_id' AND NOT attisdropped) AS ready`,
    );
    if (schema.ready) return;
    const sql = await readFile(new URL("../../migrations/001_school_website.sql", import.meta.url), "utf8");
    // The transaction here keeps the lock bound to one connection, including with Neon pooling.
    await client.query(sql.replace(/^BEGIN;\s*/i, "").replace(/\s*COMMIT;\s*$/i, ""));
  });
}
