import { Router } from "express";
import Appointment from "../models/Appointment";
import Service from "../models/Service";
import Transaction from "../models/Transaction";
import User from "../models/User";
import { verifyAdmin, verifyCustomer, verifyJWT } from "../middleware/auth.middleware";
import { asyncHandler } from "../utils/httpError";

const router = Router();

async function appointmentCounts(filter: any = {}) {
  const [total, pending, confirmed, cancelled, paid, unpaid] = await Promise.all([
    Appointment.countDocuments(filter),
    Appointment.countDocuments({ ...filter, status: "pending" }),
    Appointment.countDocuments({ ...filter, status: "confirmed" }),
    Appointment.countDocuments({ ...filter, status: "cancelled" }),
    Appointment.countDocuments({ ...filter, paymentStatus: "paid" }),
    Appointment.countDocuments({ ...filter, paymentStatus: "unpaid" }),
  ]);
  return { total, totalAppointments: total, pending, confirmed, cancelled, paid, unpaid };
}

// GET /api/stats/customer
router.get(
  "/customer",
  verifyJWT,
  verifyCustomer,
  asyncHandler(async (req, res) => {
    const filter = { customerId: req.user!.id };
    const counts = await appointmentCounts(filter);
    const paidAppointments = await Appointment.find({ ...filter, paymentStatus: "paid" }).lean();
    const totalSpent = paidAppointments.reduce((s: number, a: any) => s + Number(a.servicePrice || 0), 0);
    const servicesBooked = new Set(paidAppointments.map((a: any) => String(a.serviceId))).size;
    const stats = { ...counts, totalSpent, totalPaid: totalSpent, servicesBooked };
    res.json({ success: true, data: stats, stats });
  })
);

// GET /api/stats/admin
router.get(
  "/admin",
  verifyJWT,
  verifyAdmin,
  asyncHandler(async (_req, res) => {
    const counts = await appointmentCounts();
    const [totalUsers, totalCustomers, totalServices, activeServices, inactiveServices, totalTransactions] =
      await Promise.all([
        User.countDocuments(),
        User.countDocuments({ role: "customer" }),
        Service.countDocuments(),
        Service.countDocuments({ status: "active" }),
        Service.countDocuments({ status: "inactive" }),
        Transaction.countDocuments(),
      ]);
    const revenueAgg = await Transaction.aggregate([
      { $match: { status: "paid" } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]);
    const paidAgg = await Appointment.aggregate([
      { $match: { paymentStatus: "paid" } },
      { $group: { _id: null, total: { $sum: "$servicePrice" } } },
    ]);
    const totalRevenue = revenueAgg[0]?.total ?? paidAgg[0]?.total ?? 0;
    const stats = {
      ...counts,
      totalUsers,
      totalCustomers,
      customers: totalCustomers,
      users: totalUsers,
      totalServices,
      services: totalServices,
      activeServices,
      inactiveServices,
      totalTransactions,
      transactions: totalTransactions,
      totalRevenue,
      revenue: totalRevenue,
    };
    res.json({ success: true, data: stats, stats });
  })
);

export default router;
