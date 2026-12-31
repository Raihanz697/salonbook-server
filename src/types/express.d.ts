import type { JwtPayloadUser } from "../middleware/auth.middleware";

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayloadUser;
    }
  }
}

export {};
