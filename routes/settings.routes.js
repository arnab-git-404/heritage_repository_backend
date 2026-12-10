import { Router } from "express";
import * as controller from "../controllers/settings.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { requirePermission } from "../middlewares/rbac.middleware.js";
import { createSmtpTestRateLimit } from "../middlewares/rateLimit.middleware.js";
import { PERMISSIONS } from "../constants/permissions.js";
import { logoUpload } from "../middlewares/upload.middleware.js";

const router = Router();
router.use(requireAuth);
router.get("/", requirePermission(PERMISSIONS.SETTINGS_VIEW), controller.get);
router.patch("/smtp", requirePermission(PERMISSIONS.SETTINGS_MANAGE), controller.updateSmtp);
router.post("/smtp/test", requirePermission(PERMISSIONS.SETTINGS_MANAGE), createSmtpTestRateLimit(), controller.sendTest);
router.put("/logo", requirePermission(PERMISSIONS.SETTINGS_MANAGE), logoUpload.single("logo"), controller.updateLogo);
router.delete("/logo", requirePermission(PERMISSIONS.SETTINGS_MANAGE), controller.deleteLogo);
export default router;
