import mongoose from "mongoose";
import SubmissionDraft from "../models/SubmissionDraft.js";
import { uploadContentFile } from "./storage.service.js";
import { deleteFile } from "./uploads.service.js";
import { dbConnect } from "../utils/db.js";
import ServiceError from "../utils/ServiceError.js";

// Multipart field name -> key under draft.files (and the submission upload folder).
export const DRAFT_FILE_FIELDS = {
  contentFile: "content",
  consentFile: "consent",
  translationFile: "translation",
  verificationDoc: "verification",
};

const notFound = () => new ServiceError(404, { errors: [{ msg: "This draft no longer exists" }] });

function parseInput({ values, step } = {}) {
  const out = {};
  if (values !== undefined) {
    let parsed;
    try {
      parsed = JSON.parse(values);
    } catch {
      parsed = null;
    }
    if (typeof values !== "string" || !parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new ServiceError(400, { errors: [{ msg: "Draft values must be a JSON object" }] });
    }
    if (values.length > 100_000) throw new ServiceError(400, { errors: [{ msg: "The draft is too large to save" }] });
    out.values = values;
  }
  if (step !== undefined) {
    const n = Number(step);
    if (!Number.isInteger(n) || n < 1 || n > 10) throw new ServiceError(400, { errors: [{ msg: "Invalid step" }] });
    out.step = n;
  }
  return out;
}

/** What the owner gets back: the saved form values, step, and the URLs of files already uploaded. */
export function draftView(draft) {
  if (!draft) return null;
  const files = {};
  for (const key of Object.values(DRAFT_FILE_FIELDS)) {
    if (draft.files?.[key]?.url) files[key] = { url: draft.files[key].url, name: draft.files[key].name || "" };
  }
  return { _id: draft._id, values: draft.values, step: draft.step, files, updatedAt: draft.updatedAt };
}

export function createDraftService({
  model = SubmissionDraft,
  connect = dbConnect,
  upload = uploadContentFile,
  removeFile = deleteFile,
} = {}) {
  const owned = async (userId, id) => {
    if (!mongoose.isValidObjectId(id)) throw notFound();
    await connect();
    const draft = await model.findOne({ _id: id, userId });
    if (!draft) throw notFound();
    return draft;
  };

  // Best effort: a file that cannot be removed now stays in storage but is no longer referenced.
  const discardFiles = async (userId, refs) => {
    for (const ref of refs) {
      if (!ref?.publicId) continue;
      try {
        await removeFile({ userId, data: { publicId: ref.publicId, resourceType: ref.resourceType || "image" } });
      } catch (error) {
        console.error("Draft file cleanup failed:", ref.publicId, error.message);
      }
    }
  };

  // Uploads each new file; returns the refs to store and the refs they replace.
  const storeFiles = async (userId, draft, files = {}) => {
    const replaced = [];
    for (const [field, key] of Object.entries(DRAFT_FILE_FIELDS)) {
      const file = files[field]?.[0];
      if (!file) continue;
      let result;
      try {
        result = await upload(file.buffer, `submissions/${userId}/${key}`, file.originalname, userId, file.mimetype);
      } catch (error) {
        throw new ServiceError(502, { errors: [{ msg: `Could not upload the ${key} file: ${error.message}` }] });
      }
      if (draft.files?.[key]?.publicId) replaced.push(draft.files[key]);
      draft.set(`files.${key}`, {
        url: result.secure_url, publicId: result.public_id, resourceType: result.resource_type, name: file.originalname,
      });
    }
    return replaced;
  };

  return {
    async current(userId) {
      await connect();
      return { draft: draftView(await model.findOne({ userId })) };
    },

    async create(userId, data, files) {
      const fields = parseInput(data);
      await connect();
      const existing = await model.findOne({ userId });
      if (existing) {
        throw new ServiceError(409, {
          errors: [{ msg: "You already have an unfinished submission. Continue it or discard it first." }],
          draft: draftView(existing),
        });
      }
      const draft = new model({ userId, ...fields });
      await storeFiles(userId, draft, files);
      await draft.save();
      return { draft: draftView(draft) };
    },

    async update(userId, id, data, files) {
      const fields = parseInput(data);
      const draft = await owned(userId, id);
      const replaced = await storeFiles(userId, draft, files);
      draft.set(fields);
      await draft.save();
      await discardFiles(userId, replaced);
      return { draft: draftView(draft) };
    },

    async remove(userId, id) {
      const draft = await owned(userId, id);
      await model.deleteOne({ _id: draft._id });
      await discardFiles(userId, Object.values(DRAFT_FILE_FIELDS).map((key) => draft.files?.[key]));
      return { message: "Draft discarded" };
    },

    /** The owner's draft for a final submission, or a 404 error. */
    owned,
  };
}

export const drafts = createDraftService();
