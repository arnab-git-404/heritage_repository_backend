import { Router } from "express";
import { query } from "express-validator";
import * as controller from "../controllers/reference.controller.js";
import { validateRequest } from "../middlewares/validation.middleware.js";
import { MASTER_TYPES } from "../models/MasterData.js";

// Public: contributor forms, admin filters and the website read the master lists here.
const router = Router();
router.get("/masters",
  query("type").isIn(Object.keys(MASTER_TYPES)).withMessage("Unknown master type"),
  query("parent").optional().isMongoId().withMessage("Invalid parent"),
  validateRequest, controller.listMasters);
export default router;
