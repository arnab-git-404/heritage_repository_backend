import mongoose from "mongoose";

export const HTTP_METHODS = ["POST", "PUT", "PATCH", "DELETE"];
export const ACTIVITY_OUTCOMES = [
  "success",
  "client_error",
  "server_error",
  "aborted",
];
export const ACTIVITY_ACTIONS = [
  "LOGIN",
  "LOGOUT",
  "REGISTER",
  "FORGOT_PASSWORD",
  "RESET_PASSWORD",
  "REFRESH_TOKEN",
  "CREATE",
  "UPDATE",
  "DELETE",
  "UPLOAD",
  "DOWNLOAD",
  "VIEW",
  "APPROVE",
  "REJECT",
  "REQUEST",
];

const schema = new mongoose.Schema(
  {
    requestId: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      maxlength: 36,
    },
    method: {
      type: String,
      enum: HTTP_METHODS,
      required: true,
      maxlength: 20,
      immutable: true,
    },
    path: { type: String, required: true, maxlength: 1024, immutable: true },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      immutable: true,
    },
    actorType: {
      type: String,
      enum: ["user", "anonymous"],
      required: true,
      immutable: true,
    },
    actorIdentifier: {
      type: String,
      default: "",
      maxlength: 100,
      immutable: true,
    },
    action: {
      type: String,
      enum: ACTIVITY_ACTIONS,
      default: "REQUEST",
      immutable: true,
    },
    ipAddress: { type: String, default: "", maxlength: 45, immutable: true },
    forwardedFor: {
      type: String,
      default: "",
      maxlength: 512,
      immutable: true,
    },
    browser: {
      type: String,
      default: "Unknown",
      maxlength: 80,
      immutable: true,
    },
    os: { type: String, default: "Unknown", maxlength: 80, immutable: true },
    device: {
      type: String,
      enum: ["Desktop", "Mobile", "Tablet", "Bot", "Unknown"],
      default: "Unknown",
      immutable: true,
    },
    origin: { type: String, default: "", maxlength: 1024, immutable: true },
    referrer: { type: String, default: "", maxlength: 1024, immutable: true },
    userAgent: {
      type: String,
      default: "",
      maxlength: 1000,
      immutable: true,
      select: false,
    },
    requestBody: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      immutable: true,
      select: false,
    },
    queryParams: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      immutable: true,
      select: false,
    },
    requestHeaders: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      immutable: true,
      select: false,
    },
    responseBody: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      immutable: true,
      select: false,
    },
    captureTruncated: {
      requestBody: { type: Boolean, default: false, immutable: true },
      queryParams: { type: Boolean, default: false, immutable: true },
      requestHeaders: { type: Boolean, default: false, immutable: true },
      responseBody: { type: Boolean, default: false, immutable: true },
    },
    statusCode: {
      type: Number,
      min: 100,
      max: 599,
      required: true,
      immutable: true,
    },
    outcome: {
      type: String,
      enum: ACTIVITY_OUTCOMES,
      required: true,
      immutable: true,
    },
    durationMs: { type: Number, min: 0, required: true, immutable: true },
    startedAt: { type: Date, required: true, immutable: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
    bufferCommands: false,
  },
);

schema.index({ createdAt: -1, _id: -1 });
schema.index({ actorId: 1, createdAt: -1 });
schema.index({ method: 1, createdAt: -1 });
schema.index({ statusCode: 1, createdAt: -1 });
schema.index({ outcome: 1, createdAt: -1 });
schema.index({ action: 1, createdAt: -1 });

export default mongoose.model("ActivityLog", schema);
