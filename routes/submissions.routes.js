import { Router } from "express";
import * as controller from "../controllers/submissions.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { requirePermission } from "../middlewares/rbac.middleware.js";
import { PERMISSIONS } from "../constants/permissions.js";
import { contentUpload as upload } from "../middlewares/upload.middleware.js";
import revisionRoutes from "./revisions.routes.js";
import * as draftController from "../controllers/drafts.controller.js";

const router = Router();
router.use(revisionRoutes);

const submissionFiles = upload.fields([
  { name: 'contentFile', maxCount: 1 },
  { name: 'consentFile', maxCount: 1 },
  { name: 'translationFile', maxCount: 1 },
  { name: 'verificationDoc', maxCount: 1 }
]);

router.post('/', requireAuth, submissionFiles, controller.createSubmission);

// One unfinished upload per user, saved step by step (declared before '/:id').
router.get('/drafts/current', requireAuth, draftController.currentDraft);
router.post('/drafts', requireAuth, submissionFiles, draftController.createDraft);
router.patch('/drafts/:id', requireAuth, submissionFiles, draftController.updateDraft);
router.delete('/drafts/:id', requireAuth, draftController.deleteDraft);

router.get('/my', requireAuth, controller.listMySubmissions);

router.get('/my/stats', requireAuth, controller.getMyStats);

router.get('/:id', requireAuth, controller.getSubmission);

router.patch('/:id', requireAuth, submissionFiles, controller.updateSubmission);

router.patch('/:id/approve', requireAuth, requirePermission(PERMISSIONS.SUBMISSION_APPROVE), controller.approveSubmission);

router.get('/:id/history', requireAuth, controller.getHistory);

router.get('/:id/version/:versionNumber', requireAuth, controller.getVersion);

export default router;
