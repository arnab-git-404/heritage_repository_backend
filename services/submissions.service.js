import { submissionView } from './submissionView.js';
import { saveWithHistory, reviewSubmission } from './contentHistory.js';
import { contentSnapshot } from '../models/shared/content.js';
import mongoose from 'mongoose';
import Submission from '../models/Submission.js';
import ApprovedContent from '../models/ApprovedContent.js';
import { dbConnect } from '../utils/db.js';
import AmendmentRequest from '../models/AmendmentRequest.js';
import { attachUserDetails } from '../utils/userDetails.js';
import { uploadContentFile as uploadToCloudinary } from "./storage.service.js";
import { parseJsonField } from "../utils/sanitize.js";
import ServiceError from "../utils/ServiceError.js";
import masterData from "./masterData.service.js";

export async function createSubmission(input) {
  console.log('📝 New submission request from user:', input.userId);
  console.log('Files received:', Object.keys(input.files || {}));
  console.log('Body received:', Object.keys(input.data));

  // ✅ FIXED: Complete destructuring with all fields
  const {
    country, stateRegion, tribe, clan, village, culturalDomain, title,
    description, keywords, language, dateOfRecording, culturalSignificance,
    contentFileType,
    consentFileType, consentType, consentNames, consentDate,
    permissionType, consentDuration, digitalSignature,
    accessTier, contentWarnings, warningOtherText,
    backgroundInfo,
    ethicsAgreed
  } = input.data;

  // Validate required fields
  if (!country || !stateRegion || !tribe || !culturalDomain || !title) {
    throw new ServiceError(400, { errors: [{ msg: 'Missing required category fields' }] });
  }

  if (!description || !keywords) {
    throw new ServiceError(400, { errors: [{ msg: 'Missing required description fields' }] });
  }

  // Checked before any upload, so a bad value never leaves orphaned files.
  await masterData.assertKnown('culturalDomain', culturalDomain, 'cultural domain');
  const warnings = typeof contentWarnings === 'string' ? parseJsonField(contentWarnings, "contentWarnings") : contentWarnings || [];
  await masterData.assertAllKnown('contentWarning', warnings, 'content warning');

  if (!accessTier || !ethicsAgreed || ethicsAgreed !== 'true') {
    throw new ServiceError(400, { errors: [{ msg: 'Ethics agreement is required' }] });
  }

  // Upload content file
  console.log('⬆️  Uploading content file...');
  let contentUrl = '';
  let contentCloudinaryId = '';

  if (input.files?.contentFile?.[0]) {
    try {
      const file = input.files.contentFile[0];
      console.log('Content file:', file.originalname, file.mimetype, file.size);

      const contentResult = await uploadToCloudinary(
        file.buffer,
        `submissions/${input.userId}/content`,
        file.originalname, input.userId, file.mimetype
      );

      contentUrl = contentResult.secure_url;
      contentCloudinaryId = contentResult.public_id;
      console.log('✅ Content uploaded:', contentUrl);
    } catch (error) {
      console.error('❌ Content upload failed:', error);
      throw new ServiceError(error.status || (error.name === 'VersionError' ? 409 : 500), {
        errors: [{ msg: 'Failed to upload content file: ' + error.message }]
      });
    }
  } else {
    throw new ServiceError(400, { errors: [{ msg: 'Content file is required' }] });
  }

  // Upload consent file
  console.log('⬆️  Uploading consent file...');
  let consentFileUrl = '';
  let consentCloudinaryId = '';

  if (input.files?.consentFile?.[0]) {
    try {
      const file = input.files.consentFile[0];
      console.log('Consent file:', file.originalname, file.mimetype, file.size);

      const consentResult = await uploadToCloudinary(
        file.buffer,
        `submissions/${input.userId}/consent`,
        file.originalname, input.userId, file.mimetype
      );

      consentFileUrl = consentResult.secure_url;
      consentCloudinaryId = consentResult.public_id;
      console.log('✅ Consent uploaded:', consentFileUrl);
    } catch (error) {
      console.error('❌ Consent upload failed:', error);
      throw new ServiceError(error.status || (error.name === 'VersionError' ? 409 : 500), {
        errors: [{ msg: 'Failed to upload consent file: ' + error.message }]
      });
    }
  } else {
    throw new ServiceError(400, { errors: [{ msg: 'Consent file is required' }] });
  }

  // Optional files
  let translationFileUrl = '';
  let translationCloudinaryId = '';
  if (input.files?.translationFile?.[0]) {
    console.log('⬆️  Uploading translation file...');
    try {
      const file = input.files.translationFile[0];
      const translationResult = await uploadToCloudinary(
        file.buffer,
        `submissions/${input.userId}/translation`,
        file.originalname, input.userId, file.mimetype
      );
      translationFileUrl = translationResult.secure_url;
      translationCloudinaryId = translationResult.public_id;
      console.log('✅ Translation uploaded:', translationFileUrl);
    } catch (error) {
      console.error('⚠️  Translation upload failed:', error);
      // Non-critical, continue
    }
  }

  let verificationDocUrl = '';
  let verificationCloudinaryId = '';
  if (input.files?.verificationDoc?.[0]) {
    console.log('⬆️  Uploading verification document...');
    try {
      const file = input.files.verificationDoc[0];
      const verificationResult = await uploadToCloudinary(
        file.buffer,
        `submissions/${input.userId}/verification`,
        file.originalname, input.userId, file.mimetype
      );
      verificationDocUrl = verificationResult.secure_url;
      verificationCloudinaryId = verificationResult.public_id;
      console.log('✅ Verification uploaded:', verificationDocUrl);
    } catch (error) {
      console.error('⚠️  Verification upload failed:', error);
      // Non-critical, continue
    }
  }

  // Create submission
  console.log('💾 Saving submission to database...');
  const submission = new Submission({
    userId: input.userId,
    country,
    stateRegion,
    tribe,
    clan,
    village,
    culturalDomain,
    title,
    description,
    keywords: typeof keywords === 'string' ? keywords.split(',').map(k => k.trim()).filter(Boolean) : keywords,
    language: language || 'Unknown',
    dateOfRecording: dateOfRecording || null,
    culturalSignificance,
    contentFileType,
    contentUrl,
    contentCloudinaryId,
    consent: {
      fileType: consentFileType,
      fileUrl: consentFileUrl,
      fileCloudinaryId: consentCloudinaryId,
      consentType,
      consentNames,
      consentDate,
      permissionType: typeof permissionType === 'string' ? parseJsonField(permissionType, "permissionType") : permissionType,
      duration: consentDuration,
      digitalSignature
    },
    accessTier,
    contentWarnings: warnings,
    warningOtherText,
    translationFileUrl,
    translationCloudinaryId,
    backgroundInfo,
    verificationDocUrl,
    verificationCloudinaryId,
    ethicsAgreed: true,
    status: 'pending'
  });

  await dbConnect();

  await saveWithHistory(submission);
  console.log('✅ Submission saved:', submission._id);

  return {
    message: 'Submission created successfully',
    submission: {
      id: submission._id,
      title: submission.title,
      status: submission.status
    }
  };
}

export async function listMySubmissions(input) {
  await dbConnect();

  // Fetch all user's submissions
  const submissions = await Submission.find({ userId: input.userId })
    .sort({ createdAt: -1 })
    .select('-__v');

  const submissionsWithStatus = await Promise.all(submissions.map(submissionView));

  return submissionsWithStatus;
}

export async function getMyStats(input) {
  await dbConnect();

  const userObjectId = new mongoose.Types.ObjectId(input.userId);

  const [
    totalSubmissions,
    approvedSubmissions,
    pendingSubmissions,
    rejectedSubmissions,
    pendingAmendments,
    approvedAmendments,
    rejectedAmendments,
    engagement
  ] = await Promise.all([
    Submission.countDocuments({ userId: input.userId }),
    Submission.countDocuments({ userId: input.userId, status: 'approved' }),
    Submission.countDocuments({ userId: input.userId, status: 'pending' }),
    Submission.countDocuments({ userId: input.userId, status: 'rejected' }),
    AmendmentRequest.countDocuments({ userId: input.userId, status: 'pending' }),
    AmendmentRequest.countDocuments({ userId: input.userId, status: 'approved' }),
    AmendmentRequest.countDocuments({ userId: input.userId, status: 'rejected' }),
    ApprovedContent.aggregate([
      { $match: { userId: userObjectId } },
      { $group: { _id: null, totalViews: { $sum: '$views' }, totalDownloads: { $sum: '$downloads' } } }
    ])
  ]);

  return {
    totalSubmissions,
    approvedSubmissions,
    pendingSubmissions,
    rejectedSubmissions,
    totalViews: engagement[0]?.totalViews || 0,
    totalDownloads: engagement[0]?.totalDownloads || 0,
    pendingAmendments,
    approvedAmendments,
    rejectedAmendments
  };
}

export async function getSubmission(input) {
  await dbConnect();

  const submission = await Submission.findOne({
    _id: input.id,
    userId: input.userId
  });

  if (!submission) {
    throw new ServiceError(404, { errors: [{ msg: 'Submission not found' }] });
  }

  return await submissionView(submission);
}

export async function updateSubmission(input) {
  console.log('📝 Update submission request from user:', input.userId);
  console.log('Submission ID:', input.id);

  await dbConnect();

  const existingSubmission = await Submission.findOne({
    _id: input.id,
    userId: input.userId
  });

  if (!existingSubmission) {
    throw new ServiceError(404, { errors: [{ msg: 'Submission not found' }] });
  }

  if (existingSubmission.status === 'approved') {
    throw new ServiceError(409, { errors: [{ msg: 'Use an amendment request to edit published content' }] });
  }
  if (await AmendmentRequest.exists({ submissionId: existingSubmission._id, status: 'pending' })) {
    throw new ServiceError(409, { errors: [{ msg: 'Cancel or review the pending amendment before editing this submission' }] });
  }

  // Track what changed
  const changes = [];

  const {
    country, stateRegion, tribe, clan, village, culturalDomain, title,
    description, keywords, language, dateOfRecording, culturalSignificance,
    contentFileType,
    consentFileType, consentType, consentNames, consentDate,
    permissionType, consentDuration, digitalSignature,
    accessTier, contentWarnings, warningOtherText,
    backgroundInfo,
    changesSummary // User can provide summary of changes
  } = input.data;

  // Store original data for rollback
  const originalData = contentSnapshot(existingSubmission);

  const wasApproved = existingSubmission.status === 'approved';

  if (wasApproved) {
    existingSubmission.previousVersion = originalData;
    existingSubmission.previousVersionDate = new Date();
    existingSubmission.isResubmission = true;
    existingSubmission.resubmissionCount = (existingSubmission.resubmissionCount || 0) + 1;
    existingSubmission.lastResubmissionDate = new Date();

    if (!existingSubmission.originalSubmissionDate) {
      existingSubmission.originalSubmissionDate = existingSubmission.createdAt;
    }
  }

  // Track changes for admin review
  if (title && title !== existingSubmission.title) {
    changes.push(`Title changed from "${existingSubmission.title}" to "${title}"`);
  }
  if (description && description !== existingSubmission.description) {
    changes.push('Description updated');
  }
  if (input.files?.contentFile?.[0]) {
    changes.push('Content file replaced');
  }
  if (input.files?.consentFile?.[0]) {
    changes.push('Consent file replaced');
  }

  // Update fields
  if (country) existingSubmission.country = country;
  if (stateRegion) existingSubmission.stateRegion = stateRegion;
  if (tribe) existingSubmission.tribe = tribe;
  if (clan !== undefined) existingSubmission.clan = clan;
  if (village) existingSubmission.village = village;
  if (culturalDomain) {
    if (culturalDomain !== existingSubmission.culturalDomain) await masterData.assertKnown('culturalDomain', culturalDomain, 'cultural domain');
    existingSubmission.culturalDomain = culturalDomain;
  }
  if (title) existingSubmission.title = title;
  if (description) existingSubmission.description = description;
  if (keywords) existingSubmission.keywords = typeof keywords === 'string' ? keywords.split(',').map(k => k.trim()).filter(Boolean) : keywords;
  if (language) existingSubmission.language = language;
  if (dateOfRecording) existingSubmission.dateOfRecording = dateOfRecording;
  if (culturalSignificance) existingSubmission.culturalSignificance = culturalSignificance;
  if (contentFileType) existingSubmission.contentFileType = contentFileType;
  if (accessTier) existingSubmission.accessTier = accessTier;
  if (contentWarnings) {
    const warnings = typeof contentWarnings === 'string' ? parseJsonField(contentWarnings, "contentWarnings") : contentWarnings;
    await masterData.assertAllKnown('contentWarning', warnings, 'content warning', existingSubmission.contentWarnings || []);
    existingSubmission.contentWarnings = warnings;
  }
  if (warningOtherText) existingSubmission.warningOtherText = warningOtherText;
  if (backgroundInfo) existingSubmission.backgroundInfo = backgroundInfo;

  // Upload new files if provided
  if (input.files?.contentFile?.[0]) {
    const file = input.files.contentFile[0];
    const contentResult = await uploadToCloudinary(
      file.buffer,
      `submissions/${input.userId}/content`,
      file.originalname, input.userId, file.mimetype
    );
    existingSubmission.contentUrl = contentResult.secure_url;
    existingSubmission.contentCloudinaryId = contentResult.public_id;
  }

  if (input.files?.consentFile?.[0]) {
    const file = input.files.consentFile[0];
    const consentResult = await uploadToCloudinary(
      file.buffer,
      `submissions/${input.userId}/consent`,
      file.originalname, input.userId, file.mimetype
    );
    existingSubmission.consent.fileUrl = consentResult.secure_url;
    existingSubmission.consent.fileCloudinaryId = consentResult.public_id;
  }

  if (consentFileType) existingSubmission.consent.fileType = consentFileType;
  if (consentType) existingSubmission.consent.consentType = consentType;
  if (consentNames) existingSubmission.consent.consentNames = consentNames;
  if (consentDate) existingSubmission.consent.consentDate = consentDate;
  if (permissionType) existingSubmission.consent.permissionType = typeof permissionType === 'string' ? parseJsonField(permissionType, "permissionType") : permissionType;
  if (consentDuration) existingSubmission.consent.duration = consentDuration;
  if (digitalSignature) existingSubmission.consent.digitalSignature = digitalSignature;

  if (input.files?.translationFile?.[0]) {
    const file = input.files.translationFile[0];
    const translationResult = await uploadToCloudinary(
      file.buffer,
      `submissions/${input.userId}/translation`,
      file.originalname, input.userId, file.mimetype
    );
    existingSubmission.translationFileUrl = translationResult.secure_url;
    existingSubmission.translationCloudinaryId = translationResult.public_id;
  }

  if (input.files?.verificationDoc?.[0]) {
    const file = input.files.verificationDoc[0];
    const verificationResult = await uploadToCloudinary(
      file.buffer,
      `submissions/${input.userId}/verification`,
      file.originalname, input.userId, file.mimetype
    );
    existingSubmission.verificationDocUrl = verificationResult.secure_url;
    existingSubmission.verificationCloudinaryId = verificationResult.public_id;
  }

  // Set changes summary
  existingSubmission.changesSummary = changesSummary || changes.join('; ');

  if (wasApproved) {
    existingSubmission.status = 'pending';
    existingSubmission.statusChangeReason = 'Content updated - awaiting re-approval';
    console.log('⚠️  Status changed to pending (was approved)');
  }

  existingSubmission.updatedAt = new Date();

  await saveWithHistory(existingSubmission);
  console.log('✅ Submission updated:', existingSubmission._id);

  return {
    message: wasApproved
      ? 'Submission updated and sent for re-approval'
      : 'Submission updated successfully',
    submission: {
      id: existingSubmission._id,
      title: existingSubmission.title,
      status: existingSubmission.status,
      requiresReapproval: wasApproved,
      isResubmission: existingSubmission.isResubmission,
      changesSummary: existingSubmission.changesSummary
    }
  };
}

export async function approveSubmission(input) {
  const { approved, reason } = input.data;

  await dbConnect();

  const submission = await Submission.findById(input.id);

  if (!submission) {
    throw new ServiceError(404, { errors: [{ msg: 'Submission not found' }] });
  }

  if (typeof approved !== 'boolean') throw new ServiceError(400, { errors: [{ msg: 'approved must be a boolean' }] });
  const reviewed = await reviewSubmission(submission._id, input.userId, approved, reason);
  Object.assign(submission, reviewed.toObject());

  return {
    message: approved ? 'Submission approved' : 'Changes rejected and rolled back',
    submission: {
      id: submission._id,
      status: submission.status,
      reason: submission.statusChangeReason
    }
  };
}

export async function getHistory(input) {
  await dbConnect();

  // Find the submission
  const submission = await Submission.findOne({
    _id: input.id,
    userId: input.userId
  });

  if (!submission) {
    throw new ServiceError(404, { errors: [{ msg: 'Submission not found' }] });
  }

  // Get all amendment requests for this submission (approved, rejected, pending)
  const amendments = await AmendmentRequest.find({
    submissionId: submission._id
  })
    .sort({ versionNumber: -1 }) // Latest first
    .populate('reviewedBy', 'name email')
    .populate('userId', 'name email');

  const amendmentsWithDetails = await attachUserDetails(amendments, 'userId', ['avatar']);

  // Build version history
  const versionHistory = [];

  // Add each amendment as a version entry
  amendmentsWithDetails.forEach(amendment => {
    const versionEntry = {
      version: amendment.versionNumber,
      status: amendment.status,
      changesSummary: amendment.changesSummary,
      changedFieldsCount: amendment.changedFields.length,
      changedFields: amendment.changedFields.map(field => ({
        field: field.fieldName,
        type: field.changeType,
        oldValue: field.oldValue,
        newValue: field.newValue
      })),
      requestedBy: amendment.userId,
      requestedAt: amendment.requestedAt,
      reviewedBy: amendment.reviewedBy || null,
      reviewedAt: amendment.reviewedAt || null,
      reviewNotes: amendment.reviewNotes || null,
      rejectionReason: amendment.rejectionReason || null
    };

    versionHistory.push(versionEntry);
  });

  // Add initial version (v1)
  versionHistory.push({
    version: 1,
    status: submission.status === 'pending' && amendments.length === 0 ? 'pending' : 'approved',
    changesSummary: 'Initial submission',
    changedFieldsCount: 0,
    changedFields: [],
    requestedBy: {
      _id: submission.userId,
      name: 'Original Submitter'
    },
    requestedAt: submission.originalSubmissionDate || submission.createdAt,
    reviewedBy: submission.reviewedBy || null,
    reviewedAt: submission.approvedAt || null,
    reviewNotes: submission.statusChangeReason || null
  });

  // Sort by version (descending)
  versionHistory.sort((a, b) => b.version - a.version);

  // Calculate current version
  const approvedAmendments = amendments.filter(a => a.status === 'approved');
  const currentVersion = approvedAmendments.length > 0
    ? Math.max(...approvedAmendments.map(a => a.versionNumber))
    : 1;

  return {
    submissionId: submission._id,
    title: submission.title,
    currentVersion,
    totalVersions: versionHistory.length,
    history: versionHistory
  };
}

export async function getVersion(input) {
  await dbConnect();

  const submission = await Submission.findOne({
    _id: input.id,
    userId: input.userId
  });

  if (!submission) {
    throw new ServiceError(404, { errors: [{ msg: 'Submission not found' }] });
  }

  const versionNumber = parseInt(input.versionNumber);

  // Version 1 = original submission
  if (versionNumber === 1) {
    return {
      version: 1,
      data: submission.toObject(),
      isOriginal: true
    };
  }

  // Find the amendment for this version
  const amendment = await AmendmentRequest.findOne({
    submissionId: submission._id,
    versionNumber: versionNumber
  });

  if (!amendment) {
    throw new ServiceError(404, { errors: [{ msg: 'Version not found' }] });
  }

  // If approved, get data from ApprovedContent
  if (amendment.status === 'approved') {
    const ApprovedContent = (await import('../models/ApprovedContent.js')).default;
    const approvedContent = await ApprovedContent.findOne({
      submissionId: submission._id
    });

    if (approvedContent && approvedContent.currentVersion === versionNumber) {
      return {
        version: versionNumber,
        data: approvedContent.toObject(),
        status: 'approved',
        changesSummary: amendment.changesSummary,
        reviewedAt: amendment.reviewedAt
      };
    }
  }

  // Return proposed changes for pending/rejected
  return {
    version: versionNumber,
    data: amendment.proposedChanges,
    status: amendment.status,
    changesSummary: amendment.changesSummary,
    changedFields: amendment.changedFields,
    requestedAt: amendment.requestedAt,
    reviewedAt: amendment.reviewedAt,
    reviewNotes: amendment.reviewNotes
  };
}
