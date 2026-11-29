import mongoose from "mongoose";
import Submission from '../models/Submission.js';
import SubmissionRevision from '../models/SubmissionRevision.js';
import ApprovedContent from '../models/ApprovedContent.js';
import AmendmentRequest from '../models/AmendmentRequest.js';
import ServiceError from "../utils/ServiceError.js";

export async function listVersions(input) {
  const submission = input.submission;
  const [revisions, publication, amendments] = await Promise.all([
    SubmissionRevision.find({ submissionId: submission._id }).select('-content -contentHash -assets').sort({ revisionNumber: -1 }).populate('createdBy', 'name').lean(),
    ApprovedContent.findOne({ submissionId: submission._id }).select('revisionId').lean(),
    AmendmentRequest.find({ submissionId: submission._id }).select('proposedRevisionId baseRevisionId status reviewedBy reviewedAt rejectionReason changesSummary versionNumber requestedAt userId').populate('reviewedBy', 'name').populate('userId', 'name').lean(),
  ]);
  const byRevision = new Map(amendments.filter(a => a.proposedRevisionId).map(a => [String(a.proposedRevisionId), a]));
  const versions = revisions.map(revision => {
    const amendment = byRevision.get(String(revision._id));
    const published = String(publication?.revisionId) === String(revision._id);
    const isCurrentSubmission = String(submission.revisionId) === String(revision._id);
    return {
      revisionId: revision._id, version: revision.revisionNumber,
      status: published ? 'approved' : amendment?.status || (isCurrentSubmission ? submission.status : 'archived'),
      changesSummary: revision.changesSummary,
      updatedAt: revision.createdAt, updatedBy: revision.createdBy,
      reviewedBy: amendment?.reviewedBy, reviewedAt: amendment?.reviewedAt,
      rejectionReason: amendment?.rejectionReason,
      isOriginal: revision.revisionNumber === 1 && !revision.legacy,
      legacy: revision.legacy,
      sourceType: revision.sourceType,
      amendmentRequestId: amendment?._id,
      approvedContentId: published ? publication._id : undefined,
    };
  });
  // Unmigrated records remain visible without writing to the database on a GET.
  if (!versions.length) {
    versions.push({
      version: 1, status: submission.status, changesSummary: 'Legacy submission; snapshot migration pending',
      updatedAt: submission.createdAt, isOriginal: false, legacy: true, sourceType: 'Submission'
    });
  }
  for (const amendment of amendments.filter(a => !a.proposedRevisionId)) {
    versions.push({
      version: amendment.versionNumber, status: amendment.status, changesSummary: amendment.changesSummary,
      updatedAt: amendment.requestedAt, updatedBy: amendment.userId, reviewedBy: amendment.reviewedBy,
      reviewedAt: amendment.reviewedAt, rejectionReason: amendment.rejectionReason,
      amendmentRequestId: amendment._id, isOriginal: false, legacy: true, sourceType: 'AmendmentRequest'
    });
  }
  return { submissionTitle: submission.title, currentRevisionId: publication?.revisionId, versions };
}

export async function getRevision(input) {
  const revisionNumber = Number(input.revisionNumber);
  if (!Number.isSafeInteger(revisionNumber) || revisionNumber < 1) {
    throw new ServiceError(400, { errors: [{ msg: 'Invalid revision number' }] });
  }
  const revision = await SubmissionRevision.findOne({ submissionId: input.submission._id, revisionNumber }).lean();
  if (!revision) throw new ServiceError(404, { errors: [{ msg: 'Revision not found' }] });
  return { revisionId: revision._id, version: revision.revisionNumber, data: revision.content, legacy: revision.legacy };
}

export async function findOwnedSubmission(id, userId) {
  if (!mongoose.isValidObjectId(id)) throw new ServiceError(400, { errors: [{ msg: "Invalid submission ID" }] });
  const submission = await Submission.findOne({ _id: id, userId });
  if (!submission) throw new ServiceError(404, { errors: [{ msg: "Submission not found" }] });
  return submission;
}
