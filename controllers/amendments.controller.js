import * as service from "../services/amendments.service.js";
import ServiceError from "../utils/ServiceError.js";

export async function createAmendment(req, res, next) {
  try {
    const result = await service.createAmendment({ userId: req.userId, data: req.body, files: req.files });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('❌ Amendment request error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({
      errors: [{
        msg: 'Failed to submit amendment request',
        detail: error.message
      }]
    });
  }
}

export async function listMyAmendments(req, res, next) {
  try {
    const result = await service.listMyAmendments({ filters: req.query, userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('❌ Fetch amendments error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({
      errors: [{ msg: 'Failed to fetch amendment requests' }]
    });
  }
}

export async function getAmendment(req, res, next) {
  try {
    const result = await service.getAmendment({ id: req.params.id, userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('❌ Fetch amendment error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({
      errors: [{ msg: 'Failed to fetch amendment request' }]
    });
  }
}

export async function deleteAmendment(req, res, next) {
  try {
    const result = await service.deleteAmendment({ id: req.params.id, userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('❌ Cancel amendment error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({
      errors: [{ msg: 'Failed to cancel amendment request' }]
    });
  }
}

export async function getSubmissionVersions(req, res, next) {
  try {
    const result = await service.getSubmissionVersions({ submissionId: req.params.submissionId, userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('❌ Fetch version history error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({
      errors: [{ msg: 'Failed to fetch version history' }]
    });
  }
}
