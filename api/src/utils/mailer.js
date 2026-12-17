import nodemailer from "nodemailer";

const getEnv = (key) => process.env[key]?.trim();

const hasSmtpConfig = () =>
  Boolean(getEnv("SMTP_HOST") && getEnv("SMTP_USER") && getEnv("SMTP_PASS"));

const createTransporter = () => {
  if (!hasSmtpConfig()) {
    return null;
  }

  return nodemailer.createTransport({
    host: getEnv("SMTP_HOST"),
    port: Number(getEnv("SMTP_PORT") || 587),
    secure: getEnv("SMTP_SECURE") === "true",
    auth: {
      user: getEnv("SMTP_USER"),
      pass: getEnv("SMTP_PASS"),
    },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
  });
};

const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

export const sendContactEmail = async ({ recipient, name, email, phone, subject, message }) => {
  if (!recipient) return { sent: false };
  const transporter = createTransporter();

  if (!transporter) {
    return { sent: false, reason: "missing_smtp_config" };
  }

  const fromAddress = getEnv("MAIL_FROM") || getEnv("SMTP_USER");
  const safePhone = phone || "Not provided";
  const safe = {
    name: escapeHtml(name),
    email: escapeHtml(email),
    phone: escapeHtml(safePhone),
    subject: escapeHtml(subject),
    message: escapeHtml(message),
  };

  await transporter.sendMail({
    from: `"DriveEasy Contact" <${fromAddress}>`,
    to: recipient,
    replyTo: email,
    subject: `DriveEasy contact: ${subject}`,
    text: [
      `Name: ${name}`,
      `Email: ${email}`,
      `Phone: ${safePhone}`,
      `Subject: ${subject}`,
      "",
      message,
    ].join("\n"),
    html: `
      <h2>New DriveEasy contact message</h2>
      <p><strong>Name:</strong> ${safe.name}</p>
      <p><strong>Email:</strong> ${safe.email}</p>
      <p><strong>Phone:</strong> ${safe.phone}</p>
      <p><strong>Subject:</strong> ${safe.subject}</p>
      <p style="white-space: pre-line;">${safe.message}</p>
    `,
  });

  return { sent: true };
};

export async function sendBookingEmail({ to, replyTo, fromName, subject, text }) {
  const transporter = createTransporter();
  if (!transporter || !to) return false;
  await transporter.sendMail({
    from: getEnv("MAIL_FROM") || { name: fromName, address: getEnv("SMTP_USER") },
    to,
    replyTo: replyTo || undefined,
    subject,
    text,
  });
  return true;
}
