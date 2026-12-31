import { MongoClient, ObjectId, type Db } from "mongodb";
import type { AppointmentDoc, ServiceDoc, TransactionDoc, UserDoc } from "../types/documents";

const DATABASE_NAME = "salonbook";

let client: MongoClient | null = null;
let connectPromise: Promise<{ client: MongoClient; db: Db }> | null = null;

/**
 * Resolve the database name: honour the db name embedded in DATABASE_URL
 * (in production that is "salonbook"); fall back to "salonbook" when the
 * connection string carries no db name.
 */
function resolveDbName(uri: string): string {
  try {
    const pathname = new URL(uri).pathname.replace(/^\//, "");
    return pathname || DATABASE_NAME;
  } catch {
    return DATABASE_NAME;
  }
}

async function ensureIndexes(db: Db) {
  // Best-effort: never fail startup if e.g. legacy duplicates block a unique index.
  try {
    await Promise.all([
      db.collection("users").createIndex({ email: 1 }, { unique: true }),
      db.collection("services").createIndex({ category: 1 }),
      db.collection("services").createIndex({ status: 1 }),
      db.collection("appointments").createIndex({ serviceId: 1, appointmentDate: 1, timeSlot: 1 }),
      db.collection("appointments").createIndex({ customerId: 1 }),
      db.collection("appointments").createIndex({ status: 1 }),
      db.collection("transactions").createIndex({ stripeSessionId: 1 }, { unique: true }),
      db.collection("transactions").createIndex({ appointmentId: 1 }),
      db.collection("transactions").createIndex({ customerId: 1 }),
    ]);
  } catch (err) {
    console.warn("Index creation skipped:", (err as Error).message);
  }
}

/** Lazily connects a singleton MongoClient (cached for serverless reuse) and returns the db handle. */
export async function connectDB(): Promise<Db> {
  const { db } = await connectClient();
  return db;
}

async function connectClient(): Promise<{ client: MongoClient; db: Db }> {
  if (client && connectPromise) return connectPromise;
  const uri = process.env.DATABASE_URL || "mongodb://127.0.0.1:27017/salonbook";
  client = new MongoClient(uri);
  connectPromise = (async () => {
    await client!.connect();
    const db = client!.db(resolveDbName(uri));
    await ensureIndexes(db);
    console.log(`MongoDB connected: ${db.databaseName}`);
    return { client: client!, db };
  })();
  try {
    return await connectPromise;
  } catch (err) {
    // Allow retry on next call instead of caching a rejected promise.
    client = null;
    connectPromise = null;
    throw err;
  }
}

export async function getDb(): Promise<Db> {
  return connectDB();
}

export async function closeDB(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
    connectPromise = null;
  }
}

// --- Collections (strictly: users, services, appointments, transactions) ---

export async function usersCollection() {
  const db = await getDb();
  return db.collection<UserDoc>("users");
}

export async function servicesCollection() {
  const db = await getDb();
  return db.collection<ServiceDoc>("services");
}

export async function appointmentsCollection() {
  const db = await getDb();
  return db.collection<AppointmentDoc>("appointments");
}

export async function transactionsCollection() {
  const db = await getDb();
  return db.collection<TransactionDoc>("transactions");
}

// --- ObjectId helpers ---

/** True when the value is a valid 24-hex ObjectId string (or an ObjectId). */
export function isValidObjectId(value: unknown): boolean {
  return ObjectId.isValid(value as any) && String(value).length === 24;
}

export function toObjectId(value: unknown): ObjectId {
  return new ObjectId(String(value));
}

/**
 * Stored `_id`/reference values may be ObjectIds or plain strings
 * (e.g. BetterAuth ids). Match both.
 */
export function idVariants(value: unknown): any[] {
  if (value instanceof ObjectId) return [value, value.toHexString()];
  const s = String(value);
  return isValidObjectId(s) ? [new ObjectId(s), s] : [s];
}

/** Filter matching a document by _id regardless of ObjectId/string storage. */
export function idFilter(value: unknown): { _id: { $in: any[] } } {
  return { _id: { $in: idVariants(value) } };
}

/** Filter matching a reference field (customerId, serviceId, …) in either storage form. */
export function refFilter(field: string, value: unknown): Record<string, { $in: any[] }> {
  return { [field]: { $in: idVariants(value) } };
}

export function now() {
  return new Date();
}

export default connectDB;
