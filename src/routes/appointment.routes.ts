import { Router } from "express";
import { ObjectId } from "mongodb";
import {
  appointmentsCollection,
  idFilter,
  idVariants,
  isValidObjectId,
  refFilter,
  servicesCollection,
  usersCollection,
} from "../config/db";
import { verifyAdmin, verifyCustomer, verifyJWT } from "../middleware/auth.middleware";
import { HttpError, asyncHandler } from "../utils/httpError";

const router = Router();

// Populate replacement: fetch the referenced
// service/customer and expose them both as the populated ref field and as
// `service` / `customer` aliases (same response shape as before).
async function withService(a: any) {
  if (!a) return a;
  const services = await servicesCollection();
  const service = await services.findOne({ _id: { $in: idVariants(a.serviceId) } } as any);
  return { ...a, serviceId: service ?? a.serviceId, service: service ?? null };
}

async function withCustomerAndService(a: any) {
  if (!a) return a;
  const base = await withService(a);
  const users = await usersCollection();
  const customerDoc: any = await users.findOne(
    { _id: { $in: idVariants(a.customerId) } } as any,
    { projection: { name: 1, email: 1, image: 1, phone: 1 } }
  );
  return { ...base, customerId: customerDoc ?? a.customerId, customer: customerDoc ?? null };
}

async function hydrateList(list: any[], withCustomer = false) {
  const out = [];
  for (const a of list) out.push(withCustomer ? await withCustomerAndService(a) : await withService(a));
  return out;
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
    if (!isValidObjectId(serviceId)) throw new HttpError(404, "Service not found");

    const services = await servicesCollection();
    const service: any = await services.findOne(idFilter(serviceId) as any);
    if (!service) throw new HttpError(404, "Service not found");
    if (service.status !== "active") throw new HttpError(400, "Service is inactive and cannot be booked");

    const appointments = await appointmentsCollection();
    const dateStr = String(appointmentDate).trim();
    const variants = Array.from(new Set([dateStr, dateStr.slice(0, 10)]));
    const duplicate = await appointments.findOne({
      serviceId: { $in: idVariants(service._id) },
      appointmentDate: { $in: variants },
      timeSlot: String(timeSlot),
      status: { $in: ["pending", "confirmed"] },
    } as any);
    if (duplicate) throw new HttpError(409, "This time slot is already booked for the selected service");

    const now = new Date();
    const doc: any = {
      _id: new ObjectId(),
      serviceId: service._id,
      customerId: isValidObjectId(req.user!.id) ? new ObjectId(req.user!.id) : req.user!.id,
      appointmentDate: dateStr,
      timeSlot: String(timeSlot),
      message: b.message || "",
      servicePrice: service.price,
      paymentStatus: "unpaid",
      status: "pending",
      createdAt: now,
      updatedAt: now,
    };
    await appointments.insertOne(doc);
    const data = await withService(doc);
    res.status(201).json({ success: true, data, appointment: data });
  })
);

// GET /api/appointments/my — customer's own, populated with service
router.get(
  "/my",
  verifyJWT,
  verifyCustomer,
  asyncHandler(async (req, res) => {
    const docs = await (await appointmentsCollection())
      .find(refFilter("customerId", req.user!.id) as any)
      .sort({ createdAt: -1 })
      .toArray();
    const data = await hydrateList(docs);
    res.json({ success: true, data, appointments: data });
  })
);

// GET /api/appointments — admin only, all populated with customer & service
router.get(
  "/",
  verifyJWT,
  verifyAdmin,
  asyncHandler(async (_req, res) => {
    const docs = await (await appointmentsCollection()).find().sort({ createdAt: -1 }).toArray();
    const data = await hydrateList(docs, true);
    res.json({ success: true, data, appointments: data });
  })
);

// PATCH /api/appointments/:id/cancel
router.patch(
  "/:id/cancel",
  verifyJWT,
  asyncHandler(async (req, res) => {
    if (!isValidObjectId(req.params.id)) throw new HttpError(404, "Appointment not found");
    const appointments = await appointmentsCollection();
    const appt: any = await appointments.findOne(idFilter(req.params.id) as any);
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
    await appointments.updateOne({ _id: appt._id }, { $set: { status: "cancelled", updatedAt: new Date() } });
    const updated = await appointments.findOne({ _id: appt._id });
    const data = await withService(updated);
    res.json({ success: true, data, appointment: data });
  })
);

// PATCH /api/appointments/:id/confirm — admin only, pending -> confirmed
router.patch(
  "/:id/confirm",
  verifyJWT,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    if (!isValidObjectId(req.params.id)) throw new HttpError(404, "Appointment not found");
    const appointments = await appointmentsCollection();
    const appt: any = await appointments.findOne(idFilter(req.params.id) as any);
    if (!appt) throw new HttpError(404, "Appointment not found");
    if (appt.status !== "pending") throw new HttpError(400, "Only pending appointments can be confirmed");
    await appointments.updateOne({ _id: appt._id }, { $set: { status: "confirmed", updatedAt: new Date() } });
    const updated = await appointments.findOne({ _id: appt._id });
    const data = await withService(updated);
    res.json({ success: true, data, appointment: data });
  })
);

export default router;
