import type { ObjectId } from "mongodb";

export interface UserDoc {
  _id: ObjectId;
  name: string;
  email: string;
  image: string;
  role: "customer" | "admin";
  isBlocked: boolean;
  phone?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ServiceDoc {
  _id: ObjectId;
  serviceName: string;
  category: string;
  description: string;
  price: number;
  duration: number;
  image: string;
  status: "active" | "inactive";
  createdAt: Date;
  updatedAt: Date;
}

export interface AppointmentDoc {
  _id: ObjectId;
  serviceId: ObjectId;
  customerId: ObjectId;
  // Stored as the client-supplied date string (e.g. "2026-08-15" or ISO string)
  // so equality checks in responses match what was booked.
  appointmentDate: string;
  timeSlot: string;
  message: string;
  servicePrice: number;
  paymentStatus: "unpaid" | "paid";
  status: "pending" | "confirmed" | "cancelled";
  createdAt: Date;
  updatedAt: Date;
}

export interface TransactionDoc {
  _id: ObjectId;
  appointmentId: ObjectId;
  customerId: ObjectId;
  amount: number;
  currency: string;
  stripeSessionId: string;
  status: "paid" | "failed";
  createdAt: Date;
  updatedAt: Date;
}
