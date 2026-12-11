import service from "../services/masterData.service.js";
import catchAsync from "../utils/catchAsync.js";

export const list = catchAsync(async (req, res) => {
  res.json({ items: await service.list({ type: req.query.type, parent: req.query.parent }) });
});

export const create = catchAsync(async (req, res) => {
  const { type, name, parent, active } = req.body;
  res.status(201).json({ item: await service.create({ type, name, parent, active }) });
});

export const update = catchAsync(async (req, res) => {
  res.json({ item: await service.update(req.params.id, { name: req.body.name, active: req.body.active }) });
});

export const remove = catchAsync(async (req, res) => {
  res.json(await service.remove(req.params.id));
});
