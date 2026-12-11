import mongoose from "mongoose";

const email = value => !value || /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value);
const smtpSchema = new mongoose.Schema({
  enabled: { type: Boolean, default: false },
  host: { type: String, trim: true, maxlength: 253, default: "", required() { return this.enabled; } },
  port: { type: Number, min: 1, max: 65535, default: 587, validate: Number.isInteger },
  security: { type: String, enum: ["starttls", "tls", "none"], default: "starttls" },
  authEnabled: { type: Boolean, default: true },
  username: { type: String, maxlength: 254, default: "", required() { return this.enabled && this.authEnabled; } },
  passwordEncrypted: { type: String, maxlength: 17000, default: "", select: false, required() { return this.enabled && this.authEnabled; } },
  fromName: { type: String, trim: true, maxlength: 100, default: "Heritage Repository" },
  fromEmail: { type: String, trim: true, maxlength: 254, default: "", validate: email, required() { return this.enabled; } },
  replyTo: { type: String, trim: true, maxlength: 254, default: "", validate: email },
  contactEmail: { type: String, trim: true, maxlength: 254, default: "", validate: email },
  supportEmail: { type: String, trim: true, maxlength: 254, default: "", validate: email },
}, { _id: false, strict: "throw" });

// One application document; add future configuration sections as typed subschemas.
const settingSchema = new mongoose.Schema({
  _id: { type: String, enum: ["application"], default: "application" },
  schemaVersion: { type: Number, enum: [1], default: 1 },
  version: { type: Number, min: 0, default: 0, validate: Number.isSafeInteger },
  smtp: { type: smtpSchema, default: () => ({}) },
  logoUrl: { type: String, maxlength: 2048, default: "" },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
}, { timestamps: true, versionKey: false, strict: "throw", bufferCommands: false });

export default mongoose.model("Setting", settingSchema);
