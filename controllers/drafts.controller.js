import { drafts } from "../services/drafts.service.js";
import ServiceError from "../utils/ServiceError.js";

const handle = (status, run, failure) => async (req, res) => {
  try {
    return res.status(status).json(await run(req));
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error(`${failure}:`, error);
    res.status(500).json({ errors: [{ msg: failure }] });
  }
};

export const currentDraft = handle(200, (req) => drafts.current(req.userId), "Failed to load your draft");
export const createDraft = handle(201, (req) => drafts.create(req.userId, req.body, req.files), "Failed to save your draft");
export const updateDraft = handle(200, (req) => drafts.update(req.userId, req.params.id, req.body, req.files), "Failed to save your draft");
export const deleteDraft = handle(200, (req) => drafts.remove(req.userId, req.params.id), "Failed to discard your draft");
