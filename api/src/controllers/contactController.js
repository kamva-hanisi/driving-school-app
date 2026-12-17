import db from "../config/db.js";
import { sendContactEmail } from "../utils/mailer.js";
import { readSchoolSettings, resolvePublicSchool, validEmail } from "../utils/schoolWebsite.js";

const trim = (value) => typeof value === "string" ? value.trim() : "";

export async function sendContactMessage(req, res) {
  const name = trim(req.body.name);
  const email = trim(req.body.email).toLowerCase();
  const phone = trim(req.body.phone);
  const subject = trim(req.body.subject);
  const message = trim(req.body.message);
  if (!name || name.length > 150 || !validEmail(email) || phone.length > 40 ||
      !subject || subject.length > 150 || !message || message.length > 5000) {
    return res.status(400).json({ message: "Enter your name, valid email, subject and message within the form limits." });
  }

  const schoolId = await resolvePublicSchool(req.body.school_id);
  if (!schoolId) return res.status(404).json({ message: "Open your driving school’s booking link to send a message." });
  const school = await readSchoolSettings(schoolId);
  await db.query(
    `INSERT INTO contact_messages (name, email, phone, subject, message, school_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [name, email, phone || null, subject, message, schoolId],
  );

  const recipient = school.email || (Number(process.env.DEFAULT_SCHOOL_ID) === schoolId ? process.env.CONTACT_TO_EMAIL : "");
  let emailSent = false;
  try {
    const result = await sendContactEmail({ recipient, name, email, phone, subject, message });
    emailSent = result.sent;
  } catch (error) {
    console.error("Contact email could not be sent:", error.code || error.name);
  }
  return res.status(201).json({ message: "Your message was sent to the school.", emailSent });
}
