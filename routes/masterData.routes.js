import { Router } from "express";
import { body, param, query } from "express-validator";
import * as controller from "../controllers/masterData.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { requirePermission } from "../middlewares/rbac.middleware.js";
import { validateRequest } from "../middlewares/validation.middleware.js";
import { PERMISSIONS } from "../constants/permissions.js";
import { MASTER_TYPES } from "../models/MasterData.js";

const types = Object.keys(MASTER_TYPES);
// A factory: validator chains are mutable, so routes must not share one.
const name = () => body("name").isString().trim().isLength({ min: 1, max: 120 }).withMessage("Name must be 1–120 characters");
const id = param("id").isMongoId().withMessage("Invalid id");
const active = body("active").optional().isBoolean({ strict: true }).withMessage("Active must be true or false");

// Master data is application configuration, so it shares the settings permissions.
const router = Router();
router.use(requireAuth);
router.get("/", requirePermission(PERMISSIONS.SETTINGS_VIEW),
  query("type").isIn(types).withMessage("Unknown master type"),
  query("parent").optional().isMongoId().withMessage("Invalid parent"),
  validateRequest, controller.list);
router.post("/", requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  body("type").isIn(types).withMessage("Unknown master type"),
  name(),
  body("parent").optional({ values: "null" }).isMongoId().withMessage("Invalid parent"),
  active,
  validateRequest, controller.create);
router.patch("/:id", requirePermission(PERMISSIONS.SETTINGS_MANAGE), id,
  name().optional(), active,
  body().custom((data) => data?.name !== undefined || data?.active !== undefined).withMessage("Nothing to update"),
  validateRequest, controller.update);
router.delete("/:id", requirePermission(PERMISSIONS.SETTINGS_MANAGE), id, validateRequest, controller.remove);
export default router;
