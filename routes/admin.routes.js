import { Router } from "express";
import * as controller from "../controllers/admin.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { requirePermission } from "../middlewares/rbac.middleware.js";
import { PERMISSIONS } from "../constants/permissions.js";
import { body } from "express-validator";
import { validateRequest } from "../middlewares/validation.middleware.js";
import { passwordRule } from "./auth.routes.js";
import { ASSIGNABLE_ROLES } from "../services/admin.service.js";

const router = Router();

router.get("/stats", requireAuth, requirePermission(PERMISSIONS.DASHBOARD_VIEW), controller.getStats);
router.get("/dashboard", requireAuth, requirePermission(PERMISSIONS.DASHBOARD_VIEW), controller.getDashboard);

router.get("/submissions", requireAuth, requirePermission(PERMISSIONS.SUBMISSION_VIEW_ANY), controller.listSubmissions);

router.get("/submissions/:id", requireAuth, requirePermission(PERMISSIONS.SUBMISSION_VIEW_ANY), controller.getSubmission);

router.patch("/submissions/:id/status", requireAuth, requirePermission(PERMISSIONS.SUBMISSION_APPROVE), controller.reviewSubmissionStatus);

router.delete("/submissions/:id", requireAuth, requirePermission(PERMISSIONS.SUBMISSION_DELETE_ANY), controller.deleteSubmission);

router.get("/users", requireAuth, requirePermission(PERMISSIONS.USER_VIEW_ANY), controller.listUsers);

router.get("/users/:id", requireAuth, requirePermission(PERMISSIONS.USER_VIEW_ANY), controller.getUser);

router.post("/users", requireAuth, requirePermission(PERMISSIONS.USER_CREATE), [
  body("name").isString().trim().notEmpty().withMessage("Name is required").isLength({ max: 100 }),
  body("email").isEmail().withMessage("Please include a valid email"),
  passwordRule,
  body("role").optional().isIn(ASSIGNABLE_ROLES).withMessage("Choose a valid role"),
], validateRequest, controller.createUser);

router.patch("/users/:id", requireAuth, requirePermission(PERMISSIONS.USER_UPDATE_ANY), [
  body("name").optional().trim().notEmpty().withMessage("Name cannot be empty").isLength({ max: 100 }),
  body("bio").optional().trim().isLength({ max: 2000 }).withMessage("Bio cannot be more than 2000 characters"),
  body(["countryId", "stateRegionId", "tribeId", "villageId"])
    .optional({ values: "null" })
    .custom((value) => value === "" || /^[a-f\d]{24}$/i.test(value))
    .withMessage("Choose a location from the list"),
], validateRequest, controller.updateUser);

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
