import dotenv from "dotenv";
dotenv.config();
import mongoose from "mongoose";
import { connectDB } from "./config/db";
import User from "./models/User";
import Service from "./models/Service";

const services = [
  {
    serviceName: "Classic Haircut & Styling",
    category: "Haircut & Styling",
    description: "Wash, precision cut and blow-dry styling tailored to your face shape and hair type.",
    price: 35,
    duration: 45,
    image: "https://images.unsplash.com/photo-1560066984-138dadb4c035?q=80&w=800&auto=format&fit=crop",
    status: "active" as const,
  },
  {
    serviceName: "Balayage Hair Coloring",
    category: "Hair Coloring",
    description: "Sun-kissed balayage highlighting with toner, gloss and a conditioning treatment.",
    price: 120,
    duration: 150,
    image: "https://images.unsplash.com/photo-1522337660859-02fbefca4702?q=80&w=800&auto=format&fit=crop",
    status: "active" as const,
  },
  {
    serviceName: "Keratin Hair Treatment",
    category: "Hair Treatment",
    description: "Smoothing keratin treatment that tames frizz and restores shine for months.",
    price: 150,
    duration: 180,
    image: "https://images.unsplash.com/photo-1600948836101-f9ffda59d250?q=80&w=800&auto=format&fit=crop",
    status: "active" as const,
  },
  {
    serviceName: "Signature Glow Facial",
    category: "Facial & Skincare",
    description: "Deep-cleansing facial with exfoliation, massage, mask and moisturiser for radiant skin.",
    price: 65,
    duration: 60,
    image: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?q=80&w=800&auto=format&fit=crop",
    status: "active" as const,
  },
  {
    serviceName: "Glamour Party Makeup",
    category: "Makeup",
    description: "Full-face party makeup with lashes, contouring and long-wear setting finish.",
    price: 80,
    duration: 75,
    image: "https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?q=80&w=800&auto=format&fit=crop",
    status: "active" as const,
  },
  {
    serviceName: "Luxury Manicure & Pedicure",
    category: "Manicure & Pedicure",
    description: "Soak, exfoliation, nail shaping, cuticle care, massage and polish of your choice.",
    price: 55,
    duration: 90,
    image: "https://images.unsplash.com/photo-1604654894610-df63bc536371?q=80&w=800&auto=format&fit=crop",
    status: "active" as const,
  },
  {
    serviceName: "Relaxing Spa Massage",
    category: "Spa & Massage",
    description: "Full-body relaxation massage with aromatherapy oils to melt away stress.",
    price: 70,
    duration: 60,
    image: "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?q=80&w=800&auto=format&fit=crop",
    status: "active" as const,
  },
  {
    serviceName: "Bridal Signature Styling",
    category: "Haircut & Styling",
    description: "Elegant bridal hairstyling with trial session, setting spray and touch-up kit.",
    price: 95,
    duration: 90,
    image: "https://images.unsplash.com/photo-1519699047748-de8e457a634e?q=80&w=800&auto=format&fit=crop",
    status: "active" as const,
  },
];

async function seed() {
  await connectDB();
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@salonbook.com").toLowerCase();
  const admin = await User.findOneAndUpdate(
    { email: adminEmail },
    {
      $set: {
        name: process.env.ADMIN_NAME || "Salon Admin",
        email: adminEmail,
        image: process.env.ADMIN_IMAGE || "https://i.pravatar.cc/150?img=12",
        role: "admin",
        isBlocked: false,
      },
    },
    { upsert: true, returnDocument: 'after' }
  );
  console.log(`Admin seeded: ${admin.email} (${admin._id})`);

  let count = 0;
  for (const s of services) {
    await Service.findOneAndUpdate({ serviceName: s.serviceName }, { $set: s }, { upsert: true, returnDocument: 'after' });
    count++;
  }
  console.log(`Seeded ${count} active services`);
  await mongoose.disconnect();
}

seed().catch(async (err) => {
  console.error("Seed failed:", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
