# SalonBook — Salon Appointment Booking Platform (Server)

Express.js + MongoDB (native `mongodb` driver) + TypeScript backend for SalonBook: browse salon
services, book appointments, get them confirmed by an admin, and pay online via
Stripe Checkout (verified through a raw-body webhook).

## Tech Stack

- **Node.js / Express 5** — HTTP API
- **TypeScript** (`npm run typecheck`, `npm run build`)
- **MongoDB native driver (`mongodb`, `MongoClient`/`ObjectId`)** — persistence (strictly 4 collections)
- **JWT** (`jsonwebtoken`) — Bearer-token auth issued after BetterAuth verification
- **Stripe** — Checkout Sessions + signed webhook
- **CORS**, **dotenv**


## Database Collections (4)


| Collection              | Fields                                                                                                                                                                |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`                 | `name`, `email` (unique), `image`, `role: 'customer' \| 'admin'`, `isBlocked: boolean`, `phone?` — managed by BetterAuth on the client, mirrored here                  |
| `services`              | `serviceName`, `category`, `description`, `price`, `duration`, `image`, `status: 'active' \| 'inactive'`, `createdAt`                                                 |
| `appointments`          | `serviceId`, `customerId`, `appointmentDate`, `timeSlot`, `message`, `servicePrice`, `paymentStatus: 'unpaid' \| 'paid'`, `status: 'pending' \| 'confirmed' \| 'cancelled'`, `createdAt` |
| `transactions`          | `appointmentId`, `customerId`, `amount`, `currency`, `stripeSessionId`, `status: 'paid' \| 'failed'`, `createdAt`                                                        |

`servicePrice` is snapshotted from the service at booking time, so later price
changes never alter existing appointments.

## Getting Started

```bash
npm install
cp .env.example .env   # fill in values (see below)
npm run seed           # 1 admin user + 8 active services (idempotent)
npm run dev            # tsx watch src/server.ts  → http://localhost:5000
```

Production: `npm run build && npm start`.
Type-check only: `npm run typecheck`.

### Environment Variables

| Variable                              | Description                                                                 |
| ------------------------------------- | --------------------------------------------------------------------------- |
| `PORT`                                | Server port (default `5000`)                                                |
| `DATABASE_URL`                        | MongoDB connection string for the `salonbook` database                      |
| `JWT_SECRET` / `ACCESS_TOKEN_SECRET`  | JWT signing secret (use a long random value in production)                  |
| `JWT_EXPIRES_IN`                      | Token expiry (default `7d`)                                                 |
| `CLIENT_URL` / `CORS_ORIGIN`          | Allowed frontend origin(s); also used for Stripe success/cancel URLs        |
| `STRIPE_SECRET_KEY`                   | Stripe secret key (`sk_test_…` for testing)                                 |
| `STRIPE_WEBHOOK_SECRET`               | Webhook signing secret (`whsec_…`, from `stripe listen` locally)            |
| `STRIPE_CURRENCY`                     | Currency for checkout (default `usd`)                                       |
| `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_IMAGE` | Seeded admin identity (defaults: Salon Admin / admin@salonbook.com)  |

## Authentication Flow

1. The client signs the user in with **BetterAuth** (users live in `users`,
   managed by BetterAuth).
2. Client calls `POST /api/auth/jwt` with the verified user's `email` and/or
   `id`. The server looks the user up in MongoDB and returns a signed JWT
   (`{ token, accessToken, user }`). A bare email/id with no matching record
   returns `404`; supplying a full verified profile (`name` + `email`) for a
   new user creates the mirrored record.
3. The client sends `Authorization: Bearer <token>` on protected routes.

### Middleware

- **`verifyJWT`** — verifies the Bearer token, loads the user from DB, attaches
  `req.user`, and **rejects blocked users** (`isBlocked: true` → `403`).
- **`verifyAdmin`** — requires `role === 'admin'` (re-read from DB).
- **`verifyCustomer`** — requires `role === 'customer'` and not blocked.

## API Reference

All responses are JSON: `{ success, data, ... }` (errors: `{ success: false, message }`).

### Auth
| Method | Route              | Access | Description                                            |
| ------ | ------------------ | ------ | ------------------------------------------------------ |
| POST   | `/api/auth/jwt`    | public | Body `{ email }` and/or `{ id }` → `{ token, user }`   |

### Services
| GET    | `/api/services`        | public | Active services only. Query: `?search=` (name/category/description), `?category=`, `?sort=asc\|desc` (by price) |
| GET    | `/api/services/all`    | admin  | All services, active & inactive                        |
| GET    | `/api/services/:id`    | public | Single service; invalid/unknown ID → `404`             |
| POST   | `/api/services`        | admin  | Create. Validates `price > 0`, `duration > 0` (`400`)  |
| PATCH  | `/api/services/:id`    | admin  | Update (same validation on supplied fields)            |
| DELETE | `/api/services/:id`    | admin  | Delete service                                         |

### Appointments
| POST  | `/api/appointments`             | customer | Book `{ serviceId, appointmentDate, timeSlot, message? }`. Rejects inactive services (`400`) and duplicate active bookings on same `serviceId + appointmentDate + timeSlot` (`409`). |
| GET   | `/api/appointments/my`          | customer | Own appointments, populated with `service`             |
| GET   | `/api/appointments`             | admin    | All appointments, populated with `customer` & `service` |
| PATCH | `/api/appointments/:id/cancel`  | owner/admin | Customer: own **pending** only. Admin: pending or confirmed |
| PATCH | `/api/appointments/:id/confirm` | admin    | `pending → confirmed` only (`400` otherwise)           |

### Users
| GET   | `/api/users`            | admin | List customers (`?role=` optional)                     |
| PATCH | `/api/users/:id/block`  | admin | Toggle `isBlocked`                                     |
| PATCH | `/api/users/profile`    | any authenticated | Update own `name`, `image`, `phone` **only** — `role`/`isBlocked`/`email` are never updatable here |

### Payments (Stripe)
| POST | `/api/payments/create-checkout-session` | customer | Body `{ appointmentId }`; only for **confirmed & unpaid** appointments owned by the customer. Returns `{ url, sessionId }`. |
| POST | `/api/payments/webhook` | Stripe | Mounted with `express.raw()` **before** `express.json()`; verifies the Stripe signature, sets `paymentStatus: 'paid'` and upserts a `transactions` record (idempotent on retries). |
| GET  | `/api/transactions` | admin | All transactions, populated with customer & appointment |

Local webhook testing:

```bash
stripe listen --forward-to localhost:5000/api/payments/webhook
```

### Dashboard Stats
| GET | `/api/stats/customer` | customer | Own totals: appointments by status/payment, `totalSpent` |
| GET | `/api/stats/admin`    | admin    | Totals: users/customers, services (active/inactive), appointments, `totalRevenue`, transactions |

### Misc
- `GET /` and `GET /api/health` — health checks.
- Status codes: `400` validation/state, `401` unauthenticated, `403` forbidden/blocked, `404` not found (incl. invalid ObjectIds), `409` duplicate slot.

## Seed Data

`npm run seed` (`src/seed.ts`, idempotent upserts):

- **1 admin**: `admin@salonbook.com` (role `admin`, override via `ADMIN_*` env vars)
- **8 active services** across Haircut & Styling, Hair Coloring, Hair Treatment,
  Facial & Skincare, Makeup, Manicure & Pedicure, and Spa & Massage.

## Deployment (Vercel)

`vercel.json` rewrites all traffic to the serverless entrypoint `api/index.ts`,
which connects to MongoDB and hands off to the Express app. Set the environment
variables above in the Vercel project settings. For webhooks, point a Stripe
webhook endpoint at `https://<your-deployment>/api/payments/webhook` for the
`checkout.session.completed` event and store its `whsec_…` secret.

## Project Structure

```
api/index.ts               Vercel serverless entrypoint
src/
  app.ts                   Express app (webhook raw-body registered before express.json())
  server.ts                Local entrypoint (listen)
  seed.ts                  Seed script (admin + 8 services)
  config/db.ts             MongoClient singleton: getDb(), collection accessors, ObjectId helpers
  config/stripe.ts         Stripe client factory
  middleware/auth.middleware.ts    verifyJWT / verifyAdmin / verifyCustomer
  middleware/error.middleware.ts   404 + central error handler
  types/documents.ts       User/Service/Appointment/Transaction document types
  routes/                  auth, services, appointments, users, payments, transactions, stats
  utils/httpError.ts       HttpError + asyncHandler
```
