import { findOwnedSubmission } from "../services/revisions.service.js";
import ServiceError from "../utils/ServiceError.js";

// Authentication runs first; the owned record is shared with the controller.
export async function requireOwner(req, res, next) {
  try {
    req.submission = await findOwnedSubmission(req.params.id, req.userId);
    next();
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    next(error);
  }
}

export function revisionError(error, req, res, next) {
  if (res.headersSent) return next(error);
  console.error("Revision history error:", error);
  res.status(500).json({ errors: [{ msg: "Failed to load revision history" }] });
}
