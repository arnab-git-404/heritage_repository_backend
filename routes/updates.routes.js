import { Router } from "express";
import * as controller from "../controllers/updates.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { contentUpload as upload } from "../middlewares/upload.middleware.js";

const router = Router();

router.post('/', requireAuth, upload.fields([
  { name: 'contentFile', maxCount: 1 },
  { name: 'consentFile', maxCount: 1 },
  { name: 'translationFile', maxCount: 1 },
  { name: 'verificationDoc', maxCount: 1 }
]), controller.createUpdate);

router.get('/my', requireAuth, controller.listMyUpdates);

router.get('/:id', requireAuth, controller.getUpdate);

export default router;
