import mongoose from "mongoose";

// Admin-maintained reference lists. A type with a parent type nests under it (country > state > village).
export const MASTER_TYPES = {
  country: { parent: null },
  state: { parent: "country" },
  village: { parent: "state" },
  tribe: { parent: null },
  language: { parent: null },
  culturalDomain: { parent: null },
};

// Case-insensitive, so "Santal" and "santal" cannot both exist under the same parent.
export const NAME_COLLATION = { locale: "en", strength: 2 };

const schema = new mongoose.Schema(
  {
    type: { type: String, enum: Object.keys(MASTER_TYPES), required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    parent: { type: mongoose.Schema.Types.ObjectId, ref: "MasterData", default: null },
  },
  { timestamps: true },
);

schema.index({ type: 1, parent: 1, name: 1 }, { unique: true, collation: NAME_COLLATION });
schema.index({ parent: 1 });

export default mongoose.model("MasterData", schema);
