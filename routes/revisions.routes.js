import { requireAuth } from "../middlewares/auth.middleware.js";
import { Router } from "express";
import * as controller from "../controllers/revisions.controller.js";
import { requireOwner, revisionError } from "../middlewares/revisions.middleware.js";

const router = Router();
router.use(requireAuth);

router.get('/:id/versions', requireOwner, controller.listVersions);

router.get('/:id/revisions/:revisionNumber', requireOwner, controller.getRevision);

router.use(revisionError);

export default router;
