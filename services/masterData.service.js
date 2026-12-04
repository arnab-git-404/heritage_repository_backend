import MasterData, { MASTER_TYPES, NAME_COLLATION } from "../models/MasterData.js";
import { dbConnect } from "../utils/db.js";
import ServiceError from "../utils/ServiceError.js";
import { isMasterInUse, propagateMasterRename } from "./masterRefs.js";

const fail = (status, msg) => new ServiceError(status, { errors: [{ msg }] });

// Matches active entries, including ones saved before the `active` field existed.
const ACTIVE = { $ne: false };
const withStatus = (item) => ({ ...item, active: item.active !== false });

/** `onRename` copies a corrected name onto every record linked to the entry. */
export function createMasterDataService({
  model = MasterData,
  connect = dbConnect,
  onRename = propagateMasterRename,
  inUse = isMasterInUse,
} = {}) {
  async function checkParent(type, parent) {
    const parentType = MASTER_TYPES[type].parent;
    if (!parentType) {
      if (parent) throw fail(400, `A ${type} entry cannot have a parent`);
      return null;
    }
    if (!parent) throw fail(400, `Choose a ${parentType} first`);
    if (!(await model.exists({ _id: parent, type: parentType }))) throw fail(400, `Unknown ${parentType}`);
    return parent;
  }

  const duplicate = (error) => {
    if (error?.code === 11000) return fail(409, "An entry with this name already exists here");
    return error;
  };

  return {
    /** `activeOnly` is for contributor forms, filters and the website; admin pages see every entry. */
    async list({ type, parent, activeOnly = false }) {
      await connect();
      const filter = { type };
      if (parent) filter.parent = parent;
      if (activeOnly) filter.active = ACTIVE;
      const items = (await model.find(filter).collation(NAME_COLLATION).sort({ name: 1 }).lean()).map(withStatus);

      // Countries and states report how many entries sit under them.
      const childType = Object.keys(MASTER_TYPES).find((key) => MASTER_TYPES[key].parent === type);
      if (!childType || items.length === 0) return items;
      const counts = await model.aggregate([
        { $match: { type: childType, parent: { $in: items.map((item) => item._id) } } },
        { $group: { _id: "$parent", count: { $sum: 1 } } },
      ]);
      const byParent = new Map(counts.map(({ _id, count }) => [String(_id), count]));
      return items.map((item) => ({ ...item, childCount: byParent.get(String(item._id)) || 0 }));
    },

    async create({ type, name, parent, active = true }) {
      await connect();
      const entry = { type, name, parent: await checkParent(type, parent), active };
      try {
        return withStatus((await model.create(entry)).toObject());
      } catch (error) {
        throw duplicate(error);
      }
    },

    /** Changes the name and/or the active status; the parent is fixed once created. */
    async update(id, { name, active }) {
      await connect();
      const entry = await model.findById(id);
      if (!entry) throw fail(404, "Entry not found");
      const renamed = name !== undefined && name !== entry.name;
      if (name !== undefined) entry.name = name;
      if (active !== undefined) entry.active = active;
      let saved;
      try {
        saved = await entry.save();
      } catch (error) {
        throw duplicate(error);
      }
      if (renamed) await onRename(saved);
      return withStatus(saved.toObject());
    },

    async remove(id) {
      await connect();
      if (await model.exists({ parent: id })) throw fail(409, "Delete the entries listed under it first");
      // Records link to entries by id; one in use is deactivated instead, so no link is left dangling.
      if (await inUse(id)) throw fail(409, "This entry is used by existing records. Deactivate it instead.");
      if (!(await model.findByIdAndDelete(id))) throw fail(404, "Entry not found");
      return { deleted: id };
    },
  };
}

export default createMasterDataService();
