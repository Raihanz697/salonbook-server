import { Router } from "express";
import mongoose from "mongoose";
import User from "../models/User";
import { verifyAdmin, verifyJWT } from "../middleware/auth.middleware";
import { HttpError, asyncHandler } from "../utils/httpError";

const router = Router();
const pub = (u: any) => {
  const o = typeof u.toObject === "function" ? u.toObject() : { ...u };
  delete o.__v;
  return o;
};

// PATCH /api/users/profile — authenticated user updates own profile ONLY
router.patch(
  "/profile",
  verifyJWT,
  asyncHandler(async (req, res) => {
    const b = req.body || {};
    const update: any = {};
    if (b.name !== undefined) update.name = b.name;
    if (b.image !== undefined) update.image = b.image;
    if (b.phone !== undefined) update.phone = b.phone;
    // role, isBlocked, email are intentionally never updatable here.
    const user = await User.findByIdAndUpdate(req.user!.id, { $set: update }, { returnDocument: 'after', runValidators: true });
    if (!user) throw new HttpError(404, "User not found");
    res.json({ success: true, data: pub(user), user: pub(user) });
  })
);

// GET /api/users — admin only, list customers
router.get(
  "/",
  verifyJWT,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const role = req.query.role ? String(req.query.role) : "customer";
    const users = await User.find({ role } as any).sort({ createdAt: -1 });
    res.json({ success: true, data: users.map(pub), users: users.map(pub) });
  })
);

// PATCH /api/users/:id/block — admin only, toggle isBlocked
router.patch(
  "/:id/block",
  verifyJWT,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, "User not found");
    const user: any = await User.findById(req.params.id);
    if (!user) throw new HttpError(404, "User not found");
    user.isBlocked = !user.isBlocked;
    await user.save();
    res.json({ success: true, data: pub(user), user: pub(user) });
  })
);

export default router;
