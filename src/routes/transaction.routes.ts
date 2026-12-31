import { Router } from "express";
import { appointmentsCollection, idVariants, transactionsCollection, usersCollection } from "../config/db";
import { verifyAdmin, verifyJWT } from "../middleware/auth.middleware";
import { asyncHandler } from "../utils/httpError";

const router = Router();

// GET /api/transactions — admin only
router.get(
  "/",
  verifyJWT,
  verifyAdmin,
  asyncHandler(async (_req, res) => {
    const docs = await (await transactionsCollection()).find().sort({ createdAt: -1 }).toArray();
    const users = await usersCollection();
    const appointments = await appointmentsCollection();
    const data = [];
    for (const t of docs as any[]) {
      const customer: any = await users.findOne(
        { _id: { $in: idVariants(t.customerId) } } as any,
        { projection: { name: 1, email: 1, image: 1 } }
      );
      const appointment: any = await appointments.findOne({ _id: { $in: idVariants(t.appointmentId) } } as any);
      data.push({
        ...t,
        customerId: customer ?? t.customerId,
        customer: customer ?? null,
        appointmentId: appointment ?? t.appointmentId,
        appointment: appointment ?? null,
      });
    }
    res.json({ success: true, data, transactions: data });
  })
);

export default router;
