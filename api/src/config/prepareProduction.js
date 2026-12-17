import { configureDriveEasy } from "./driveEasy.js";
import { migrateSchoolWebsite } from "./schoolMigration.js";

let preparation;

export function prepareProduction() {
  if (process.env.VERCEL_ENV !== "production") return Promise.resolve();
  preparation ??= (async () => {
    await migrateSchoolWebsite();
    const schoolId = await configureDriveEasy({ forProduction: true });
    process.env.DEFAULT_SCHOOL_ID = String(schoolId);
    process.env.PAYFAST_SCHOOL_ID ||= String(schoolId);
    process.env.PUBLIC_CLIENT_URL ||= "https://kamva-hanisi.github.io/driving-school-app/";
    process.env.PUBLIC_API_URL ||= "https://driving-school-app-pi.vercel.app/api";
  })().catch((error) => {
    preparation = undefined;
    throw error;
  });
  return preparation;
}
