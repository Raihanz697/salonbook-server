import dotenv from "dotenv";
dotenv.config();
import app from "./app";
import { connectDB } from "./config/db";

const PORT = Number(process.env.PORT) || 5000;

async function main() {
  await connectDB();
  app.listen(PORT, () => console.log(`SalonBook server listening on port ${PORT}`));
}
main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
