import { Router } from "express";
import mongoose from "mongoose";
import Appointment from "../models/Appointment";
import Service from "../models/Service";
import { verifyAdmin, verifyCustomer, verifyJWT } from "../middleware/auth.middleware";
import { HttpError, asyncHandler } from "../utils/httpError";

const router = Router();

function withService(a: any) {
  if (!a) return a;
  const obj = typeof a.toObject === "function" ? a.toObject() : { ...a };
  return { ...obj, service: obj.serviceId ?? null };
}
function withCustomerAndService(a: any) {
  if (!a) return a;
  const obj = typeof a.toObject === "function" ? a.toObject() : { ...a };
  return { ...obj, service: obj.serviceId ?? null, customer: obj.customerId ?? null };
}

// POST /api/appointments — customer only
router.post(
  "/",
  verifyJWT,
  verifyCustomer,
  asyncHandler(async (req, res) => {
    const b = req.body || {};
    const serviceId = b.serviceId || b.service;
    const appointmentDate = b.appointmentDate || b.date;
    const timeSlot = b.timeSlot || b.time;
    if (!serviceId) throw new HttpError(400, "serviceId is required");
    if (!appointmentDate) throw new HttpError(400, "appointmentDate is required");
    if (!timeSlot) throw new HttpError(400, "timeSlot is required");
    if (!mongoose.isValidObjectId(serviceId)) throw new HttpError(404, "Service not found");

    const service: any = await Service.findById(serviceId);
    if (!service) throw new HttpError(404, "Service not found");
    if (service.status !== "active") throw new HttpError(400, "Service is inactive and cannot be booked");

    const dateStr = String(appointmentDate).trim();
    const variants = Array.from(new Set([dateStr, dateStr.slice(0, 10)]));
    const duplicate = await Appointment.findOne({
      serviceId: service._id,
      appointmentDate: { $in: variants },
      timeSlot: String(timeSlot),
      status: { $in: ["pending", "confirmed"] },
    });
    if (duplicate) throw new HttpError(409, "This time slot is already booked for the selected service");

    const appointment = await Appointment.create({
      serviceId: service._id,
      customerId: req.user!.id,
      appointmentDate: dateStr,
      timeSlot: String(timeSlot),
      message: b.message || "",
      servicePrice: service.price,
      paymentStatus: "unpaid",
      status: "pending",
    });
    const populated = await appointment.populate("serviceId");
    res.status(201).json({ success: true, data: withService(populated), appointment: withService(populated) });
  })
);

// GET /api/appointments/my — customer's own, populated with service
router.get(
  "/my",
  verifyJWT,
  verifyCustomer,
  asyncHandler(async (req, res) => {
    const appointments = await Appointment.find({ customerId: req.user!.id })
      .populate("serviceId")
      .sort({ createdAt: -1 });
    res.json({ success: true, data: appointments.map(withService), appointments: appointments.map(withService) });
  })
);

// GET /api/appointments — admin only, all populated with customer & service
router.get(
  "/",
  verifyJWT,
  verifyAdmin,
  asyncHandler(async (_req, res) => {
    const appointments = await Appointment.find()
      .populate("customerId", "name email image phone")
      .populate("serviceId")
      .sort({ createdAt: -1 });
    const data = appointments.map(withCustomerAndService);
    res.json({ success: true, data, appointments: data });
  })
);

// PATCH /api/appointments/:id/cancel
router.patch(
  "/:id/cancel",
  verifyJWT,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, "Appointment not found");
    const appt: any = await Appointment.findById(req.params.id);
    if (!appt) throw new HttpError(404, "Appointment not found");
    if (appt.status === "cancelled") throw new HttpError(400, "Appointment is already cancelled");

    const isAdmin = req.user!.role === "admin";
    const isOwner = String(appt.customerId) === req.user!.id;
    if (!isAdmin && !isOwner) throw new HttpError(403, "Forbidden: you can only cancel your own appointments");

    if (isAdmin) {
      if (!["pending", "confirmed"].includes(appt.status)) throw new HttpError(400, `Cannot cancel a ${appt.status} appointment`);
    } else {
      // customer: own pending only
      if (appt.status !== "pending") throw new HttpError(403, "Customers can only cancel pending appointments");
    }
    appt.status = "cancelled";
    await appt.save();
    const populated = await appt.populate("serviceId");
    res.json({ success: true, data: withService(populated), appointment: withService(populated) });
  })
);

// PATCH /api/appointments/:id/confirm — admin only, pending -> confirmed
router.patch(
  "/:id/confirm",
  verifyJWT,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, "Appointment not found");
    const appt: any = await Appointment.findById(req.params.id);
    if (!appt) throw new HttpError(404, "Appointment not found");
    if (appt.status !== "pending") throw new HttpError(400, "Only pending appointments can be confirmed");
    appt.status = "confirmed";
    await appt.save();
    const populated = await appt.populate("serviceId");
    res.json({ success: true, data: withService(populated), appointment: withService(populated) });
  })
);

export default router;
