import express from "express";
import { timingSafeEqual } from "node:crypto";
import { bookingTransaction } from "../utils/schoolWebsite.js";
import { notifyBooking } from "../utils/bookingAccess.js";

const router = express.Router();

router.post("/", async (req, res) => {
  const expected = process.env.REMINDER_JOB_SECRET;
  const secret = req.get("Authorization") || "";
  if (!expected || Buffer.byteLength(secret) !== Buffer.byteLength("Bearer " + expected) ||
      !timingSafeEqual(Buffer.from(secret), Buffer.from("Bearer " + expected))) return res.sendStatus(401);

  const sent = await bookingTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM bookings
       WHERE status = 'confirmed' AND customer_email IS NOT NULL AND customer_email <> ''
         AND reminder_sent_at IS NULL
         AND ((booking_date + booking_time) AT TIME ZONE 'Africa/Johannesburg')
           BETWEEN CURRENT_TIMESTAMP AND CURRENT_TIMESTAMP + interval '24 hours'
       ORDER BY booking_date, booking_time LIMIT 4 FOR UPDATE SKIP LOCKED`,
    );
    const delivered = await Promise.all(rows.map(async (booking) => {
      if (!await notifyBooking(booking, "Reminder: your confirmed booking is coming up within 24 hours.", { client })) return false;
      await client.query("UPDATE bookings SET reminder_sent_at = CURRENT_TIMESTAMP WHERE id = $1", [booking.id]);
      return true;
    }));
    return delivered.filter(Boolean).length;
  });
  return res.json({ sent });
});

export default router;
