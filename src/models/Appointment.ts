import { Schema, model, type InferSchemaType } from "mongoose";

const appointmentSchema = new Schema(
  {
    serviceId: { type: Schema.Types.ObjectId, ref: "Service", required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    // Stored as the client-supplied date string (e.g. "2026-08-15" or ISO string)
    // so equality checks in responses match what was booked.
    appointmentDate: { type: String, required: true, index: true },
    timeSlot: { type: String, required: true },
    message: { type: String, default: "" },
    servicePrice: { type: Number, required: true, min: 0 },
    paymentStatus: { type: String, enum: ["unpaid", "paid"], default: "unpaid" },
    status: { type: String, enum: ["pending", "confirmed", "cancelled"], default: "pending", index: true },
  },
  { timestamps: true }
);

appointmentSchema.index({ serviceId: 1, appointmentDate: 1, timeSlot: 1 });

export type IAppointment = InferSchemaType<typeof appointmentSchema>;
const Appointment = model<IAppointment>("Appointment", appointmentSchema, "appointments");
export default Appointment;
