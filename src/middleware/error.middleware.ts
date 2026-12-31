import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../utils/httpError";

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ success: false, message: "Route not found" });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  let status = err instanceof HttpError ? err.statusCode : err.statusCode || 500;
  let message = err.message || "Internal server error";

  if (err?.name === "ValidationError") {
    status = 400;
    message = Object.values(err.errors || {})
      .map((e: any) => e.message)
      .join(", ") || message;
  }
  if (err?.name === "CastError") {
    status = 404;
    message = `Invalid ${err.path}: ${err.value}`;
  }
  if (err?.code === 11000) {
    status = 409;
    message = "Duplicate value for unique field";
  }
  if (process.env.NODE_ENV === "production" && status === 500) {
    message = "Internal server error";
  }
  res.status(status).json({ success: false, message });
}
