import { Router } from "express";
import { ObjectId } from "mongodb";
import { idFilter, isValidObjectId, usersCollection } from "../config/db";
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

    const users = await usersCollection();
    let user: any = null;
    if (rawId && isValidObjectId(rawId)) user = await users.findOne(idFilter(rawId) as any);
    if (!user && email) user = await users.findOne({ email });
    if (!user && rawId && !email) user = await users.findOne(idFilter(rawId) as any).catch(() => null);

    if (!user) {
      if (email && src.name) {
        const now = new Date();
        const doc: any = {
          _id: new ObjectId(),
          name: src.name,
          email,
          image: src.image || "",
          role: src.role === "admin" ? "admin" : "customer",
          isBlocked: false,
          createdAt: now,
          updatedAt: now,
        };
        if (src.phone) doc.phone = src.phone;
        await users.insertOne(doc);
        user = doc;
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
