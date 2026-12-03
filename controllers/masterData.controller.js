import service from "../services/masterData.service.js";
import catchAsync from "../utils/catchAsync.js";

export const list = catchAsync(async (req, res) => {
  res.json({ items: await service.list({ type: req.query.type, parent: req.query.parent }) });
});

export const create = catchAsync(async (req, res) => {
  const { type, name, parent } = req.body;
  res.status(201).json({ item: await service.create({ type, name, parent }) });
});

export const rename = catchAsync(async (req, res) => {
  res.json({ item: await service.rename(req.params.id, req.body.name) });
});

export const remove = catchAsync(async (req, res) => {
  res.json(await service.remove(req.params.id));
});
