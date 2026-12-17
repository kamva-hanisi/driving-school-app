import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import dns from "node:dns/promises";
import { once } from "node:events";
import test from "node:test";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import pg from "pg";
import app from "../src/app.js";
import db from "../src/config/db.js";
import { prepareProduction } from "../src/config/prepareProduction.js";
import { migrateSchoolWebsite } from "../src/config/schoolMigration.js";
import { hasBookingAccess, issueBookingAccess, publicBooking } from "../src/utils/bookingAccess.js";
import { codes, defaultSettings, slotsForDate, validateSettings } from "../src/utils/schoolWebsite.js";

process.env.JWT_SECRET = randomUUID();

test("a learner token unlocks one booking and cannot authenticate as staff", () => {
  const booking = { public_reference: "DRV-01234567", customer_name: "Test Learner", status: "pending" };
  const token = issueBookingAccess(booking);
  const request = { get: () => "Bearer " + token };
  assert.equal(hasBookingAccess(request, booking.public_reference), true);
  assert.equal(hasBookingAccess(request, "DRV-AABBCCDD"), false);
  assert.throws(() => jwt.verify(token, process.env.JWT_SECRET));
  assert.deepEqual(publicBooking(booking, false), { reference: booking.public_reference, status: "pending", verified: false });
});

test("dated overrides replace weekly availability and holidays close the full day", () => {
  const date = "2099-03-02";
  const day = new Date(date + "T00:00:00Z").getUTCDay();
  const settings = validateSettings({
    ...defaultSettings,
    name: "Test School",
    schedule: [{ day, time: "09:00", capacity: 1, codes }],
    scheduleOverrides: [
      { date, time: "09:00", capacity: 0, codes: [] },
      { date, time: "10:00", capacity: 2, codes: ["Code 10"] },
    ],
  });
  assert.deepEqual(slotsForDate(settings, date, "Code 8"), []);
  assert.deepEqual(slotsForDate(settings, date, "Code 10").map((slot) => slot.time), ["10:00"]);
  assert.deepEqual(slotsForDate({ ...settings, closedDates: [date] }, date), []);
});

test("PostgreSQL booking, privacy, cancellation, enquiries and deposit flow", {
  skip: process.env.BOOKING_TEST_POSTGRES !== "1",
  timeout: 45000,
}, async () => {
  const host = db.options.connectionString ? new URL(db.options.connectionString).hostname : db.options.host;
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(host), "The integration test requires a loopback database");
  const schema = "booking_test_" + randomUUID().replaceAll("-", "");
  const setup = new pg.Client(db.options);
  await setup.connect();
  let server;
  const fetchLocal = globalThis.fetch;
  const createTransport = nodemailer.createTransport;
  const lookup = dns.lookup;
  try {
    await setup.query("CREATE SCHEMA " + schema);
    db.options.options = "-c search_path=" + schema;
    await setup.query("SET search_path TO " + schema);
    await setup.query(`
      CREATE TABLE users (id bigint PRIMARY KEY, school_id bigint, role text, name text, email text, account_status text);
      CREATE TABLE bookings (
        id serial PRIMARY KEY, school_id bigint, public_reference varchar(16) UNIQUE, customer_name text,
        customer_email text NOT NULL, customer_phone text, code text, service text, booking_date date,
        booking_time time, status text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
      );
      CREATE TABLE contact_messages (id serial PRIMARY KEY, name text, email text, phone text, subject text, message text);
      INSERT INTO users (id, school_id, role, name) VALUES (1, 91, 'owner', 'Test Owner'), (2, 92, 'owner', 'Another Owner');
      INSERT INTO bookings (school_id, public_reference, customer_name, customer_email, booking_date, booking_time, status)
      VALUES (91, 'DRV-01234567', 'Original Customer', 'legacy@example.test', '2099-03-02', '09:00', 'cancelled');
    `);
    await migrateSchoolWebsite();
    await migrateSchoolWebsite();

    delete process.env.DEFAULT_SCHOOL_ID;
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_USER = "local-test@example.test";
    process.env.SMTP_PASS = randomUUID();
    process.env.REMINDER_JOB_SECRET = randomUUID();
    const mail = [];
    nodemailer.createTransport = () => ({ sendMail: async (message) => { mail.push(message); } });
    delete process.env.VERCEL;
    process.env.PAYFAST_PASSPHRASE = randomUUID() + " with * space";
    process.env.PAYFAST_MERCHANT_ID = "10000000";
    process.env.PAYFAST_MERCHANT_KEY = "test-merchant-key";
    process.env.PAYFAST_SCHOOL_ID = "91";
    process.env.PAYFAST_SANDBOX = "true";
    process.env.PUBLIC_CLIENT_URL = "https://client.example.test";
    process.env.PUBLIC_API_URL = "https://api.example.test/api";
    let sourceAddress = "192.0.2.1";
    dns.lookup = async () => [{ address: sourceAddress, family: 4 }];
    let expectedValidationBody;
    let validations = 0;
    globalThis.fetch = async (url, options) => {
      assert.equal(url, "https://sandbox.payfast.co.za/eng/query/validate");
      assert.equal(options.body, expectedValidationBody);
      validations++;
      return new Response("VALID");
    };

    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const root = "http://127.0.0.1:" + server.address().port + "/api";
    const api = async (method, path, data, token, extraHeaders) => {
      const response = await fetchLocal(root + path, {
        method, body: typeof data === "string" ? data : data === undefined ? undefined : JSON.stringify(data),
        headers: {
          "Content-Type": typeof data === "string" ? "application/x-www-form-urlencoded" : "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
          ...extraHeaders,
        },
      });
      return { status: response.status, data: response.headers.get("content-type")?.includes("json") ? await response.json() : await response.text() };
    };
    const owner = jwt.sign({ id: 1, school_id: 91, role: "owner" }, process.env.JWT_SECRET);
    const otherOwner = jwt.sign({ id: 2, school_id: 92, role: "owner" }, process.env.JWT_SECRET);
    const date = "2099-03-02";
    const day = new Date(date + "T00:00:00Z").getUTCDay();
    const settings = await api("PUT", "/schools/settings", {
      ...defaultSettings, name: "Test School",
      services: [{ code: "Code 8", service: "Driving Lesson", title: "Introduction", price: 250, duration: 90, deposit: 100 }],
      schedule: ["09:00", "10:00", "11:00"].map((time) => ({ day, time, codes, capacity: 1 })),
    }, owner);
    assert.equal(settings.status, 200);
    assert.equal((await api("GET", "/schools/public")).status, 404);
    assert.equal((await api("GET", "/schools/public?school_id=91")).data.name, "Test School");

    const enquiry = { name: "Example Customer", email: "example@example.test", subject: "Lessons", message: "I would like to ask about lessons.", school_id: 91 };
    assert.equal((await api("POST", "/contact", enquiry)).status, 201);
    assert.equal((await api("GET", "/schools/messages", undefined, owner)).data.length, 1);
    assert.deepEqual((await api("GET", "/schools/messages", undefined, otherOwner)).data, []);
    const payload = {
      name: enquiry.name, email: enquiry.email, phone: "+27695864843",
      code: "Code 8", service: "Driving Lesson", date, time: "09:00", school_id: 91,
      offer_id: settings.data.services[0].id,
    };
    const results = await Promise.all([api("POST", "/bookings", payload), api("POST", "/bookings", payload)]);
    assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
    const { booking, accessToken } = results.find((result) => result.status === 201).data;
    assert.equal(booking.offer.title, "Introduction");
    assert.ok(mail.some((message) => message.text.includes("booking/status/" + booking.reference) && message.text.includes("#access=")));

    const path = "/bookings/public/" + booking.reference;
    assert.deepEqual((await api("GET", path)).data, { reference: booking.reference, status: "pending", verified: false });
    assert.equal((await api("PATCH", path, payload)).status, 403);
    assert.equal((await api("GET", path, undefined, accessToken)).data.name, enquiry.name);
    const available = "/bookings/availability?date=" + date + "&school_id=91&code=Code%208";
    assert.deepEqual((await api("GET", available)).data, ["11:00"]);
    const checkoutPath = "/payments/" + booking.reference + "/checkout";
    assert.equal((await api("POST", checkoutPath, {})).status, 403);
    const { data: checkout } = await api("POST", checkoutPath, {}, accessToken);
    assert.equal(checkout.url, "https://sandbox.payfast.co.za/eng/process");
    assert.equal(checkout.fields.amount, "100.00");
    assert.equal(checkout.fields.notify_url, "https://api.example.test/api/payments/webhook");
    assert.ok(!Object.hasOwn(checkout.fields, "passphrase"));
    assert.deepEqual((await api("POST", checkoutPath, {}, accessToken)).data.fields, checkout.fields);

    const pairs = (fields) => new URLSearchParams(fields).toString().replaceAll("*", "%2A");
    const sign = (form) => createHash("md5").update(form + "&" + pairs({ passphrase: process.env.PAYFAST_PASSPHRASE })).digest("hex");
    const { signature, ...checkoutFields } = checkout.fields;
    assert.equal(signature, sign(pairs(checkoutFields)));
    const charge = { m_payment_id: checkout.fields.m_payment_id, pf_payment_id: "187654321",
      payment_status: "COMPLETE", item_name: "Code 8 + deposit * test",
      amount_gross: "100.00", merchant_id: "10000000" };
    const payloadFor = (fields) => pairs(fields) + "&signature=" + sign(pairs(fields));
    assert.equal((await api("POST", "/payments/webhook", pairs(charge) + "&signature=" + "0".repeat(32))).status, 401);
    assert.equal((await api("POST", "/payments/webhook", payloadFor({ ...charge, amount_gross: "1.00" }))).status, 400);
    assert.equal((await api("POST", "/payments/webhook", payloadFor(charge))).status, 403);
    sourceAddress = "127.0.0.1";
    expectedValidationBody = pairs(charge);
    assert.equal((await api("POST", "/payments/webhook", payloadFor(charge))).status, 200);
    assert.equal((await api("POST", "/payments/webhook", payloadFor(charge))).status, 200);
    assert.equal(validations, 1);
    assert.ok((await api("GET", path, undefined, accessToken)).data.depositPaidAt);
    assert.equal((await api("GET", path, undefined, accessToken)).data.paymentReference, charge.pf_payment_id);
    assert.equal(mail.filter((message) => message.text.includes("We received your Payfast deposit")).length, 1);

    assert.equal((await api("POST", path + "/change", { type: "reschedule", date, time: "11:00" }, accessToken)).status, 201);
    const bookings = (await api("GET", "/bookings", undefined, owner)).data;
    const record = bookings.find((item) => item.public_reference === booking.reference);
    assert.equal((await api("PATCH", "/bookings/" + record.id + "/change", { decision: "approve" }, otherOwner)).status, 404);
    assert.equal((await api("PATCH", "/bookings/" + record.id + "/change", { decision: "approve" }, owner)).status, 200);
    assert.equal((await api("GET", path, undefined, accessToken)).data.time, "11:00");
    assert.equal((await api("POST", path + "/change", { type: "cancel" }, accessToken)).status, 201);
    assert.equal((await api("PATCH", "/bookings/" + record.id + "/change", { decision: "approve" }, owner)).status, 200);
    assert.deepEqual((await api("GET", available)).data, ["09:00", "10:00", "11:00"]);
    const noEmail = await api("POST", "/bookings", {
      ...payload, school_id: 92, offer_id: null, email: null, date: "2099-03-03",
    });
    assert.equal(noEmail.status, 201);
    assert.equal(noEmail.data.booking.email, null);
    assert.match(noEmail.data.booking.reference, /^DRV-[A-F0-9]{24}$/);

    await setup.query(`INSERT INTO bookings (school_id, public_reference, customer_name, customer_email,
      booking_date, booking_time, status, code, service)
      SELECT 91, 'DRV-AABBCCDD', 'Reminder Recipient', 'reminder@example.test', due::date, due::time, 'confirmed', 'Code 8', 'Driving Lesson'
      FROM (SELECT (now() AT TIME ZONE 'Africa/Johannesburg') + interval '2 hours' AS due) reminder`);
    assert.equal((await api("POST", "/reminders", {})).status, 401);
    assert.deepEqual((await api("POST", "/reminders", {}, process.env.REMINDER_JOB_SECRET)).data, { sent: 1 });
    assert.deepEqual((await api("POST", "/reminders", {}, process.env.REMINDER_JOB_SECRET)).data, { sent: 0 });
    assert.equal(mail.filter((message) => message.text.includes("Reminder:")).length, 1);

    await setup.query(`INSERT INTO users (id, school_id, role, name, email) VALUES
      (3, NULL, 'admin', 'DriveEasy Owner', 'launch-owner@example.test'),
      (4, 91, 'admin', 'Another Staff Member', 'another-staff@example.test')`);
    process.env.VERCEL_ENV = "production";
    process.env.DRIVEEASY_OWNER_EMAIL = "another-staff@example.test";
    process.env.DEFAULT_SCHOOL_ID = "8";
    delete process.env.PUBLIC_CLIENT_URL;
    delete process.env.PUBLIC_API_URL;
    delete process.env.PAYFAST_SCHOOL_ID;
    await assert.rejects(prepareProduction(), { code: "DRIVEEASY_OWNER_REQUIRED" });
    process.env.DRIVEEASY_OWNER_EMAIL = "launch-owner@example.test";
    await Promise.all([prepareProduction(), prepareProduction()]);
    const driveEasy = await api("GET", "/schools/public");
    assert.equal(driveEasy.data.schoolId, 3);
    assert.equal(driveEasy.data.name, "DriveEasy");
    assert.equal(driveEasy.data.services.length, 12);
    assert.equal(process.env.PAYFAST_SCHOOL_ID, "3");
    assert.equal((await setup.query("SELECT role FROM users WHERE id = 3")).rows[0].role, "owner");
    assert.equal((await api("GET", "/schools/public?school_id=91")).data.name, "Test School");
  } finally {
    globalThis.fetch = fetchLocal;
    dns.lookup = lookup;
    nodemailer.createTransport = createTransport;
    if (server) {
      server.close();
      await once(server, "close");
    }
    await db.end();
    await setup.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
    await setup.end();
  }
});
