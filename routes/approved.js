import express from "express";
import ApprovedContent from "../models/ApprovedContent.js";
import { dbConnect } from "../utils/db.js";
import { parseCatalogQuery, publicContent } from "../services/publicCatalog.js";

export function createApprovedRouter({
  model = ApprovedContent,
  connect = dbConnect,
} = {}) {
  const router = express.Router();
  router.get("/", async (req, res) => {
    let options;
    try {
      options = parseCatalogQuery(req.query);
    } catch (error) {
      return res.status(400).json({ errors: [{ msg: error.message }] });
    }
    try {
      const { query, sort, page, limit, paged } = options;
      await connect();
      const [records, total] = await Promise.all([
        model
          .find(query)
          .populate("userId", "name")
          .sort(sort)
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        paged ? model.countDocuments(query) : Promise.resolve(0),
      ]);
      const items = records.map(publicContent);
      // Existing consumers keep the array contract unless pagination is requested.
      res.json(
        paged
          ? {
              items,
              total,
              page,
              limit,
              totalPages: Math.max(1, Math.ceil(total / limit)),
            }
          : items,
      );
    } catch (error) {
      console.error("Fetch approved content error:", error.message);
      res
        .status(503)
        .json({
          errors: [
            {
              msg: "The archive is temporarily unavailable. Please try again.",
            },
          ],
        });
    }
  });

  router.use("/:id", (req, res, next) => {
    if (!/^[a-f\d]{24}$/i.test(req.params.id))
      return res.status(404).json({ errors: [{ msg: "Content not found" }] });
    next();
  });
  router.get("/:id", async (req, res) => {
    try {
      await connect();
      const content = await model
        .findById(req.params.id)
        .populate("userId", "name")
        .lean();
      if (!content)
        return res.status(404).json({ errors: [{ msg: "Content not found" }] });
      res.json(publicContent(content));
    } catch (error) {
      console.error("Fetch approved item error:", error.message);
      res
        .status(503)
        .json({
          errors: [
            {
              msg: "The archive is temporarily unavailable. Please try again.",
            },
          ],
        });
    }
  });

  for (const [action, field] of [
    ["view", "views"],
    ["download", "downloads"],
  ]) {
    router.post(`/:id/${action}`, async (req, res) => {
      try {
        await connect();
        const query = { _id: req.params.id };
        if (action === "download") query.accessTier = /^public$/i;
        const content = await model.findOneAndUpdate(
          query,
          { $inc: { [field]: 1 } },
          { new: true },
        );
        if (!content) {
          const exists = await model.exists({ _id: req.params.id });
          return res
            .status(exists ? 403 : 404)
            .json({
              errors: [
                {
                  msg: exists
                    ? "This content is not available for public download."
                    : "Content not found",
                },
              ],
            });
        }
        res.json({ [field]: content[field] });
      } catch (error) {
        console.error(`Track ${action} error:`, error.message);
        res
          .status(503)
          .json({ errors: [{ msg: `Unable to record ${action}` }] });
      }
    });
  }
  return router;
}

export default createApprovedRouter();
