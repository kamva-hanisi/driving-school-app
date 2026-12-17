import { randomUUID } from "node:crypto";
import db from "../config/db.js";
import { clientBookingUrl, hasBookingAccess, notifyBooking } from "../utils/bookingAccess.js";
import { bookingTransaction, dateOnly, isFutureSlot } from "../utils/schoolWebsite.js";
import {
  amountInCents, formPairs, hasValidSignature, isPayfastSource, payfastConfig, payfastSignature,
} from "../utils/payfast.js";

const checkoutReference = /^PF-[a-f0-9-]{36}$/;

export async function createPayment(req, res) {
  const reference = req.params.reference.toUpperCase();
  const config = payfastConfig();
  res.set("Cache-Control", "no-store");
  if (!config) return res.status(503).json({ message: "Payfast is currently unavailable. Contact your school." });
  if (!hasBookingAccess(req, reference)) return res.status(403).json({ message: "Open your secure booking link to pay the deposit." });

  const booking = await bookingTransaction(async (client) => {
    const { rows: [record] } = await client.query(
      "SELECT * FROM bookings WHERE public_reference = $1 AND school_id = $2 FOR UPDATE",
      [reference, config.targetSchool],
    );
    if (!record || !["pending", "confirmed"].includes(record.status) || record.deposit_amount_cents <= 0 ||
        !record.customer_email || record.deposit_paid_at ||
        !isFutureSlot(dateOnly(record.booking_date), String(record.booking_time).slice(0, 5))) return null;
    if (record.payment_reference && !checkoutReference.test(record.payment_reference)) return null;
    if (!record.payment_reference) {
      record.payment_reference = "PF-" + randomUUID();
      await client.query("UPDATE bookings SET payment_reference = $1 WHERE id = $2", [record.payment_reference, record.id]);
    }
    return record;
  });
  if (!booking) return res.status(409).json({ message: "This booking has no available Payfast deposit. Contact the school for payment help." });

  const returnUrl = clientBookingUrl(booking);
  const cancelUrl = new URL(returnUrl);
  returnUrl.searchParams.set("payment", "returned");
  cancelUrl.searchParams.set("payment", "cancelled");
  const fields = {
    merchant_id: config.merchantId,
    merchant_key: config.merchantKey,
    return_url: returnUrl.href,
    cancel_url: cancelUrl.href,
    notify_url: config.notifyUrl,
    email_address: booking.customer_email,
    m_payment_id: booking.payment_reference,
    amount: (booking.deposit_amount_cents / 100).toFixed(2),
    item_name: "DriveEasy deposit " + reference,
  };
  fields.signature = payfastSignature(formPairs(Object.entries(fields)), config.passphrase);
  return res.json({ url: "https://" + config.host + "/eng/process", fields });
}

export async function receivePayment(req, res) {
  const config = payfastConfig();
  if (!config || !Buffer.isBuffer(req.body)) return res.sendStatus(400);
  const pairs = [...new URLSearchParams(req.body.toString("utf8"))];
  const payment = Object.fromEntries(pairs);
  if (Object.keys(payment).length !== pairs.length || Object.hasOwn(payment, "passphrase")) return res.sendStatus(400);
  const signedForm = formPairs(pairs.filter(([key]) => key !== "signature"));
  if (!hasValidSignature(signedForm, payment.signature, config.passphrase)) return res.sendStatus(401);
  if (payment.merchant_id !== config.merchantId) return res.sendStatus(403);
  if (payment.payment_status !== "COMPLETE") return res.sendStatus(200);

  const amount = amountInCents(payment.amount_gross);
  if (!checkoutReference.test(payment.m_payment_id || "") || !/^\d{1,40}$/.test(payment.pf_payment_id || "") ||
      amount == null || amount <= 0) return res.sendStatus(400);

  const { rows: [existing] } = await db.query(
    "SELECT deposit_paid_at, payment_provider_id FROM bookings WHERE payment_reference = $1 AND school_id = $2 AND deposit_amount_cents = $3",
    [payment.m_payment_id, config.targetSchool, amount],
  );
  if (!existing) return res.sendStatus(400);
  if (existing.deposit_paid_at && existing.payment_provider_id === payment.pf_payment_id) return res.sendStatus(200);
  if (existing.deposit_paid_at) return res.sendStatus(409);

  try {
    if (!await isPayfastSource(req)) return res.sendStatus(403);
    const confirmation = await fetch("https://" + config.host + "/eng/query/validate", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: signedForm,
      redirect: "error",
      signal: AbortSignal.timeout(7000),
    });
    if (!confirmation.ok || (await confirmation.text()).trim() !== "VALID") return res.sendStatus(502);
  } catch (error) {
    console.error("Payfast notification verification failed:", error.code || error.name);
    return res.sendStatus(503);
  }

  let booking;
  try {
    const saved = await db.query(
      "UPDATE bookings SET deposit_paid_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP, payment_provider_id = $4 " +
      "WHERE payment_reference = $1 AND school_id = $2 AND deposit_amount_cents = $3 AND deposit_paid_at IS NULL RETURNING *",
      [payment.m_payment_id, config.targetSchool, amount, payment.pf_payment_id],
    );
    booking = saved.rows[0];
  } catch (error) {
    if (error.code === "23505") return res.sendStatus(409);
    throw error;
  }
  if (booking) {
    await notifyBooking(booking, "We received your Payfast deposit of R" + (amount / 100).toFixed(2) +
      ". Payfast payment reference: " + payment.pf_payment_id + ".");
  }
  return res.sendStatus(200);
}
