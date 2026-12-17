import jwt from "jsonwebtoken";
import { createHmac } from "node:crypto";
import { sendBookingEmail } from "./mailer.js";
import { dateOnly, readSchoolSettings } from "./schoolWebsite.js";

const tokenOptions = { algorithm: "HS256", audience: "driveeasy-booking", issuer: "driveeasy-api" };
const bookingSecret = () => createHmac("sha256", process.env.JWT_SECRET).update("booking-access-v1").digest();

export function issueBookingAccess(booking) {
  return jwt.sign({}, bookingSecret(), {
    ...tokenOptions, subject: booking.public_reference, expiresIn: "30d",
  });
}

export function hasBookingAccess(req, reference) {
  const header = req.get("Authorization") || "";
  if (!header.startsWith("Bearer ")) return false;
  try {
    const access = jwt.verify(header.slice(7), bookingSecret(), {
      algorithms: ["HS256"], audience: tokenOptions.audience, issuer: tokenOptions.issuer,
    });
    return access.sub === reference;
  } catch {
    return false;
  }
}

export function publicBooking(booking, verified) {
  const info = { reference: booking.public_reference, status: booking.status, verified };
  if (!verified) return info;
  return {
    ...info,
    school_id: booking.school_id,
    name: booking.customer_name,
    email: booking.customer_email,
    phone: booking.customer_phone,
    code: booking.code,
    service: booking.service,
    offer: booking.booked_offer,
    date: dateOnly(booking.booking_date),
    time: String(booking.booking_time).slice(0, 5),
    created_at: booking.created_at,
    updated_at: booking.updated_at,
    changeRequest: booking.change_request,
    depositAmount: booking.deposit_amount_cents,
    depositPaidAt: booking.deposit_paid_at,
  };
}

export function clientBookingUrl(booking) {
  const clientUrl = process.env.PUBLIC_CLIENT_URL;
  if (!clientUrl) return null;
  const url = new URL(clientUrl.replace(/\/+$/, "") + "/booking/status/" + booking.public_reference);
  if (booking.school_id) url.searchParams.set("school_id", booking.school_id);
  return url;
}

export async function emailBooking(booking, message, { accessOnly = false, client } = {}) {
  if (!booking.customer_email) return false;
  const settings = await readSchoolSettings(booking.school_id, client);
  const url = clientBookingUrl(booking);
  if (url) url.hash = new URLSearchParams({ access: issueBookingAccess(booking) }).toString();
  if (accessOnly && !url) return false;

  const school = settings.name || "Your driving school";
  const text = [school, message, `Booking reference: ${booking.public_reference}`];
  if (!accessOnly) text.push(
    `${booking.code} · ${booking.booked_offer?.title || booking.service}`,
    `${dateOnly(booking.booking_date)} at ${String(booking.booking_time).slice(0, 5)} (South Africa time)`,
    settings.meetingPoint && `Meeting point: ${settings.meetingPoint}`,
    settings.whatToBring && `What to bring: ${settings.whatToBring}`,
    settings.paymentInstructions && `Payment instructions: ${settings.paymentInstructions}`,
  );
  if (url) text.push("", `Open your booking: ${url.href}`);
  return sendBookingEmail({
    to: booking.customer_email, replyTo: settings.email,
    fromName: school,
    subject: `${school} · ${booking.public_reference}`,
    text: text.filter(Boolean).join("\n"),
  });
}

export async function notifyBooking(booking, message, options) {
  try {
    return await emailBooking(booking, message, options);
  } catch (error) {
    console.error("Booking email could not be sent:", error.code || error.name);
    return false;
  }
}
