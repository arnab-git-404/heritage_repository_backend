import { Router } from "express";
import * as controller from "../controllers/submissions.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { requirePermission } from "../middlewares/rbac.middleware.js";
import { PERMISSIONS } from "../constants/permissions.js";
import { contentUpload as upload } from "../middlewares/upload.middleware.js";
import revisionRoutes from "./revisions.routes.js";

const router = Router();
router.use(revisionRoutes);

router.post('/', requireAuth, upload.fields([
  { name: 'contentFile', maxCount: 1 },
  { name: 'consentFile', maxCount: 1 },
  { name: 'translationFile', maxCount: 1 },
  { name: 'verificationDoc', maxCount: 1 }
]), controller.createSubmission);

router.get('/my', requireAuth, controller.listMySubmissions);

router.get('/my/stats', requireAuth, controller.getMyStats);

router.get('/:id', requireAuth, controller.getSubmission);

router.patch('/:id', requireAuth, upload.fields([
  { name: 'contentFile', maxCount: 1 },
  { name: 'consentFile', maxCount: 1 },
  { name: 'translationFile', maxCount: 1 },
  { name: 'verificationDoc', maxCount: 1 }
]), controller.updateSubmission);

router.patch('/:id/approve', requireAuth, requirePermission(PERMISSIONS.SUBMISSION_APPROVE), controller.approveSubmission);

router.get('/:id/history', requireAuth, controller.getHistory);

router.get('/:id/version/:versionNumber', requireAuth, controller.getVersion);

export default router;
