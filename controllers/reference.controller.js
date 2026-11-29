import * as service from "../services/reference.service.js";
export const getVillages = (req, res) => res.json(service.getVillages(req.query));
export const getPreloadedTribes = (req, res) => res.json(service.getPreloadedTribes());
export const getPreloadedVillages = (req, res) => res.json(service.getPreloadedVillages());
