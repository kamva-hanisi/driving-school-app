import express from "express";
import cors from "cors";

import authRoutes from "./routes/authRoutes.js";
import bookingRoutes from "./routes/bookingRoutes.js";
import contactRoutes from "./routes/contactRoutes.js";
import schoolRoutes from "./routes/schoolRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import reminderRoutes from "./routes/reminderRoutes.js";
import { receivePayment } from "./controllers/paymentController.js";
import { pingDatabase } from "./config/db.js";

const app = express();

const normalizeOrigin = (value) => {
  if (!value) {
    return "";
  }

  try {
    return new URL(value).origin;
  } catch {
    return value.replace(/\/+$/, "");
  }
};

const allowedOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((origin) => normalizeOrigin(origin.trim()))
  .filter(Boolean);

const corsOptions =
  allowedOrigins.length > 0
    ? {
        origin(origin, callback) {
          if (!origin || allowedOrigins.includes(normalizeOrigin(origin))) {
            callback(null, true);
            return;
          }

          callback(null, false);
        },
      }
    : undefined;

// Global middleware for cross-origin requests and JSON request parsing.
app.use(cors(corsOptions));
app.post("/api/payments/webhook", express.raw({ type: "application/x-www-form-urlencoded", limit: "16kb" }), receivePayment);
app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    name: "Driving School API",
    status: "ok",
    health: "/api/health",
  });
});

app.get("/api/health", async (_req, res) => {
  try {
    await pingDatabase();
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    console.error("Database health check failed:", error.message);
    res.status(503).json({ status: "error", database: "disconnected" });
  }
});

// Feature routes are mounted under the API namespace.
app.use("/api/auth", authRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/schools", schoolRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/reminders", reminderRoutes);

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.status === 400 || error.status === 413) {
    return res.status(error.status).json({ message: "Invalid request body." });
  }
  console.error("API request failed:", error.code || error.name);
  return res.status(500).json({ message: "The request could not be completed. Please try again." });
});

export default app;
