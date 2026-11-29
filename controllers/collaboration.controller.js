import * as service from "../services/collaboration.service.js";
import ServiceError from "../utils/ServiceError.js";

export async function listContributors(req, res, next) {
  try {
    const result = await service.listContributors({ filters: req.query });
    return res.status(200).json(result);
  } catch (e) {
    if (e instanceof ServiceError) return res.status(e.statusCode).json(e.payload);
    res.status(500).json({ errors: [{ msg: 'Server error' }] });
  }
}

export async function createRequest(req, res, next) {
  try {
    const result = await service.createRequest({ data: req.body, userId: req.userId });
    return res.status(201).json(result);
  } catch (e) {
    if (e instanceof ServiceError) return res.status(e.statusCode).json(e.payload);
    return res.status(500).json({ errors: [{ msg: 'Server error' }] });
  }
}

export async function listRequests(req, res, next) {
  try {
    const result = await service.listRequests({ userId: req.userId });
    return res.status(200).json(result);
  } catch (e) {
    if (e instanceof ServiceError) return res.status(e.statusCode).json(e.payload);
    res.status(500).json({ errors: [{ msg: 'Server error' }] });
  }
}

export async function respondToRequest(req, res, next) {
  try {
    const result = await service.respondToRequest({ id: req.params.id, userId: req.userId, data: req.body });
    return res.status(200).json(result);
  } catch (e) {
    if (e instanceof ServiceError) return res.status(e.statusCode).json(e.payload);
    res.status(500).json({ errors: [{ msg: 'Server error' }] });
  }
}

export async function canChat(req, res, next) {
  try {
    const result = await service.canChat({ otherUserId: req.params.otherUserId, userId: req.userId });
    return res.status(200).json(result);
  } catch (e) {
    if (e instanceof ServiceError) return res.status(e.statusCode).json(e.payload);
    res.status(500).json({ errors: [{ msg: 'Server error' }] });
  }
}
