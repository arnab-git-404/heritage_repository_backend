import * as service from "../services/submissions.service.js";
import ServiceError from "../utils/ServiceError.js";

export async function createSubmission(req, res, next) {
  try {
    const result = await service.createSubmission({ userId: req.userId, files: req.files, data: req.body });
    return res.status(201).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('❌ Submission error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({
      errors: [{
        msg: 'Failed to create submission',
        detail: error.message
      }]
    });
  }
}

export async function listMySubmissions(req, res, next) {
  try {
    const result = await service.listMySubmissions({ userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('Fetch submissions error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: 'Failed to fetch submissions' }] });
  }
}

export async function getMyStats(req, res, next) {
  try {
    const result = await service.getMyStats({ userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('Fetch submission stats error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: 'Failed to fetch submission stats' }] });
  }
}

export async function getSubmission(req, res, next) {
  try {
    const result = await service.getSubmission({ id: req.params.id, userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('Fetch submission error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({ errors: [{ msg: 'Failed to fetch submission' }] });
  }
}

export async function updateSubmission(req, res, next) {
  try {
    const result = await service.updateSubmission({ id: req.params.id, userId: req.userId, data: req.body, files: req.files });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('❌ Update submission error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({
      errors: [{
        msg: 'Failed to update submission',
        detail: error.message
      }]
    });
  }
}

export async function approveSubmission(req, res, next) {
  try {
    const result = await service.approveSubmission({ id: req.params.id, data: req.body, userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('❌ Approve/reject submission error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({
      errors: [{
        msg: 'Failed to process submission',
        detail: error.message
      }]
    });
  }
}

export async function getHistory(req, res, next) {
  try {
    const result = await service.getHistory({ id: req.params.id, userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('Fetch version history error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({
      errors: [{ msg: 'Failed to fetch version history' }]
    });
  }
}

export async function getVersion(req, res, next) {
  try {
    const result = await service.getVersion({ id: req.params.id, versionNumber: req.params.versionNumber, userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('Fetch version error:', error);
    res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({
      errors: [{ msg: 'Failed to fetch version' }]
    });
  }
}
