import { Router } from "express";
import { get, list } from "../controllers/activityLog.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { requirePermission } from "../middlewares/rbac.middleware.js";
import { PERMISSIONS } from "../constants/permissions.js";

const router = Router();
router.use(requireAuth, requirePermission(PERMISSIONS.ACTIVITY_LOG_VIEW));
router.get("/", list);
router.get("/:id", get);
export default router;
