import { Router } from "express";
import * as controller from "../controllers/collaboration.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { body } from "express-validator";
import { validateRequest } from "../middlewares/validation.middleware.js";

const router = Router();

router.get('/contributors', controller.listContributors);

router.post('/requests', requireAuth, [
  body('recipientId').isString().trim().notEmpty(),
  body('category').isString().trim().notEmpty(),
], validateRequest, controller.createRequest);

router.get('/requests', requireAuth, controller.listRequests);

router.patch('/requests/:id', requireAuth, [body('action').isIn(['accept', 'reject'])], validateRequest, controller.respondToRequest);

router.get('/can-chat/:otherUserId', requireAuth, controller.canChat);

export default router;
