import { Router } from "express";
import mongoose from "mongoose";
import User from "../models/User";
import { signToken } from "../middleware/auth.middleware";
import { HttpError, asyncHandler } from "../utils/httpError";

const router = Router();

/**
 * POST /api/auth/jwt
 * Called by the client after BetterAuth has verified the user.
 * Accepts { email } and/or { id | userId | _id } (also nested under `user`),
 * looks the user up in DB and returns a signed JWT.
 * If a full verified profile (name + email) is supplied for a user that does
 * not exist yet, the user is created (BetterAuth-managed sync) — a bare
 * email/id with no matching record returns 404.
 */
router.post(
  "/jwt",
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const src = body.user && typeof body.user === "object" ? { ...body, ...body.user } : body;
    const email = String(src.email || "").toLowerCase().trim();
    const rawId = src.id || src.userId || src._id || src.sub;
    if (!email && !rawId) throw new HttpError(400, "email or id is required");

    let user: any = null;
    if (rawId && mongoose.isValidObjectId(rawId)) user = await User.findById(rawId);
    if (!user && email) user = await User.findOne({ email });
    if (!user && rawId && !email) user = await User.findOne({ _id: rawId }).catch(() => null);

    if (!user) {
      if (email && src.name) {
        user = await User.create({
          name: src.name,
          email,
          image: src.image || "",
          phone: src.phone,
          role: src.role === "admin" ? "admin" : "customer",
          isBlocked: false,
        });
      } else {
        throw new HttpError(404, "User not found");
      }
    }

    const token = signToken(user);
    res.json({
      success: true,
      token,
      accessToken: token,
      user: {
        _id: user._id,
        id: String(user._id),
        name: user.name,
        email: user.email,
        image: user.image,
        role: user.role,
        isBlocked: user.isBlocked,
        phone: user.phone,
      },
    });
  })
);

export default router;
