import Submission from '../models/Submission.js';
import ApprovedContent from '../models/ApprovedContent.js';
import AmendmentRequest from '../models/AmendmentRequest.js';
import { contentSnapshot, realChanges } from '../models/shared/content.js';

export async function submissionView(submission) {
  const base = submission.toObject();
  const [publication, pending, rejected, busy] = await Promise.all([
    ApprovedContent.findOne({ submissionId: submission._id }),
    AmendmentRequest.findOne({ submissionId: submission._id, status: 'pending' }).sort({ requestedAt: -1 }),
    AmendmentRequest.findOne({ submissionId: submission._id, status: 'rejected' }).sort({ rejectedAt: -1 }),
    Submission.exists({ _id: submission._id, $or: [{ historyLock: { $ne: null } }, { pendingReview: { $ne: null } }] }),
  ]);
  // Preserve the submission ID and workflow fields when displaying published/proposed content.
  const source = pending?.proposedChanges || publication || submission;
  return {
    ...base,
    ...contentSnapshot(source),
    views: publication?.views || 0,
    downloads: publication?.downloads || 0,
    amendmentStatus: {
      canEdit: !pending && !busy && submission.status !== 'rejected',
      hasPendingAmendment: Boolean(pending),
      currentVersion: publication?.currentVersion || 1,
      dataSource: pending ? 'pendingAmendment' : publication ? 'approvedContent' : 'submission',
      pending: pending ? {
        id: pending._id, _id: pending._id, status: pending.status,
        proposedVersion: pending.versionNumber, changesSummary: pending.changesSummary,
        changedFieldsCount: realChanges(pending.changedFields).length, requestedAt: pending.requestedAt,
      } : null,
      latestRejected: rejected ? {
        id: rejected._id, proposedVersion: rejected.versionNumber, changesSummary: rejected.changesSummary,
        rejectionReason: rejected.rejectionReason || rejected.reviewNotes, rejectedAt: rejected.rejectedAt,
      } : null,
    },
  };
}
