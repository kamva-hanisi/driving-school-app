import { readFile } from "node:fs/promises";
import db from "../src/config/db.js";

try {
  const sql = await readFile(new URL("../migrations/001_school_website.sql", import.meta.url), "utf8");
  const client = await db.connect();
  try {
    await client.query(sql);
    console.log("School website migration applied.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
} catch (error) {
  console.error("Could not apply the school website migration:", error.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
