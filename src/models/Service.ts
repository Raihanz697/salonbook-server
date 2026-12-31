import { Schema, model, type InferSchemaType } from "mongoose";

const serviceSchema = new Schema(
  {
    serviceName: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, index: true },
    description: { type: String, default: "" },
    price: { type: Number, required: true, min: [0.01, "price must be greater than 0"] },
    duration: { type: Number, required: true, min: [1, "duration must be greater than 0"] },
    image: { type: String, default: "" },
    status: { type: String, enum: ["active", "inactive"], default: "active", index: true },
  },
  { timestamps: true }
);

export type IService = InferSchemaType<typeof serviceSchema>;
const Service = model<IService>("Service", serviceSchema, "services");
export default Service;
