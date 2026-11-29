import { Router } from "express";
import * as controller from "../controllers/reference.controller.js";
const router = Router();
router.get("/villages", controller.getVillages);
router.get("/preloaded-tribes", controller.getPreloadedTribes);
router.get("/preloaded-villages", controller.getPreloadedVillages);
export default router;
