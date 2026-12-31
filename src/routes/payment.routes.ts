import { Router, type Request, type Response } from "express";
import { ObjectId } from "mongodb";
import {
  appointmentsCollection,
  idFilter,
  idVariants,
  isValidObjectId,
  servicesCollection,
  transactionsCollection,
} from "../config/db";
import { verifyCustomer, verifyJWT } from "../middleware/auth.middleware";
import { getStripe } from "../config/stripe";
import { HttpError, asyncHandler } from "../utils/httpError";

const router = Router();

function clientUrl() {
  return (process.env.CLIENT_URL || process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/$/, "");
}

// POST /api/payments/create-checkout-session — customer, confirmed & unpaid only
router.post(
  "/create-checkout-session",
  verifyJWT,
  verifyCustomer,
  asyncHandler(async (req, res) => {
    const b = req.body || {};
    const appointmentId = b.appointmentId || b.id || b.appointment;
    if (!appointmentId) throw new HttpError(400, "appointmentId is required");
    if (!isValidObjectId(appointmentId)) throw new HttpError(404, "Appointment not found");

    const appointment: any = await (await appointmentsCollection()).findOne(idFilter(appointmentId) as any);
    if (!appointment) throw new HttpError(404, "Appointment not found");
    if (String(appointment.customerId) !== req.user!.id) throw new HttpError(403, "Forbidden: appointment does not belong to you");
    if (appointment.status !== "confirmed") throw new HttpError(400, "Only confirmed appointments can be paid");
    if (appointment.paymentStatus !== "unpaid") throw new HttpError(400, "Appointment is already paid");

    const stripe = getStripe();
    if (!stripe) throw new HttpError(500, "Stripe is not configured (STRIPE_SECRET_KEY missing)");

    const amount = Number(appointment.servicePrice);
    if (!amount || amount <= 0) throw new HttpError(400, "Invalid appointment price");
    const service: any = await (await servicesCollection()).findOne({
      _id: { $in: idVariants(appointment.serviceId) },
    } as any);
    const serviceName = service?.serviceName || "Salon Service";

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: (process.env.STRIPE_CURRENCY || "usd").toLowerCase(),
            unit_amount: Math.round(amount * 100),
            product_data: { name: serviceName },
          },
        },
      ],
      success_url: `${clientUrl()}/payment-success?appointmentId=${appointment._id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${clientUrl()}/payment-cancel?appointmentId=${appointment._id}`,
      metadata: { appointmentId: String(appointment._id), customerId: String(appointment.customerId) },
      client_reference_id: String(appointment._id),
    });

    res.json({ success: true, url: session.url, sessionId: session.id, id: session.id });
  })
);

/** Stripe webhook handler — must be mounted with express.raw() body parsing. */
export async function webhookHandler(req: Request, res: Response) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) {
    return res.status(500).json({ success: false, message: "Stripe webhook is not configured" });
  }
  const sig = req.headers["stripe-signature"] as string | undefined;
  if (!sig) return res.status(400).json({ success: false, message: "Missing stripe-signature header" });

  let event: any;
  try {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
    event = stripe.webhooks.constructEvent(rawBody, sig, secret);
  } catch (err: any) {
    return res.status(400).json({ success: false, message: `Webhook signature verification failed: ${err.message}` });
  }

  try {
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object;
      const appointmentId = session.metadata?.appointmentId || session.client_reference_id;
      if (appointmentId && isValidObjectId(appointmentId)) {
        const appointments = await appointmentsCollection();
        const appointment: any = await appointments.findOne(idFilter(appointmentId) as any);
        if (appointment) {
          await appointments.updateOne(
            { _id: appointment._id },
            { $set: { paymentStatus: "paid", updatedAt: new Date() } }
          );
          const amount = session.amount_total ? session.amount_total / 100 : appointment.servicePrice;
          const now = new Date();
          await (await transactionsCollection()).updateOne(
            { stripeSessionId: session.id },
            {
              $set: {
                appointmentId: appointment._id,
                customerId: appointment.customerId,
                amount,
                currency: session.currency || process.env.STRIPE_CURRENCY || "usd",
                stripeSessionId: session.id,
                status: "paid",
                updatedAt: now,
              },
              $setOnInsert: { _id: new ObjectId(), createdAt: now },
            },
            { upsert: true }
          );
        }
      }
    } else if (event.type === "checkout.session.async_payment_failed") {
      const session = event.data.object;
      const appointmentId = session.metadata?.appointmentId || session.client_reference_id;
      if (appointmentId && isValidObjectId(appointmentId)) {
        const appointment: any = await (await appointmentsCollection()).findOne(idFilter(appointmentId) as any);
        if (appointment) {
          const now = new Date();
          await (await transactionsCollection()).updateOne(
            { stripeSessionId: session.id },
            {
              $set: {
                appointmentId: appointment._id,
                customerId: appointment.customerId,
                amount: session.amount_total ? session.amount_total / 100 : appointment.servicePrice,
                currency: session.currency || "usd",
                stripeSessionId: session.id,
                status: "failed",
                updatedAt: now,
              },
              $setOnInsert: { _id: new ObjectId(), createdAt: now },
            },
            { upsert: true }
          );
        }
      }
    }
  } catch (err) {
    console.error("Webhook handling error:", err);
    return res.status(500).json({ success: false, message: "Webhook processing failed" });
  }
  res.json({ received: true });
}

export default router;
