import { Router } from "express";
import { health, home } from "../controllers/system.controller.js";

const router = Router();
router.get("/", home);
router.get("/api/health", health);
export default router;
