import { Router } from "express";
import * as controller from "../controllers/uploads.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { mediaUpload as upload } from "../middlewares/upload.middleware.js";

const router = Router();

router.post('/', requireAuth, upload.single('file'), controller.uploadFile);

router.delete('/', requireAuth, controller.deleteFile);

export default router;
