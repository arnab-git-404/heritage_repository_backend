import { Router } from "express";
import * as controller from "../controllers/amendments.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { contentUpload as upload } from "../middlewares/upload.middleware.js";

const router = Router();

router.post('/', requireAuth, upload.fields([
  { name: 'contentFile', maxCount: 1 },
  { name: 'consentFile', maxCount: 1 },
  { name: 'translationFile', maxCount: 1 },
  { name: 'verificationDoc', maxCount: 1 }
]), controller.createAmendment);

router.get('/my', requireAuth, controller.listMyAmendments);

router.get('/:id', requireAuth, controller.getAmendment);

router.delete('/:id', requireAuth, controller.deleteAmendment);

router.get('/submission/:submissionId/versions', requireAuth, controller.getSubmissionVersions);

export default router;
