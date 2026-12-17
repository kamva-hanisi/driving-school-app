import express from "express";
import { verifyToken } from "../middleware/authMiddleware.js";
import {
  createBooking,
  deleteBooking,
  getPublicBookingStatus,
  getBookingSummary,
  getBookings,
  getUnavailableSlots,
  getAvailableSlots,
  requestBookingAccess,
  requestBookingChange,
  getBookingChangeSlots,
  resolveBookingChange,
  updatePublicBookingDetails,
  updateBookingStatus,
} from "../controllers/bookingController.js";

const router = express.Router();

router.post("/", createBooking);
router.get("/unavailable", getUnavailableSlots);
router.get("/availability", getAvailableSlots);
router.get("/public/:reference", getPublicBookingStatus);
router.patch("/public/:reference", updatePublicBookingDetails);
router.post("/public/:reference/access", requestBookingAccess);
router.post("/public/:reference/change", requestBookingChange);
router.get("/public/:reference/availability", getBookingChangeSlots);
router.get("/summary", verifyToken, getBookingSummary);
router.get("/", verifyToken, getBookings);
router.patch("/:id/status", verifyToken, updateBookingStatus);
router.patch("/:id/change", verifyToken, resolveBookingChange);
router.delete("/:id", verifyToken, deleteBooking);

export default router;
