import dotenv from "dotenv";
dotenv.config();
import type { NextFunction, Request, Response } from "express";
import app from "../src/app";
import { connectDB } from "../src/config/db";

// Vercel serverless entrypoint: ensure DB is connected, then hand off to Express.
export default async function handler(req: Request, res: Response, next?: NextFunction) {
  try {
    await connectDB();
  } catch (e) {
    return next ? next(e) : res.status(500).json({ success: false, message: "Database connection failed" });
  }
  return next ? app(req, res, next) : (app as any)(req, res);
}
