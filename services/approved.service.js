import ApprovedContent from "../models/ApprovedContent.js";
import { dbConnect } from "../utils/db.js";
import { publicContent } from "./publicCatalog.js";
import ServiceError from "../utils/ServiceError.js";

export function createApprovedService({ model = ApprovedContent, connect = dbConnect } = {}) {
  return {
    async list({ query, sort, page, limit, paged }) {
      await connect();
      const [records, total] = await Promise.all([
        model.find(query).populate("userId", "name").sort(sort).skip((page - 1) * limit).limit(limit).lean(),
        paged ? model.countDocuments(query) : Promise.resolve(0),
      ]);
      const items = records.map(publicContent);
      return paged ? { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) } : items;
    },
    async get(id) {
      await connect();
      const content = await model.findById(id).populate("userId", "name").lean();
      if (!content) throw new ServiceError(404, { errors: [{ msg: "Content not found" }] });
      return publicContent(content);
    },
    async record(id, action) {
      await connect();
      const field = action === "download" ? "downloads" : "views";
      const query = { _id: id };
      if (action === "download") query.accessTier = /^public$/i;
      const content = await model.findOneAndUpdate(query, { $inc: { [field]: 1 } }, { new: true });
      if (!content) {
        const exists = await model.exists({ _id: id });
        throw new ServiceError(exists ? 403 : 404, {
          errors: [{
            msg: exists
              ? "This content is not available for public download." : "Content not found"
          }]
        });
      }
      return { [field]: content[field] };
    },
  };
}
