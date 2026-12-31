import { Router } from "express";
import { ObjectId } from "mongodb";
import { idFilter, isValidObjectId, servicesCollection } from "../config/db";
import { verifyAdmin, verifyJWT } from "../middleware/auth.middleware";
import { HttpError, asyncHandler } from "../utils/httpError";

const router = Router();

function validatePositive(body: any, partial = false) {
  if (!partial || body.price !== undefined) {
    if (body.price === undefined || body.price === null || Number(body.price) <= 0 || Number.isNaN(Number(body.price)))
      throw new HttpError(400, "price must be greater than 0");
  }
  if (!partial || body.duration !== undefined) {
    if (body.duration === undefined || body.duration === null || Number(body.duration) <= 0 || Number.isNaN(Number(body.duration)))
      throw new HttpError(400, "duration must be greater than 0");
  }
}

const pickService = (b: any) => ({
  ...(b.serviceName !== undefined ? { serviceName: b.serviceName } : {}),
  ...(b.category !== undefined ? { category: b.category } : {}),
  ...(b.description !== undefined ? { description: b.description } : {}),
  ...(b.price !== undefined ? { price: Number(b.price) } : {}),
  ...(b.duration !== undefined ? { duration: Number(b.duration) } : {}),
  ...(b.image !== undefined ? { image: b.image } : {}),
  ...(b.status !== undefined ? { status: b.status } : {}),
});

// GET /api/services — public, active only, ?search= ?category= ?sort=asc|desc
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const filter: any = { status: "active" };
    if (req.query.category) filter.category = { $regex: String(req.query.category), $options: "i" };
    if (req.query.search) {
      const rx = { $regex: String(req.query.search), $options: "i" };
      filter.$or = [{ serviceName: rx }, { category: rx }, { description: rx }];
    }
    const sort = String(req.query.sort || "").toLowerCase();
    const sortObj: any = sort === "asc" ? { price: 1 } : sort === "desc" ? { price: -1 } : { createdAt: -1 };
    const services = await (await servicesCollection()).find(filter).sort(sortObj).toArray();
    res.json({ success: true, data: services, services });
  })
);

// GET /api/services/all — admin only (must be before /:id)
router.get(
  "/all",
  verifyJWT,
  verifyAdmin,
  asyncHandler(async (_req, res) => {
    const services = await (await servicesCollection()).find().sort({ createdAt: -1 }).toArray();
    res.json({ success: true, data: services, services });
  })
);

// GET /api/services/:id
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    if (!isValidObjectId(req.params.id)) throw new HttpError(404, "Service not found");
    const service = await (await servicesCollection()).findOne(idFilter(req.params.id) as any);
    if (!service) throw new HttpError(404, "Service not found");
    res.json({ success: true, data: service, service });
  })
);

// POST /api/services — admin
router.post(
  "/",
  verifyJWT,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const b = req.body || {};
    if (!b.serviceName) throw new HttpError(400, "serviceName is required");
    if (!b.category) throw new HttpError(400, "category is required");
    validatePositive(b);
    if (b.status && !["active", "inactive"].includes(b.status)) throw new HttpError(400, "status must be active or inactive");
    const now = new Date();
    const doc: any = {
      _id: new ObjectId(),
      description: "",
      image: "",
      status: "active",
      ...pickService(b),
      createdAt: now,
      updatedAt: now,
    };
    await (await servicesCollection()).insertOne(doc);
    res.status(201).json({ success: true, data: doc, service: doc });
  })
);

// PATCH /api/services/:id — admin
router.patch(
  "/:id",
  verifyJWT,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    if (!isValidObjectId(req.params.id)) throw new HttpError(404, "Service not found");
    const b = req.body || {};
    validatePositive(b, true);
    if (b.status !== undefined && !["active", "inactive"].includes(b.status))
      throw new HttpError(400, "status must be active or inactive");
    const service = await (await servicesCollection()).findOneAndUpdate(
      idFilter(req.params.id) as any,
      { $set: { ...pickService(b), updatedAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!service) throw new HttpError(404, "Service not found");
    res.json({ success: true, data: service, service });
  })
);

// DELETE /api/services/:id — admin
router.delete(
  "/:id",
  verifyJWT,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    if (!isValidObjectId(req.params.id)) throw new HttpError(404, "Service not found");
    const service = await (await servicesCollection()).findOneAndDelete(idFilter(req.params.id) as any);
    if (!service) throw new HttpError(404, "Service not found");
    res.json({ success: true, message: "Service deleted", data: service });
  })
);

export default router;
