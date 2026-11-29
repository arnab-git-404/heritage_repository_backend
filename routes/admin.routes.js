import { Router } from "express";
import * as controller from "../controllers/admin.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { requirePermission } from "../middlewares/rbac.middleware.js";
import { PERMISSIONS } from "../constants/permissions.js";

const router = Router();

router.get("/stats", requireAuth, requirePermission(PERMISSIONS.DASHBOARD_VIEW), controller.getStats);

router.get("/submissions", requireAuth, requirePermission(PERMISSIONS.SUBMISSION_VIEW_ANY), controller.listSubmissions);

router.get("/submissions/:id", requireAuth, requirePermission(PERMISSIONS.SUBMISSION_VIEW_ANY), controller.getSubmission);

router.patch("/submissions/:id/status", requireAuth, requirePermission(PERMISSIONS.SUBMISSION_APPROVE), controller.reviewSubmissionStatus);

router.delete("/submissions/:id", requireAuth, requirePermission(PERMISSIONS.SUBMISSION_DELETE_ANY), controller.deleteSubmission);

router.get("/users", requireAuth, requirePermission(PERMISSIONS.USER_VIEW_ANY), controller.listUsers);

router.get("/users/:id", requireAuth, requirePermission(PERMISSIONS.USER_VIEW_ANY), controller.getUser);

router.patch("/users/:id/role", requireAuth, requirePermission(PERMISSIONS.USER_UPDATE_ROLE), controller.updateUserRole);

router.delete("/users/:id", requireAuth, requirePermission(PERMISSIONS.USER_DELETE_ANY), controller.deleteUser);

router.get("/permissions", requireAuth, requirePermission(PERMISSIONS.ROLE_MANAGE), controller.listPermissions);

router.get("/roles", requireAuth, requirePermission(PERMISSIONS.ROLE_MANAGE), controller.listRoles);

router.post("/roles", requireAuth, requirePermission(PERMISSIONS.ROLE_MANAGE), controller.createRole);

router.patch("/roles/:id/permissions", requireAuth, requirePermission(PERMISSIONS.ROLE_MANAGE), controller.updateRolePermissions);

router.delete("/roles/:id", requireAuth, requirePermission(PERMISSIONS.ROLE_MANAGE), controller.deleteRole);

router.get("/amendments", requireAuth, requirePermission(PERMISSIONS.AMENDMENT_VIEW_ANY), controller.listAmendments);

router.get("/amendments/:id", requireAuth, requirePermission(PERMISSIONS.AMENDMENT_VIEW_ANY), controller.getAmendment);

router.patch("/amendments/:id/review", requireAuth, requirePermission(PERMISSIONS.AMENDMENT_REVIEW), controller.reviewAmendmentStatus);

export default router;
