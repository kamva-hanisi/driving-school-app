import db from "../src/config/db.js";
import { configureDriveEasy } from "../src/config/driveEasy.js";

try {
  const schoolId = await configureDriveEasy();
  console.log("DriveEasy starter settings applied to school " + schoolId + ".");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
