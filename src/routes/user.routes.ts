import { Router } from "express";
import { idFilter, isValidObjectId, usersCollection } from "../config/db";
import { verifyAdmin, verifyJWT } from "../middleware/auth.middleware";
import { HttpError, asyncHandler } from "../utils/httpError";

const router = Router();
const pub = (u: any) => ({ ...u });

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
    const users = await usersCollection();
    const user = await users.findOneAndUpdate(
      idFilter(req.user!.id) as any,
      { $set: { ...update, updatedAt: new Date() } },
      { returnDocument: "after" }
    );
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
    const users = await (await usersCollection()).find({ role } as any).sort({ createdAt: -1 }).toArray();
    res.json({ success: true, data: users.map(pub), users: users.map(pub) });
  })
);

// PATCH /api/users/:id/block — admin only, toggle isBlocked
router.patch(
  "/:id/block",
  verifyJWT,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    if (!isValidObjectId(req.params.id)) throw new HttpError(404, "User not found");
    const users = await usersCollection();
    const user: any = await users.findOne(idFilter(req.params.id) as any);
    if (!user) throw new HttpError(404, "User not found");
    const updated = await users.findOneAndUpdate(
      { _id: user._id },
      { $set: { isBlocked: !user.isBlocked, updatedAt: new Date() } },
      { returnDocument: "after" }
    );
    res.json({ success: true, data: pub(updated), user: pub(updated) });
  })
);

export default router;
