import { randomUUID } from "node:crypto";
import db from "../config/db.js";

export const codes = ["Code 8", "Code 10", "Code 14"];
export const serviceNames = ["Driving Lesson", "Test Booking", "Car Hire"];
const dailyTimes = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00"];
const defaultSchedule = [1, 2, 3, 4, 5, 6].flatMap((day) =>
  dailyTimes.map((time) => ({ day, time, codes, capacity: 1 })),
);

export const defaultSettings = {
  name: "", email: "", phone: "", whatsapp: "", address: "", hours: "",
  serviceAreas: "", directionsUrl: "", instagramUrl: "", reviewsUrl: "",
  instructorDetails: "", vehicleDetails: "", meetingPoint: "", whatToBring: "",
  paymentInstructions: "", privacyPolicy: "", bookingTerms: "", services: [],
  schedule: defaultSchedule, closedDates: [], scheduleOverrides: [],
};

const textFields = Object.keys(defaultSettings).filter((key) =>
  typeof defaultSettings[key] === "string",
);
const content = (value, limit = 5000) =>
  typeof value === "string" ? value.trim().slice(0, limit) : "";
export const cleanSchoolId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
export const validEmail = (value) =>
  typeof value === "string" && value.length <= 254 && /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(value);
export const validDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
export const validTime = (value) =>
  typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const schoolClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Johannesburg", dateStyle: "short", timeStyle: "short", hourCycle: "h23",
});
export const isFutureSlot = (date, time) => date + " " + time > schoolClock.format(new Date());
export const dateOnly = (value) => value instanceof Date
  ? [value.getFullYear(), value.getMonth() + 1, value.getDate()].map((part) => String(part).padStart(2, "0")).join("-")
  : String(value).slice(0, 10);

function secureUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    // Invalid links are reported with the rest of the settings validation.
  }
  throw new Error("Use complete HTTPS links for directions, Instagram and reviews.");
}

export function validateSettings(input) {
  const settings = { ...defaultSettings };
  for (const field of textFields) {
    settings[field] = content(input[field]);
    if (field.endsWith("Url")) settings[field] = secureUrl(settings[field]);
  }
  if (!settings.name) throw new Error("Enter the school’s public name.");
  if (settings.email && !validEmail(settings.email)) throw new Error("Enter a valid public email address.");
  for (const field of ["phone", "whatsapp"]) {
    if (settings[field] && !/^\+[1-9]\d{6,14}$/.test(settings[field])) {
      throw new Error("Enter phone and WhatsApp numbers in international format, such as +27 followed by the number.");
    }
  }
  if (!Array.isArray(input.services) || input.services.length > 60) throw new Error("Enter up to 60 service or package rows.");
  const offerIds = new Set();
  settings.services = input.services.map((row) => {
    if (!row || !codes.includes(row.code) || !serviceNames.includes(row.service)) throw new Error("Choose a code and service for each price.");
    const price = row.price === "" || row.price == null ? null : Number(row.price);
    const duration = row.duration === "" || row.duration == null ? null : Number(row.duration);
    const deposit = row.deposit === "" || row.deposit == null ? null : Number(row.deposit);
    if (price !== null && (!Number.isFinite(price) || price < 0 || price > 1000000 || Math.abs(price * 100 - Math.round(price * 100)) > 0.000001)) throw new Error("Set each price in rand with up to two decimal places.");
    if (duration !== null && (!Number.isInteger(duration) || duration < 1 || duration > 1440)) throw new Error("Enter the lesson duration in minutes.");
    if (deposit !== null && (price === null || !Number.isFinite(deposit) || deposit < 1 || deposit > price || Math.abs(deposit * 100 - Math.round(deposit * 100)) > 0.000001)) throw new Error("A deposit must be at least R1 and cannot exceed the service price.");
    const id = /^[a-f0-9-]{36}$/i.test(row.id || "") ? row.id : randomUUID();
    if (offerIds.has(id)) throw new Error("Each service or package must have a unique entry.");
    offerIds.add(id);
    return { id, code: row.code, service: row.service, title: content(row.title, 120), description: content(row.description, 500), price, duration, deposit };
  });
  if (!Array.isArray(input.schedule) || input.schedule.length > 180) throw new Error("Enter up to 180 weekly time slots.");
  const slots = new Set();
  settings.schedule = input.schedule.map((slot) => {
    const day = Number(slot?.day);
    const capacity = Number(slot?.capacity);
    if (!Number.isInteger(day) || day < 0 || day > 6 || !validTime(slot?.time) ||
        !Number.isInteger(capacity) || capacity < 1 || capacity > 20 ||
        !Array.isArray(slot.codes) || !slot.codes.length || slot.codes.some((code) => !codes.includes(code))) {
      throw new Error("Each slot needs a day, time, capacity from 1 to 20, and at least one licence code.");
    }
    const key = day + " " + slot.time;
    if (slots.has(key)) throw new Error("Each day and time can appear only once.");
    slots.add(key);
    return { day, time: slot.time, codes: [...new Set(slot.codes)], capacity };
  });
  if (!Array.isArray(input.closedDates) || input.closedDates.length > 366 ||
      input.closedDates.some((date) => !validDate(date))) throw new Error("Enter up to 366 valid closed dates.");
  settings.closedDates = [...new Set(input.closedDates)];
  const overrides = input.scheduleOverrides ?? [];
  if (!Array.isArray(overrides) || overrides.length > 366) throw new Error("Enter up to 366 dated schedule changes.");
  const overrideKeys = new Set();
  settings.scheduleOverrides = overrides.map((slot) => {
    const capacity = Number(slot?.capacity);
    if (!validDate(slot?.date) || !validTime(slot?.time) || !Number.isInteger(capacity) || capacity < 0 ||
        capacity > 20 || !Array.isArray(slot.codes) || (capacity && !slot.codes.length) ||
        slot.codes.some((code) => !codes.includes(code))) {
      throw new Error("A dated change needs a date, time, capacity from 0 to 20, and a code when open.");
    }
    const key = slot.date + " " + slot.time;
    if (overrideKeys.has(key)) throw new Error("Each dated time can appear only once.");
    overrideKeys.add(key);
    return { date: slot.date, time: slot.time, codes: [...new Set(slot.codes)], capacity };
  });
  return settings;
}

export async function resolvePublicSchool(requestedId, client = db) {
  const explicit = requestedId !== "" && requestedId != null;
  const id = cleanSchoolId(explicit ? requestedId : process.env.DEFAULT_SCHOOL_ID);
  if ((explicit || process.env.DEFAULT_SCHOOL_ID) && !id) return null;
  const { rows } = await client.query(
    `SELECT DISTINCT school_id FROM users
     WHERE school_id IS NOT NULL AND role = 'owner'
       AND COALESCE(account_status, 'active') = 'active'
       AND ($1::bigint IS NULL OR school_id = $1) LIMIT 2`,
    [id],
  );
  return rows.length === 1 ? Number(rows[0].school_id) : null;
}

export async function readSchoolSettings(schoolId, client = db) {
  const { rows } = await client.query("SELECT settings FROM school_website_settings WHERE school_id = $1", [schoolId]);
  return { ...defaultSettings, ...rows[0]?.settings };
}

export function slotsForDate(settings, date, code) {
  if (settings.closedDates.includes(date)) return [];
  const day = new Date(date + "T00:00:00Z").getUTCDay();
  const slots = new Map(settings.schedule.filter((slot) => slot.day === day).map((slot) => [slot.time, slot]));
  for (const slot of settings.scheduleOverrides) {
    if (slot.date === date) slots.set(slot.time, slot);
  }
  return [...slots.values()]
    .filter((slot) => slot.capacity > 0 && (!code || slot.codes.includes(code)) && isFutureSlot(date, slot.time))
    .sort((a, b) => a.time.localeCompare(b.time));
}

export async function lockSchoolSchedule(client, schoolId) {
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`driving-school-schedule:${schoolId}`]);
}

export async function bookingTransaction(work) {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
