import * as service from "../services/updates.service.js";
import ServiceError from "../utils/ServiceError.js";

export async function createUpdate(req, res, next) {
  try {
    const result = await service.createUpdate({ userId: req.userId, data: req.body, files: req.files });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('❌ Content update request error:', error);
    res.status(500).json({
      errors: [{
        msg: 'Failed to submit update request',
        detail: error.message
      }]
    });
  }
}

export async function listMyUpdates(req, res, next) {
  try {
    const result = await service.listMyUpdates({ userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('❌ Fetch updates error:', error);
    res.status(500).json({
      errors: [{ msg: 'Failed to fetch update requests' }]
    });
  }
}

export async function getUpdate(req, res, next) {
  try {
    const result = await service.getUpdate({ id: req.params.id, userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('❌ Fetch update error:', error);
    res.status(500).json({
      errors: [{ msg: 'Failed to fetch update request' }]
    });
  }
}
