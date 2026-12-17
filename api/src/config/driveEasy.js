import { bookingTransaction, defaultSettings, lockSchoolSchedule, validateSettings } from "../utils/schoolWebsite.js";
import { assignOwnSchoolIfMissing } from "../utils/schoolOwner.js";

const email = "lucashanisi@gmail.com";
const phone = "+27695864843";
const rates = [
  ["Code 8", 300, 1350, 850, 100, 250, 250],
  ["Code 10", 350, 1600, 1100, 150, 300, 350],
  ["Code 14", 450, 2100, 1800, 200, 400, 500],
];

const starter = {
  ...defaultSettings, name: "DriveEasy", email, phone, whatsapp: phone,
  address: "1771 Umqalothi Cres, Greenfield, Katlehong, 1458, South Africa",
  hours: "Monday to Friday 08:00–16:00\nSaturday 10:00–15:00",
  serviceAreas: "Katlehong and nearby Ekurhuleni areas by arrangement",
  meetingPoint: "The school will confirm your meeting point before the session.",
  whatToBring: "Bring your valid learner’s licence and ID for a practical lesson. Ask the school what else you need for your session.",
  paymentInstructions: "When Payfast is available, pay the displayed deposit through your secure booking page. The deposit counts toward your total. The balance is due before your lesson, first package session or vehicle hire. If checkout is unavailable, contact DriveEasy to arrange payment.",
  bookingTerms: [
    "Booking and confirmation\nYour booking starts as a request. Wait for DriveEasy to confirm the time, meeting point and any separate fees. Government and test-centre fees are separate unless your written confirmation includes them.",
    "Payments and packages\nA Payfast deposit counts toward your total. The balance is due before the first session or vehicle hire. A package booking reserves the first lesson. Arrange remaining lessons with DriveEasy.",
    "Changes and refunds\nRequest a change from your secure booking page or phone or WhatsApp the school. With at least 24 hours’ notice, rescheduling is free and cancellation of an unused booking receives a full refund. For an unused portion of a partially completed package, contact DriveEasy for a refund calculation. With less notice or a missed session, DriveEasy will consider the circumstances and explain any reasonable charge before deducting it. If DriveEasy cancels, choose a new date or a refund for the affected service. Your legal rights still apply.",
  ].join("\n\n"),
  privacyPolicy: [
    "Information we collect\nDriveEasy uses your name, contact details, booking details and messages to answer enquiries, arrange lessons, send booking updates and handle payments and disputes.",
    "Payments and service providers\nOur hosting, email and payment providers process information needed to deliver those services. When online deposits are enabled, Payfast handles checkout and DriveEasy records the amount, outcome and payment reference. Enter payment details only on the provider’s checkout page.",
    "Access and retention\nA booking reference shows the booking status. A secure link unlocks personal details and booking changes. Keep that link private. DriveEasy retains information for booking administration, payment records and dispute resolution, and where required by law.",
    "Contact us\nEmail " + email + " with a privacy question or a request to access, correct or delete information. The school may verify your identity before responding.",
  ].join("\n\n"),
  schedule: defaultSettings.schedule.filter((slot) => slot.day !== 6 || slot.time >= "10:00"),
  services: rates.flatMap(([code, lesson, packagePrice, hire, lessonDeposit, packageDeposit, hireDeposit]) => [
    { code, service: "Driving Lesson", title: "Single driving lesson", duration: 60, price: lesson, deposit: lessonDeposit,
      description: "One hour of practical instruction with a training vehicle." },
    { code, service: "Driving Lesson", title: "Five-lesson package", duration: 60, price: packagePrice, deposit: packageDeposit,
      description: "Five one-hour lessons. Book the first online and arrange the remaining four with the school." },
    { code, service: "Car Hire", title: "Test-day vehicle hire", duration: 120, price: hire, deposit: hireDeposit,
      description: "Vehicle hire for one practical test, subject to test-centre and vehicle availability. Test-centre fees are separate." },
    { code, service: "Test Booking", title: "Test booking assistance",
      description: "Ask the school for a quote and the current test-centre fees before confirming." },
  ]),
};

export async function configureDriveEasy({ forProduction = false } = {}) {
  const owner = process.env.DRIVEEASY_OWNER_EMAIL?.trim().toLowerCase() || email;
  return bookingTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, school_id, role FROM users
       WHERE lower(btrim(email)) = $1 AND COALESCE(account_status, 'active') = 'active'
         AND (role = 'owner' OR ($2 AND role = 'admin' AND COALESCE(school_id, id) = id))
       FOR UPDATE`,
      [owner, forProduction],
    );
    if (rows.length !== 1) {
      const error = new Error("A unique active DriveEasy owner account is required.");
      error.code = "DRIVEEASY_OWNER_REQUIRED";
      throw error;
    }
    const account = await assignOwnSchoolIfMissing(rows[0], client);
    const id = account.school_id;
    if (!forProduction && process.env.DEFAULT_SCHOOL_ID && Number(process.env.DEFAULT_SCHOOL_ID) !== Number(id)) {
      throw new Error("The configured default school differs from the DriveEasy owner’s school.");
    }
    await lockSchoolSchedule(client, id);
    const { rows: [current] } = await client.query("SELECT settings FROM school_website_settings WHERE school_id = $1", [id]);
    const settings = { ...starter, ...current?.settings };
    if (settings.name && settings.name !== starter.name) throw new Error("The selected school has a different public name.");
    if (forProduction && current?.settings?.name === starter.name && Array.isArray(current.settings.services)) return id;
    for (const [key, value] of Object.entries(starter)) {
      if (typeof value === "string" && !settings[key]) settings[key] = value;
    }
    if (!settings.services.length) settings.services = starter.services;
    await client.query(
      `INSERT INTO school_website_settings (school_id, settings) VALUES ($1, $2)
       ON CONFLICT (school_id) DO UPDATE SET settings = EXCLUDED.settings`,
      [id, validateSettings(settings)],
    );
    return id;
  });
}
