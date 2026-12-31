import { Schema, model, type InferSchemaType } from "mongoose";

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    image: { type: String, default: "" },
    role: { type: String, enum: ["customer", "admin"], default: "customer", required: true },
    isBlocked: { type: Boolean, default: false },
    phone: { type: String, trim: true },
  },
  { timestamps: true }
);

export type IUser = InferSchemaType<typeof userSchema>;
const User = model<IUser>("User", userSchema, "users");
export default User;
