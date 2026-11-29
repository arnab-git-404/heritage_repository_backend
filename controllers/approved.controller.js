import { createApprovedService } from "../services/approved.service.js";
import { parseCatalogQuery } from "../services/publicCatalog.js";
import ServiceError from "../utils/ServiceError.js";

const unavailable = "The archive is temporarily unavailable. Please try again.";

export function createApprovedController(dependencies) {
  const service = createApprovedService(dependencies);
  function failure(res, error, message) {
    if (error instanceof ServiceError)
      return res.status(error.statusCode).json(error.payload);
    console.error("Archive request failed:", error.message);
    return res.status(503).json({ errors: [{ msg: message }] });
  }
  return {
    async list(req, res) {
      let options;
      try {
        options = parseCatalogQuery(req.query);
      } catch (error) {
        return res.status(400).json({ errors: [{ msg: error.message }] });
      }
      try {
        return res.json(await service.list(options));
      } catch (error) {
        return failure(res, error, unavailable);
      }
    },
    async get(req, res) {
      try {
        return res.json(await service.get(req.params.id));
      } catch (error) {
        return failure(res, error, unavailable);
      }
    },
    record(action) {
      return async (req, res) => {
        try {
          return res.json(await service.record(req.params.id, action));
        } catch (error) {
          return failure(res, error, `Unable to record ${action}`);
        }
      };
    },
  };
}
