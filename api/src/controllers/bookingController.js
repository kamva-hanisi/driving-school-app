import db from "../config/db.js";
import crypto from "crypto";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { bookableSlots } from "../utils/bookingAvailability.js";
import { payfastConfig } from "../utils/payfast.js";
import { hasBookingAccess, issueBookingAccess, notifyBooking, publicBooking } from "../utils/bookingAccess.js";
import {
  bookingTransaction, codes, dateOnly, isFutureSlot, lockSchoolSchedule,
  readSchoolSettings, resolvePublicSchool, serviceNames, validDate, validEmail, validTime,
} from "../utils/schoolWebsite.js";

const BOOKING_STATUSES = new Set([
  "pending",
  "confirmed",
  "completed",
  "cancelled",
]);

const query = async (sql, values = []) => {
  const result = await db.query(sql, values);
  return result.rows;
};

const trim = (value) => typeof value === "string" ? value.trim() : "";
const normalizeBookingPayload = (body) => ({
  name: trim(body.name),
  email: trim(body.email).toLowerCase(),
  phone: trim(body.phone),
  code: body.code ?? body.selectedCode,
  service: body.service ?? body.selectedService,
  date: body.date ?? body.bookingDate,
  time: body.time ?? body.bookingTime,
});

const normalizePhoneNumber = (value) => {
  if (!value) return null;

  try {
    const phoneNumber = parsePhoneNumberFromString(value);
    return phoneNumber?.isValid() ? phoneNumber.number : null;
  } catch {
    return null;
  }
};

const normalizeSchoolId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};
const createPublicReference = () =>
  `DRV-${crypto.randomBytes(12).toString("hex").toUpperCase()}`;

const getAdminSchoolId = async (req) => {
  if (req.user?.role === "super_admin") {
    return null;
  }

  const tokenSchoolId = normalizeSchoolId(req.user?.school_id);

  if (tokenSchoolId) {
    return tokenSchoolId;
  }

  if (!req.user?.id) {
    return null;
  }

  const users = await query("SELECT school_id FROM users WHERE id = $1 LIMIT 1", [
    req.user.id,
  ]);

  return normalizeSchoolId(users[0]?.school_id);
};

const buildBookingsFilter = ({ includeAllSchools, schoolId, status, search }) => {
  const conditions = [];
  const values = [];

  if (!includeAllSchools) {
    values.push(schoolId);
    conditions.push(`b.school_id IS NOT DISTINCT FROM $${values.length}`);
  }

  if (status) {
    values.push(status);
    conditions.push(`b.status = $${values.length}`);
  }

  if (search) {
    const searchPattern = `%${search}%`;
    const startIndex = values.length + 1;
    conditions.push(
      `(b.customer_name ILIKE $${startIndex}
        OR b.customer_email ILIKE $${startIndex + 1}
        OR b.customer_phone ILIKE $${startIndex + 2}
        OR b.code ILIKE $${startIndex + 3}
        OR b.service ILIKE $${startIndex + 4}
        OR u.name ILIKE $${startIndex + 5}
        OR u.email ILIKE $${startIndex + 6})`,
    );
    values.push(
      searchPattern,
      searchPattern,
      searchPattern,
      searchPattern,
      searchPattern,
      searchPattern,
      searchPattern,
    );
  }

  return {
    whereClause: conditions.length ? `WHERE ${conditions.join(" AND ")}` : "",
    values,
  };
};

export const createBooking = async (req, res) => {
  const booking = normalizeBookingPayload(req.body);
  const { name, email, phone, code, service, date, time } = booking;
  const offerId = trim(req.body.offer_id);

  if (!name || name.length > 150 || !phone || !codes.includes(code) || !serviceNames.includes(service) ||
      !validDate(date) || !validTime(time) || (email && !validEmail(email))) {
    return res.status(400).json({
      message:
        "Name, phone, code, service, booking date, and booking time are required",
    });
  }

  const normalizedPhone = normalizePhoneNumber(phone);

  if (!normalizedPhone) {
    return res.status(400).json({
      message: "Enter a valid phone number with its country calling code",
    });
  }
  if (!process.env.JWT_SECRET?.trim()) {
    return res.status(503).json({ message: "Booking access is temporarily unavailable.", errorCode: "BOOKING_SIGNING_UNAVAILABLE" });
  }

  try {
    const schoolId = await resolvePublicSchool(req.body.school_id);
    if (!schoolId) return res.status(404).json({ message: "Open your driving school’s booking link to continue." });
    const result = await bookingTransaction(async (client) => {
      await lockSchoolSchedule(client, schoolId);
      const { slots, offer, minutes, needsOffer } = await bookableSlots(client, schoolId, date, code, { service, offerId });
      if (needsOffer) return { needsOffer };
      if (!slots.some((slot) => slot.time === time)) return null;
      const deposit = payfastConfig(schoolId) ? offer?.deposit : null;
      if (deposit && !email) return { needsEmail: true };
      const { rows } = await client.query(
        `INSERT INTO bookings
         (customer_name, customer_email, customer_phone, code, service, booking_date, booking_time, status, school_id, public_reference, deposit_amount_cents, duration_minutes, booked_offer)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8, $9, $10, $11, $12) RETURNING *`,
        [name, email || null, normalizedPhone, code, service, date, time, schoolId, createPublicReference(), deposit ? Math.round(deposit * 100) : null, minutes, offer || null],
      );
      return { booking: rows[0], accessToken: issueBookingAccess(rows[0]) };
    });
    if (!result) return res.status(409).json({ message: "This slot is no longer available. Select another time." });
    if (result.needsOffer) return res.status(409).json({ message: "Select an available package before booking this service." });
    if (result.needsEmail) return res.status(400).json({ message: "Enter an email address to pay the deposit and receive a receipt." });
    await notifyBooking(result.booking, "We received your booking request. The school will confirm your lesson.");
    return res.status(201).json({
      message: "Booking request received.",
      booking: publicBooking(result.booking, true),
      accessToken: result.accessToken,
    });
  } catch (error) {
    const errorCode = typeof error.code === "string" && /^[A-Z0-9]{5}$/.test(error.code) ? error.code : "BOOKING_CREATE_FAILED";
    console.error("Booking creation failed", { errorCode, constraint: error.constraint, column: error.column });
    return res.status(500).json({ message: "Failed to create booking", errorCode });
  }
};

export const getBookings = async (req, res) => {
  const schoolId = await getAdminSchoolId(req);
  const includeAllSchools = req.user?.role === "super_admin";
  const status = req.query.status?.trim().toLowerCase();
  const search = req.query.search?.trim();

  if (status && !BOOKING_STATUSES.has(status)) {
    return res.status(400).json({ message: "Invalid booking status filter" });
  }

  try {
    const { whereClause, values } = buildBookingsFilter({
      includeAllSchools,
      schoolId,
      status,
      search,
    });

    const results = await query(
      `SELECT
         b.id, b.public_reference, b.customer_name, b.customer_email, b.customer_phone,
         b.code, b.service, b.booking_date, b.booking_time, b.status, b.school_id,
         b.created_at, b.updated_at,
         b.change_request, b.deposit_amount_cents, b.deposit_paid_at, b.booked_offer,
         u.name AS admin_name,
         u.email AS admin_email
       FROM bookings b
       LEFT JOIN LATERAL (
         SELECT name, email
         FROM users
         WHERE school_id = b.school_id AND role = 'owner'
         ORDER BY id ASC
         LIMIT 1
       ) u ON true
       ${whereClause}
       ORDER BY b.booking_date ASC, b.booking_time ASC, b.created_at DESC`,
      values,
    );

    return res.json(results);
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch bookings" });
  }
};

export const getBookingSummary = async (req, res) => {
  const schoolId = await getAdminSchoolId(req);
  const includeAllSchools = req.user?.role === "super_admin";
  const whereClause = includeAllSchools ? "" : "WHERE school_id IS NOT DISTINCT FROM $1";
  const values = includeAllSchools ? [] : [schoolId];

  try {
    const summaryRows = await query(
      `SELECT
         COUNT(*)::int AS total_bookings,
         COUNT(DISTINCT COALESCE(NULLIF(customer_email, ''), customer_phone))::int AS total_clients,
         COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_bookings,
         COUNT(*) FILTER (WHERE status = 'confirmed')::int AS confirmed_bookings,
         COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_bookings,
         COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_bookings,
         COUNT(*) FILTER (WHERE booking_date = CURRENT_DATE)::int AS today_bookings,
         COUNT(*) FILTER (WHERE booking_date >= CURRENT_DATE)::int AS upcoming_bookings
       FROM bookings
       ${whereClause}`,
      values,
    );

    const recentClients = await query(
      `SELECT id, public_reference, customer_name, customer_email, customer_phone, code, service, booking_date, booking_time, status, created_at, school_id
       FROM bookings
       ${whereClause}
       ORDER BY created_at DESC
       LIMIT 5`,
      values,
    );

    return res.json({
      summary: summaryRows[0],
      recentClients,
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch booking summary" });
  }
};


export const updateBookingStatus = async (req, res) => {
  const schoolId = await getAdminSchoolId(req);
  const bookingId = Number(req.params.id);
  const status = trim(req.body.status).toLowerCase();
  if (!Number.isSafeInteger(bookingId) || bookingId <= 0 || !BOOKING_STATUSES.has(status)) {
    return res.status(400).json({ message: "Invalid booking or status." });
  }
  const result = await updateAsStaff(req, schoolId, bookingId, async (client, booking) => {
    if (booking.status === status) return { booking };
    if (status === "confirmed" && booking.deposit_amount_cents && !booking.deposit_paid_at) {
      return { code: 409, message: "The online deposit is still unpaid." };
    }
    if (booking.status === "cancelled" && status !== "cancelled") {
      const date = dateOnly(booking.booking_date);
      const { slots } = await bookableSlots(client, booking.school_id, date, booking.code, { excludeId: booking.id, duration: booking.duration_minutes });
      if (!slots.some((slot) => slot.time === String(booking.booking_time).slice(0, 5))) {
        return { code: 409, message: "This slot can no longer be reopened." };
      }
    }
    const { rows } = await client.query(
      "UPDATE bookings SET status = $1, updated_at = CURRENT_TIMESTAMP, " +
      "change_request = CASE WHEN $1 IN ('completed', 'cancelled') THEN NULL ELSE change_request END WHERE id = $2 RETURNING *",
      [status, bookingId],
    );
    return { booking: rows[0], notice: "Your booking is now " + status + "." };
  });
  return respondToStaffUpdate(res, result);
};

async function updateAsStaff(req, schoolId, bookingId, update) {
  return bookingTransaction(async (client) => {
    const allSchools = req.user.role === "super_admin";
    const { rows: [record] } = await client.query(
      "SELECT school_id FROM bookings WHERE id = $1 AND ($2::boolean OR school_id IS NOT DISTINCT FROM $3)",
      [bookingId, allSchools, schoolId],
    );
    if (!record) return { code: 404, message: "Booking not found." };
    await lockSchoolSchedule(client, record.school_id);
    const { rows: [booking] } = await client.query("SELECT * FROM bookings WHERE id = $1 FOR UPDATE", [bookingId]);
    if (!booking) return { code: 404, message: "Booking not found." };
    return update(client, booking);
  });
}

async function respondToStaffUpdate(res, result) {
  if (result.code) return res.status(result.code).json({ message: result.message });
  if (result.notice) await notifyBooking(result.booking, result.notice);
  return res.json({ message: "Booking updated.", booking: result.booking });
}

const bookingReference = (req) => trim(req.params.reference).toUpperCase();
const getByReference = async (reference) => {
  if (!/^DRV-[A-F0-9]{8}(?:[A-F0-9]{16})?$/.test(reference)) return null;
  const rows = await query("SELECT * FROM bookings WHERE public_reference = $1 LIMIT 1", [reference]);
  return rows[0];
};

export async function getPublicBookingStatus(req, res) {
  const reference = bookingReference(req);
  const booking = await getByReference(reference);
  if (!booking) return res.status(404).json({ message: "Booking not found." });
  res.set("Cache-Control", "no-store");
  const verified = hasBookingAccess(req, reference);
  const summary = publicBooking(booking, verified);
  if (!verified) return res.json(summary);
  const school = await readSchoolSettings(booking.school_id);
  return res.json({
    ...summary,
    schoolName: school.name,
    meetingPoint: school.meetingPoint,
    whatToBring: school.whatToBring,
    paymentInstructions: school.paymentInstructions,
    paymentReference: booking.deposit_paid_at ? booking.payment_provider_id || booking.payment_reference : null,
  });
}

export async function requestBookingAccess(req, res) {
  const email = trim(req.body.email).toLowerCase();
  const response = { message: "If this email matches the booking, the school will send a secure link. Check spam or contact the school for help." };
  const booking = await getByReference(bookingReference(req));
  if (!booking || !validEmail(email) || booking.customer_email?.toLowerCase() !== email) return res.json(response);
  const requests = await query(
    "INSERT INTO booking_access_requests (booking_reference) VALUES ($1) " +
    "ON CONFLICT (booking_reference) DO UPDATE SET requested_at = CURRENT_TIMESTAMP " +
    "WHERE booking_access_requests.requested_at < CURRENT_TIMESTAMP - interval '5 minutes' RETURNING booking_reference",
    [booking.public_reference],
  );
  if (requests.length) await notifyBooking(booking, "Use the secure link below to open your booking.", { accessOnly: true });
  return res.json(response);
}

export async function updatePublicBookingDetails(req, res) {
  const reference = bookingReference(req);
  if (!hasBookingAccess(req, reference)) return res.status(403).json({ message: "Open your secure booking link to edit details." });
  const name = trim(req.body.name);
  const email = trim(req.body.email).toLowerCase();
  const phone = normalizePhoneNumber(trim(req.body.phone));
  if (!name || name.length > 150 || !phone || (email && !validEmail(email))) {
    return res.status(400).json({ message: "Enter a name, valid international phone number and valid email." });
  }
  const bookings = await query(
    "UPDATE bookings SET customer_name = $1, customer_phone = $2, " +
    "customer_email = CASE WHEN deposit_amount_cents IS NULL THEN $3 ELSE customer_email END, " +
    "updated_at = CURRENT_TIMESTAMP WHERE public_reference = $4 AND status IN ('pending', 'confirmed') " +
    "AND (deposit_amount_cents IS NULL OR customer_email IS NOT DISTINCT FROM $3) RETURNING *",
    [name, phone, email || null, reference],
  );
  if (!bookings.length) return res.status(409).json({ message: "These details can no longer be changed online. Contact the school." });
  return res.json({ message: "Booking details updated.", booking: publicBooking(bookings[0], true) });
}

export async function requestBookingChange(req, res) {
  const reference = bookingReference(req);
  if (!hasBookingAccess(req, reference)) return res.status(403).json({ message: "Open your secure booking link to request a change." });
  const { type, date, time } = req.body;
  if (type !== "cancel" && (type !== "reschedule" || !validDate(date) || !validTime(time) || !isFutureSlot(date, time))) {
    return res.status(400).json({ message: "Choose cancellation or select a future date and time." });
  }
  const booking = await getByReference(reference);
  if (!booking) return res.status(404).json({ message: "Booking not found." });
  if (!isFutureSlot(dateOnly(booking.booking_date), String(booking.booking_time).slice(0, 5))) {
    return res.status(409).json({ message: "Contact the school to change a past booking." });
  }
  if (type === "reschedule") {
    const { slots } = await bookableSlots(db, booking.school_id, date, booking.code, { duration: booking.duration_minutes, excludeId: booking.id });
    if (!slots.some((slot) => slot.time === time)) return res.status(409).json({ message: "This time is no longer available." });
  }
  const request = type === "cancel" ? { type } : { type, date, time };
  const rows = await query(
    "UPDATE bookings SET change_request = $2, updated_at = CURRENT_TIMESTAMP " +
    "WHERE id = $1 AND status IN ('pending', 'confirmed') AND change_request IS NULL RETURNING *",
    [booking.id, request],
  );
  if (!rows.length) return res.status(409).json({ message: "This booking already has a pending request or cannot be changed." });
  return res.status(201).json(publicBooking(rows[0], true));
}

export async function getBookingChangeSlots(req, res) {
  const reference = bookingReference(req);
  if (!hasBookingAccess(req, reference)) return res.status(403).json({ message: "Open your secure booking link to see available times." });
  const { date } = req.query;
  if (!validDate(date)) return res.status(400).json({ message: "Choose a valid date." });
  const booking = await getByReference(reference);
  if (!booking) return res.status(404).json({ message: "Booking not found." });
  const { slots } = await bookableSlots(db, booking.school_id, date, booking.code, {
    duration: booking.duration_minutes, excludeId: booking.id,
  });
  return res.json(slots
    .filter((slot) => date !== dateOnly(booking.booking_date) || slot.time !== String(booking.booking_time).slice(0, 5))
    .map((slot) => slot.time));
}

export async function resolveBookingChange(req, res) {
  const schoolId = await getAdminSchoolId(req);
  const bookingId = Number(req.params.id);
  const { decision } = req.body;
  if (!Number.isSafeInteger(bookingId) || bookingId <= 0 || !["approve", "decline"].includes(decision)) {
    return res.status(400).json({ message: "Choose whether to approve or decline the request." });
  }
  const result = await updateAsStaff(req, schoolId, bookingId, async (client, booking) => {
    const change = booking.change_request;
    if (!change) return { code: 409, message: "There is no pending change request." };
    let notice = "The school declined your booking change request. Contact the school for help.";
    if (decision === "approve") {
      if (!["pending", "confirmed"].includes(booking.status)) {
        return { code: 409, message: "The booking can no longer be changed." };
      }
      if (change.type === "reschedule") {
        const { slots } = await bookableSlots(client, booking.school_id, change.date, booking.code, { excludeId: booking.id, duration: booking.duration_minutes });
        if (!slots.some((slot) => slot.time === change.time)) {
          return { code: 409, message: "That time is no longer available. Decline the request and contact the learner." };
        }
        await client.query(
          "UPDATE bookings SET booking_date = $1, booking_time = $2, reminder_sent_at = NULL WHERE id = $3",
          [change.date, change.time, booking.id],
        );
        notice = "The school approved your new booking time.";
      } else {
        await client.query("UPDATE bookings SET status = 'cancelled' WHERE id = $1", [booking.id]);
        notice = "The school approved your cancellation. Contact the school about any payment or refund.";
      }
    }
    const { rows } = await client.query(
      "UPDATE bookings SET change_request = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *",
      [booking.id],
    );
    return { booking: rows[0], notice };
  });
  return respondToStaffUpdate(res, result);
}

export const deleteBooking = async (req, res) => {
  const schoolId = await getAdminSchoolId(req);
  const includeAllSchools = req.user?.role === "super_admin";
  const bookingId = Number(req.params.id);

  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    return res.status(400).json({ message: "Invalid booking id" });
  }

  try {
    const deletedBookings = await query(
      `DELETE FROM bookings
       WHERE id = $1 ${includeAllSchools ? "" : "AND school_id IS NOT DISTINCT FROM $2"}
         AND payment_reference IS NULL
       RETURNING id`,
      includeAllSchools ? [bookingId] : [bookingId, schoolId],
    );

    if (deletedBookings.length === 0) {
      const existing = await query(
        `SELECT id FROM bookings WHERE id = $1 ${includeAllSchools ? "" : "AND school_id IS NOT DISTINCT FROM $2"}`,
        includeAllSchools ? [bookingId] : [bookingId, schoolId],
      );
      if (existing.length) return res.status(409).json({ message: "Keep this booking as a payment record. You can cancel the booking instead." });
      return res.status(404).json({ message: "Booking not found." });
    }

    return res.json({ message: "Booking deleted" });
  } catch (error) {
    return res.status(500).json({ message: "Failed to delete booking" });
  }
};

export async function getAvailableSlots(req, res) {
  const { date, code, service, offer_id: offerId } = req.query;
  if (!validDate(date) || (code && !codes.includes(code)) || (service && !serviceNames.includes(service))) {
    return res.status(400).json({ message: "Choose a valid booking date and licence code." });
  }
  const schoolId = await resolvePublicSchool(req.query.school_id);
  if (!schoolId) return res.status(404).json({ message: "Open your driving school’s booking link to see times." });
  const { slots } = await bookableSlots(db, schoolId, date, code, { service, offerId });
  return res.json(slots.map((slot) => slot.time));
}

export async function getUnavailableSlots(req, res) {
  const { date } = req.query;
  if (!validDate(date)) return res.status(400).json({ message: "Choose a valid booking date." });
  const schoolId = await resolvePublicSchool(req.query.school_id);
  if (!schoolId) return res.status(404).json({ message: "School not found." });
  const { slots, settings } = await bookableSlots(db, schoolId, date);
  const available = new Set(slots.map((slot) => slot.time));
  return res.json([...new Set(settings.schedule.map((slot) => slot.time))].filter((time) => !available.has(time)));
}
