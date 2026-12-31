import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { idFilter, usersCollection } from "../config/db";
import { HttpError, asyncHandler } from "../utils/httpError";

export interface JwtPayloadUser {
  id: string;
  _id: string;
  userId: string;
  email: string;
  role: string;
  name?: string;
  image?: string;
  isBlocked?: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayloadUser;
    }
  }
}

export function getJwtSecret(): string {
  return (
    process.env.JWT_SECRET ||
    process.env.ACCESS_TOKEN_SECRET ||
    process.env.JWT_ACCESS_SECRET ||
    "salonbook-dev-secret-change-in-production"
  );
}

export function signToken(user: { _id: any; email: string; role: string; name?: string }): string {
  const id = String(user._id);
  const payload = { id, _id: id, userId: id, sub: id, email: user.email, role: user.role, name: user.name };
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: (process.env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"]) || "7d",
  });
}

async function findUserById(id: string) {
  const users = await usersCollection();
  return users.findOne(idFilter(id) as any);
}

async function loadUserFromDb(idOrEmail?: string | null, email?: string | null) {
  const users = await usersCollection();
  if (idOrEmail && /^[a-f\d]{24}$/i.test(idOrEmail)) {
    const byId = await users.findOne(idFilter(idOrEmail) as any);
    if (byId) return byId;
  }
  const key = email || idOrEmail;
  if (key) return users.findOne({ email: String(key).toLowerCase() });
  return null;
}

/** Verifies Bearer JWT, attaches DB user info, rejects blocked users. */
export const verifyJWT = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : header.trim();
  if (!token) throw new HttpError(401, "Unauthorized: no token provided");
  let payload: any;
  try {
    payload = jwt.verify(token, getJwtSecret());
  } catch {
    throw new HttpError(401, "Unauthorized: invalid or expired token");
  }
  const candidateId = payload.id || payload._id || payload.userId || payload.sub;
  const dbUser: any = await loadUserFromDb(candidateId, payload.email);
  if (!dbUser) throw new HttpError(401, "Unauthorized: user not found");
  if (dbUser.isBlocked) throw new HttpError(403, "Forbidden: user is blocked");
  const id = String(dbUser._id);
  req.user = {
    id,
    _id: id,
    userId: id,
    email: dbUser.email,
    role: dbUser.role,
    name: dbUser.name,
    image: dbUser.image,
    isBlocked: dbUser.isBlocked,
  };
  next();
});

/** Admin check — role re-read from DB (falls back to req.user loaded by verifyJWT). */
export const verifyAdmin = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) throw new HttpError(401, "Unauthorized: no authenticated user");
  const dbUser: any = await findUserById(req.user.id);
  const role = dbUser?.role || req.user.role;
  if (dbUser?.isBlocked) throw new HttpError(403, "Forbidden: user is blocked");
  if (role !== "admin") throw new HttpError(403, "Forbidden: admin access required");
  if (dbUser) req.user.role = dbUser.role;
  next();
});

/** Customer check — role must be 'customer' and not blocked. */
export const verifyCustomer = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) throw new HttpError(401, "Unauthorized: no authenticated user");
  const dbUser: any = await findUserById(req.user.id);
  const role = dbUser?.role || req.user.role;
  if (dbUser?.isBlocked || req.user.isBlocked) throw new HttpError(403, "Forbidden: user is blocked");
  if (role !== "customer") throw new HttpError(403, "Forbidden: customer access required");
  if (dbUser) req.user.role = dbUser.role;
  next();
});

export default verifyJWT;