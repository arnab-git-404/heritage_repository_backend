import * as service from "../services/revisions.service.js";
import ServiceError from "../utils/ServiceError.js";

export async function listVersions(req, res, next) {
  try {
    const result = await service.listVersions({ submission: req.submission });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    next(error);
  }
}

export async function getRevision(req, res, next) {
  try {
    const result = await service.getRevision({ revisionNumber: req.params.revisionNumber, submission: req.submission });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    next(error);
  }
}
