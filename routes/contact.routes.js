import { Router } from "express";
import { createContactController } from "../controllers/contact.controller.js";
import { createContactRateLimit } from "../middlewares/rateLimit.middleware.js";

export function createContactRouter(dependencies = {}) {
  const router = Router();
  router.post("/", createContactRateLimit(), createContactController(dependencies));
  return router;
}

export default createContactRouter();
