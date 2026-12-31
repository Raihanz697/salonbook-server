import { Router } from "express";
import {
  appointmentsCollection,
  refFilter,
  servicesCollection,
  transactionsCollection,
  usersCollection,
} from "../config/db";
import { verifyAdmin, verifyCustomer, verifyJWT } from "../middleware/auth.middleware";
import { asyncHandler } from "../utils/httpError";

const router = Router();

async function appointmentCounts(filter: any = {}) {
  const appointments = await appointmentsCollection();
  const [total, pending, confirmed, cancelled, paid, unpaid] = await Promise.all([
    appointments.countDocuments(filter),
    appointments.countDocuments({ ...filter, status: "pending" }),
    appointments.countDocuments({ ...filter, status: "confirmed" }),
    appointments.countDocuments({ ...filter, status: "cancelled" }),
    appointments.countDocuments({ ...filter, paymentStatus: "paid" }),
    appointments.countDocuments({ ...filter, paymentStatus: "unpaid" }),
  ]);
  return { total, totalAppointments: total, pending, confirmed, cancelled, paid, unpaid };
}

// GET /api/stats/customer
router.get(
  "/customer",
  verifyJWT,
  verifyCustomer,
  asyncHandler(async (req, res) => {
    const filter: any = refFilter("customerId", req.user!.id);
    const counts = await appointmentCounts(filter);
    const paidAppointments: any[] = await (await appointmentsCollection())
      .find({ ...filter, paymentStatus: "paid" })
      .toArray();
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
    const [users, services, transactions, appointments] = await Promise.all([
      usersCollection(),
      servicesCollection(),
      transactionsCollection(),
      appointmentsCollection(),
    ]);
    const [totalUsers, totalCustomers, totalServices, activeServices, inactiveServices, totalTransactions] =
      await Promise.all([
        users.countDocuments(),
        users.countDocuments({ role: "customer" }),
        services.countDocuments(),
        services.countDocuments({ status: "active" }),
        services.countDocuments({ status: "inactive" }),
        transactions.countDocuments(),
      ]);
    const revenueAgg = await transactions
      .aggregate([
        { $match: { status: "paid" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ])
      .toArray();
    const paidAgg = await appointments
      .aggregate([
        { $match: { paymentStatus: "paid" } },
        { $group: { _id: null, total: { $sum: "$servicePrice" } } },
      ])
      .toArray();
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
