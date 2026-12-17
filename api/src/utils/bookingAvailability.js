import { readSchoolSettings, slotsForDate } from "./schoolWebsite.js";

const slotMinute = (date, time) => Date.parse(date + "T" + time + ":00Z") / 60000;

function peakBookings(bookings, start, duration) {
  const end = start + duration;
  const edges = bookings.flatMap((booking) => {
    const left = Math.max(start, booking.start);
    const right = Math.min(end, booking.end);
    return left < right ? [[left, 1], [right, -1]] : [];
  });
  edges.sort(([a, aChange], [b, bChange]) => a - b || aChange - bChange);
  let active = 0;
  let peak = 0;
  for (const [, change] of edges) {
    active += change;
    peak = Math.max(peak, active);
  }
  return peak;
}

export async function bookableSlots(client, schoolId, date, code, { excludeId = null, service, duration, offerId } = {}) {
  const settings = await readSchoolSettings(schoolId, client);
  const slots = slotsForDate(settings, date, code);
  const offers = settings.services.filter((item) => item.code === code && item.service === service);
  const offer = offerId ? offers.find((item) => item.id === offerId) : offers.length === 1 ? offers[0] : null;
  const minutes = duration || offer?.duration || 60;
  const needsOffer = !offer && (Boolean(offerId) || offers.length > 1);
  if (!slots.length || needsOffer) return { settings, slots: [], offer, minutes, needsOffer };
  const { rows } = await client.query(
    `SELECT to_char(booking_date, 'YYYY-MM-DD') AS date,
       left(booking_time::text, 5) AS time, duration_minutes
     FROM bookings
     WHERE school_id = $1 AND booking_date BETWEEN $2::date - 1 AND $2::date + 1
       AND status <> 'cancelled' AND ($3::bigint IS NULL OR id <> $3)`,
    [schoolId, date, excludeId],
  );
  const booked = rows.map((row) => {
    const start = slotMinute(row.date, row.time);
    return { start, end: start + row.duration_minutes };
  });
  return {
    settings, offer, minutes,
    slots: slots.filter((slot) => peakBookings(booked, slotMinute(date, slot.time), minutes) < slot.capacity),
  };
}
