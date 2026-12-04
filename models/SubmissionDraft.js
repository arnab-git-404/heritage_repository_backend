import mongoose from "mongoose";

const DRAFT_TTL_DAYS = 30;

// A file already uploaded for the draft, reused when the draft is submitted.
const fileRef = new mongoose.Schema({
  url: { type: String, required: true },
  publicId: String,
  resourceType: String,
  name: String,
}, { _id: false });

/**
 * An unfinished upload, saved step by step so it survives a refresh or another device.
 * Kept apart from Submission so drafts never reach review lists, history or the website.
 * `values` is the form state as JSON text, only ever read back by its owner.
 */
const submissionDraftSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  values: { type: String, default: "{}", maxlength: 100_000 },
  step: { type: Number, min: 1, max: 10, default: 1 },
  files: {
    content: fileRef,
    consent: fileRef,
    translation: fileRef,
    verification: fileRef,
  },
}, { timestamps: true });

// Drafts untouched for 30 days are removed by MongoDB.
submissionDraftSchema.index({ updatedAt: 1 }, { expireAfterSeconds: DRAFT_TTL_DAYS * 24 * 60 * 60 });

export default mongoose.model("SubmissionDraft", submissionDraftSchema);
