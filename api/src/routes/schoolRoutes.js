import express from "express";
import db from "../config/db.js";
import { payfastConfig } from "../utils/payfast.js";
import { verifyToken } from "../middleware/authMiddleware.js";
import {
  bookingTransaction, cleanSchoolId, lockSchoolSchedule, readSchoolSettings,
  resolvePublicSchool, validateSettings,
} from "../utils/schoolWebsite.js";

const router = express.Router();

router.get("/public", async (req, res) => {
  const schoolId = await resolvePublicSchool(req.query.school_id);
  if (!schoolId) return res.status(404).json({ message: "Open your driving school’s booking link to continue." });
  const { schedule, closedDates, scheduleOverrides, ...profile } = await readSchoolSettings(schoolId);
  const payment = payfastConfig(schoolId);
  res.json({ ...profile, schoolId, onlinePayments: Boolean(payment), paymentSandbox: payment?.sandbox ?? false });
});

router.use(verifyToken);

router.get("/settings", async (req, res) => {
  const schoolId = cleanSchoolId(req.user.school_id);
  if (!schoolId) return res.status(403).json({ message: "A school account is required." });
  res.json(await readSchoolSettings(schoolId));
});

router.put("/settings", async (req, res) => {
  const schoolId = cleanSchoolId(req.user.school_id);
  if (!schoolId || req.user.role !== "owner") {
    return res.status(403).json({ message: "Only the school owner can update the website." });
  }
  let settings;
  try {
    settings = validateSettings(req.body);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
  await bookingTransaction(async (client) => {
    await lockSchoolSchedule(client, schoolId);
    await client.query(
      `INSERT INTO school_website_settings (school_id, settings) VALUES ($1, $2)
       ON CONFLICT (school_id) DO UPDATE SET settings = EXCLUDED.settings`,
      [schoolId, settings],
    );
  });
  res.json(settings);
});

router.get("/messages", async (req, res) => {
  const schoolId = cleanSchoolId(req.user.school_id);
  if (!schoolId) return res.status(403).json({ message: "A school account is required." });
  const { rows } = await db.query(
    `SELECT id, name, email, phone, subject, message
     FROM contact_messages WHERE school_id = $1 ORDER BY id DESC LIMIT 100`,
    [schoolId],
  );
  res.json(rows);
});

export default router;
