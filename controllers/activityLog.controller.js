import { getActivityLog, listActivityLogs, parseActivityQuery } from "../services/activityLog.service.js";
import ServiceError from "../utils/ServiceError.js";

export async function list(req, res) {
  try {
    const options = parseActivityQuery(req.query);
    return res.json(await listActivityLogs(options));
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Activity logs could not be loaded:", error.name);
    return res.status(503).json({ errors: [{ msg: "Activity logs are temporarily unavailable. Please try again." }] });
  }
}

export async function get(req, res) {
  try {
    return res.json(await getActivityLog(req.params.id));
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error("Activity details could not be loaded:", error.name);
    return res.status(503).json({ errors: [{ msg: "Activity details are temporarily unavailable. Please try again." }] });
  }
}
