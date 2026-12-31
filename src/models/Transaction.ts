import { Schema, model, type InferSchemaType } from "mongoose";

const transactionSchema = new Schema(
  {
    appointmentId: { type: Schema.Types.ObjectId, ref: "Appointment", required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "usd", lowercase: true },
    stripeSessionId: { type: String, required: true, unique: true },
    status: { type: String, enum: ["paid", "failed"], default: "paid" },
  },
  { timestamps: true }
);

export type ITransaction = InferSchemaType<typeof transactionSchema>;
const Transaction = model<ITransaction>("Transaction", transactionSchema, "transactions");
export default Transaction;
