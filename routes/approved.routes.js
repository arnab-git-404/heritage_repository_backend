import { Router } from "express";
import { createApprovedController } from "../controllers/approved.controller.js";
import { validateArchiveId } from "../middlewares/validation.middleware.js";

export function createApprovedRouter(dependencies = {}) {
  const router = Router();
  const controller = createApprovedController(dependencies);
  router.get("/", controller.list);
  router.use("/:id", validateArchiveId);
  router.get("/:id", controller.get);
  router.post("/:id/view", controller.record("view"));
  router.post("/:id/download", controller.record("download"));
  return router;
}

export default createApprovedRouter();
