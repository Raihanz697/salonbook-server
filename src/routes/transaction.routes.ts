import { Router } from "express";
import Transaction from "../models/Transaction";
import { verifyAdmin, verifyJWT } from "../middleware/auth.middleware";
import { asyncHandler } from "../utils/httpError";

const router = Router();

// GET /api/transactions — admin only
router.get(
  "/",
  verifyJWT,
  verifyAdmin,
  asyncHandler(async (_req, res) => {
    const transactions = await Transaction.find()
      .populate("customerId", "name email image")
      .populate("appointmentId")
      .sort({ createdAt: -1 });
    res.json({ success: true, data: transactions, transactions });
  })
);

export default router;
