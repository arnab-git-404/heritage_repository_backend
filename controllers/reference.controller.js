import masterData from "../services/masterData.service.js";
import catchAsync from "../utils/catchAsync.js";

export const listMasters = catchAsync(async (req, res) => {
  const items = await masterData.list({ type: req.query.type, parent: req.query.parent, activeOnly: true });
  res.set("Cache-Control", "public, max-age=60");
  res.json({ items: items.map(({ _id, name, parent }) => ({ _id, name, parent })) });
});
