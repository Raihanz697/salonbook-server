import mongoose from "mongoose";

export async function connectDB(): Promise<typeof mongoose> {
  const uri =
    process.env.MONGODB_URI || process.env.DATABASE_URL || "mongodb://127.0.0.1:27017/salonbook";
  if (mongoose.connection.readyState === 1) return mongoose;
  await mongoose.connect(uri);
  console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
  return mongoose;
}

export default connectDB;
