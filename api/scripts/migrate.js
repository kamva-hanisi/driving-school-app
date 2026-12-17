import db from "../src/config/db.js";
import { migrateSchoolWebsite } from "../src/config/schoolMigration.js";

try {
  await migrateSchoolWebsite();
  console.log("School website migration applied.");
} catch (error) {
  console.error("Could not apply the school website migration:", error.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
