import Submission from "../models/Submission.js";
import ApprovedContent from "../models/ApprovedContent.js";
import AmendmentRequest from "../models/AmendmentRequest.js";
import ContentUpdate from "../models/ContentUpdate.js";
import { withHistoryLock, conflict } from "./historyLock.js";
import { saveDocument } from "./revisionPersistence.js";
import { retainContentAssets } from "./mediaAssets.js";

async function archiveSubmission(submissionId) {
  const submission =
    await Submission.findById(submissionId).select("+pendingReview");
  if (!submission) throw conflict("Submission no longer exists");
  if (submission.pendingReview)
    throw conflict("Finish the pending review before migration or deletion");
  const publications = await ApprovedContent.find({ submissionId });
  if (publications.length > 1)
    throw conflict(
      "Multiple publications exist for this submission; reconcile them before continuing",
    );
  await saveDocument(submission);
  for (const publication of publications) await saveDocument(publication);
  const amendments = await AmendmentRequest.find({ submissionId }).sort({
    requestedAt: 1,
    _id: 1,
  });
  for (const amendment of amendments) await saveDocument(amendment);
  // The retired ContentUpdate workflow is preserved, not silently converted into approvals.
  for (const update of await ContentUpdate.find({
    originalSubmissionId: submissionId,
  })) {
    await retainContentAssets(update.previousData, update.userId);
    await retainContentAssets(update.proposedChanges, update.userId);
  }
  return { revisionsLinked: 1 + publications.length + amendments.length };
}

export async function backfillSubmission(submissionId) {
  return withHistoryLock(submissionId, () => archiveSubmission(submissionId));
}

export async function deleteSubmissionPreservingHistory(submissionId) {
  return withHistoryLock(submissionId, async () => {
    // Retain legacy media too, before removing the documents that identify its owner.
    await archiveSubmission(submissionId);
    await ApprovedContent.deleteMany({ submissionId });
    await AmendmentRequest.deleteMany({ submissionId });
    await Submission.deleteOne({ _id: submissionId });
    // Revisions and their assets are deliberately retained. No Cloudinary deletion is performed.
  });
}
