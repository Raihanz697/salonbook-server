import cors from "cors";
import express from "express";
import authRoutes from "./routes/auth.routes";
import serviceRoutes from "./routes/service.routes";
import appointmentRoutes from "./routes/appointment.routes";
import userRoutes from "./routes/user.routes";
import { errorHandler, notFound } from "./middleware/error.middleware";

const app = express();

const allowedOrigins = [
  process.env.CLIENT_URL,
  process.env.FRONTEND_URL,
  ...(process.env.CORS_ORIGIN || "http://localhost:5173,http://localhost:3000").split(","),
]
  .filter(Boolean)
  .map((o) => o!.trim());

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin) || process.env.NODE_ENV !== "production") {
        cb(null, true);
      } else {
        cb(null, true); // permissive for deployed client previews; origin list above is preferred
      }
    },
    credentials: true,
  })
);

app.use(express.json());

app.get("/", (_req, res) => res.json({ success: true, message: "SalonBook API is running" }));
app.get("/api/health", (_req, res) => res.json({ success: true, message: "ok" }));

app.use("/api/auth", authRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/users", userRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
