import { saveAmendmentWithHistory, cancelAmendment } from './contentHistory.js';
import { contentSnapshot } from '../models/shared/content.js';
import AmendmentRequest from '../models/AmendmentRequest.js';
import Submission from '../models/Submission.js';
import ApprovedContent from '../models/ApprovedContent.js';
import { dbConnect } from '../utils/db.js';
import { uploadContentFile as uploadToCloudinary } from "./storage.service.js";
import { parseJsonField } from "../utils/sanitize.js";
import ServiceError from "../utils/ServiceError.js";
import masterData from "./masterData.service.js";

function getChangeType(value) {
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'object' && value !== null) return 'object';
  if (typeof value === 'string' && (value.includes('cloudinary') || value.includes('http'))) return 'file';
  return 'text';
}

function getChangedFields(oldData, newData, requestBody) {
  const changes = [];
  const fieldsToCheck = [
    'country', 'stateRegion', 'tribe', 'clan', 'village', 'culturalDomain',
    'title', 'description', 'keywords', 'language', 'dateOfRecording',
    'culturalSignificance', 'contentFileType', 'accessTier',
    'contentWarnings', 'warningOtherText', 'backgroundInfo'
  ];

  fieldsToCheck.forEach(field => {
    if (requestBody[field] !== undefined) {
      const newValue = newData[field];
      const oldValue = oldData[field];

      const oldStr = JSON.stringify(oldValue);
      const newStr = JSON.stringify(newValue);

      if (oldStr !== newStr) {
        changes.push({
          fieldName: field,
          oldValue: oldValue,
          newValue: newValue,
          changeType: getChangeType(newValue)
        });
      }
    }
  });

  // Check file changes
  if (newData.contentCloudinaryId !== oldData.contentCloudinaryId) {
    changes.push({
      fieldName: 'contentFile',
      oldValue: oldData.contentUrl,
      newValue: newData.contentUrl,
      changeType: 'file'
    });
  }

  if (newData.translationCloudinaryId !== oldData.translationCloudinaryId) {
    changes.push({
      fieldName: 'translationFile',
      oldValue: oldData.translationFileUrl,
      newValue: newData.translationFileUrl,
      changeType: 'file'
    });
  }

  if (newData.verificationCloudinaryId !== oldData.verificationCloudinaryId) {
    changes.push({
      fieldName: 'verificationDoc',
      oldValue: oldData.verificationDocUrl,
      newValue: newData.verificationDocUrl,
      changeType: 'file'
    });
  }

  // Check consent changes
  const oldConsent = JSON.stringify(oldData.consent);
  const newConsent = JSON.stringify(newData.consent);
  if (oldConsent !== newConsent) {
    changes.push({
      fieldName: 'consent',
      oldValue: oldData.consent,
      newValue: newData.consent,
      changeType: 'object'
    });
  }

  return changes;
}

export async function createAmendment(input) {
  console.log('📝 Amendment request from user:', input.userId);

  const { submissionId, changesSummary } = input.data;

  if (!submissionId || !changesSummary) {
    throw new ServiceError(400, {
      errors: [{ msg: 'Submission ID and changes summary are required' }]
    });
  }

  await dbConnect();

  // Find submission (can be in pending or approved state)
  const submission = await Submission.findOne({
    _id: submissionId,
    userId: input.userId
  });

  if (!submission) {
    throw new ServiceError(404, {
      errors: [{ msg: 'Submission not found or you do not have permission' }]
    });
  }

  let approvedContent = null;
  let currentVersionNumber = 0;
  let sourceData = null;

  // Case 1: Submission is APPROVED - editing approved content
  if (submission.status === 'approved') {
    approvedContent = await ApprovedContent.findOne({
      submissionId: submission._id
    });

    if (!approvedContent) {
      throw new ServiceError(404, {
        errors: [{ msg: 'Approved content not found' }]
      });
    }

    currentVersionNumber = approvedContent.currentVersion || 1;
    sourceData = approvedContent;

    console.log(`✅ Amending approved content - Current version: v${currentVersionNumber}`);
  }
  // Case 2: Submission is PENDING - editing pending submission
  else if (submission.status === 'pending') {
    currentVersionNumber = submission.resubmissionCount || 0;
    sourceData = submission;

    console.log(`✅ Editing pending submission - Current edit count: ${currentVersionNumber}`);
  }
  else {
    throw new ServiceError(400, {
      errors: [{ msg: 'Cannot amend rejected submissions' }]
    });
  }

  // Check for existing pending amendment
  const existingAmendment = await AmendmentRequest.findOne({
    submissionId: submission._id,
    status: 'pending'
  });

  if (existingAmendment) {
    throw new ServiceError(400, {
      errors: [{ msg: 'You already have a pending amendment request. Please wait for review or cancel it first.' }]
    });
  }

  // Create snapshot of current data
  const currentSnapshot = contentSnapshot(sourceData);

  console.log('💾 Current version snapshot created');

  // Merge with new changes
  const proposedChanges = structuredClone(currentSnapshot);

  const {
    country, stateRegion, tribe, clan, village, culturalDomain, title,
    description, keywords, language, dateOfRecording, culturalSignificance,
    contentFileType,
    consentFileType, consentType, consentNames, consentDate,
    permissionType, consentDuration, digitalSignature,
    accessTier, contentWarnings, warningOtherText,
    backgroundInfo
  } = input.data;

  // Apply changes
  if (country !== undefined) proposedChanges.country = country;
  if (stateRegion !== undefined) proposedChanges.stateRegion = stateRegion;
  if (tribe !== undefined) proposedChanges.tribe = tribe;
  if (clan !== undefined) proposedChanges.clan = clan;
  if (village !== undefined) proposedChanges.village = village;
  if (culturalDomain !== undefined) {
    if (culturalDomain !== currentSnapshot.culturalDomain) await masterData.assertKnown('culturalDomain', culturalDomain, 'cultural domain');
    proposedChanges.culturalDomain = culturalDomain;
  }
  if (title !== undefined) proposedChanges.title = title;
  if (description !== undefined) proposedChanges.description = description;

  if (keywords !== undefined) {
    proposedChanges.keywords = typeof keywords === 'string'
      ? keywords.split(',').map(k => k.trim()).filter(Boolean)
      : keywords;
  }

  if (language !== undefined) proposedChanges.language = language;
  if (dateOfRecording !== undefined) proposedChanges.dateOfRecording = dateOfRecording;
  if (culturalSignificance !== undefined) proposedChanges.culturalSignificance = culturalSignificance;
  if (contentFileType !== undefined) proposedChanges.contentFileType = contentFileType;
  if (accessTier !== undefined) proposedChanges.accessTier = accessTier;

  if (contentWarnings !== undefined) {
    const warnings = typeof contentWarnings === 'string'
      ? parseJsonField(contentWarnings, "contentWarnings")
      : contentWarnings;
    await masterData.assertAllKnown('contentWarning', warnings, 'content warning', currentSnapshot.contentWarnings || []);
    proposedChanges.contentWarnings = warnings;
  }

  if (warningOtherText !== undefined) proposedChanges.warningOtherText = warningOtherText;
  if (backgroundInfo !== undefined) proposedChanges.backgroundInfo = backgroundInfo;

  // Handle file uploads
  if (input.files?.contentFile?.[0]) {
    console.log('⬆️  Uploading new content file...');
    const file = input.files.contentFile[0];
    const contentResult = await uploadToCloudinary(
      file.buffer,
      `amendments/${input.userId}/content`,
      file.originalname, input.userId, file.mimetype
    );
    proposedChanges.contentUrl = contentResult.secure_url;
    proposedChanges.contentCloudinaryId = contentResult.public_id;
    console.log('✅ Content uploaded:', contentResult.secure_url);
  }

  if (input.files?.consentFile?.[0]) {
    console.log('⬆️  Uploading new consent file...');
    const file = input.files.consentFile[0];
    const consentResult = await uploadToCloudinary(
      file.buffer,
      `amendments/${input.userId}/consent`,
      file.originalname, input.userId, file.mimetype
    );
    proposedChanges.consent.fileUrl = consentResult.secure_url;
    proposedChanges.consent.fileCloudinaryId = consentResult.public_id;
    console.log('✅ Consent uploaded');
  }

  if (input.files?.translationFile?.[0]) {
    console.log('⬆️  Uploading new translation file...');
    const file = input.files.translationFile[0];
    const translationResult = await uploadToCloudinary(
      file.buffer,
      `amendments/${input.userId}/translation`,
      file.originalname, input.userId, file.mimetype
    );
    proposedChanges.translationFileUrl = translationResult.secure_url;
    proposedChanges.translationCloudinaryId = translationResult.public_id;
    console.log('✅ Translation uploaded');
  }

  if (input.files?.verificationDoc?.[0]) {
    console.log('⬆️  Uploading new verification document...');
    const file = input.files.verificationDoc[0];
    const verificationResult = await uploadToCloudinary(
      file.buffer,
      `amendments/${input.userId}/verification`,
      file.originalname, input.userId, file.mimetype
    );
    proposedChanges.verificationDocUrl = verificationResult.secure_url;
    proposedChanges.verificationCloudinaryId = verificationResult.public_id;
    console.log('✅ Verification uploaded');
  }

  // Update consent fields
  if (consentFileType !== undefined) proposedChanges.consent.fileType = consentFileType;
  if (consentType !== undefined) proposedChanges.consent.consentType = consentType;
  if (consentNames !== undefined) proposedChanges.consent.consentNames = consentNames;
  if (consentDate !== undefined) proposedChanges.consent.consentDate = consentDate;

  if (permissionType !== undefined) {
    proposedChanges.consent.permissionType = typeof permissionType === 'string'
      ? parseJsonField(permissionType, "permissionType")
      : permissionType;
  }

  if (consentDuration !== undefined) proposedChanges.consent.duration = consentDuration;
  if (digitalSignature !== undefined) proposedChanges.consent.digitalSignature = digitalSignature;

  // Track changes
  const changedFields = getChangedFields(currentSnapshot, proposedChanges, input.data);

  console.log(`🔍 Changes detected: ${changedFields.length}`);

  if (changedFields.length === 0) {
    throw new ServiceError(400, {
      errors: [{ msg: 'No changes detected. Please modify at least one field.' }]
    });
  }

  // Calculate new version number
  const latestAttempt = await AmendmentRequest.findOne({ submissionId: submission._id }).sort({ versionNumber: -1 });
  const newVersionNumber = Math.max(1, currentVersionNumber, latestAttempt?.versionNumber || 0) + 1;

  // Create amendment request
  const amendment = new AmendmentRequest({
    submissionId: submission._id,
    approvedContentId: approvedContent?._id || null,
    userId: input.userId,
    versionNumber: newVersionNumber,
    previousVersionNumber: currentVersionNumber,
    changesSummary,
    changedFields,
    proposedChanges,
    currentApprovedSnapshot: currentSnapshot,
    status: 'pending'
  });

  // Update submission resubmission count
  submission.resubmissionCount = (submission.resubmissionCount || 0) + 1;
  submission.lastResubmissionDate = new Date();
  if (!submission.originalSubmissionDate) {
    submission.originalSubmissionDate = submission.createdAt;
  }
  await saveAmendmentWithHistory(amendment, submission);

  console.log(`✅ Amendment request created - Will be v${newVersionNumber} if approved`);

  return {
    message: 'Amendment request submitted successfully',
    amendment: {
      id: amendment._id,
      currentVersion: currentVersionNumber,
      proposedVersion: newVersionNumber,
      status: amendment.status,
      changesSummary: amendment.changesSummary,
      changedFieldsCount: changedFields.length,
      changedFields: changedFields.map(c => ({
        field: c.fieldName,
        type: c.changeType
      }))
    }
  };
}

export async function listMyAmendments(input) {
  await dbConnect();

  const { status } = input.filters;
  const query = { userId: input.userId };

  if (status) {
    query.status = status;
  }

  const amendments = await AmendmentRequest.find(query)
    .populate('submissionId', 'title status')
    .populate('approvedContentId', 'title currentVersion')
    .sort({ requestedAt: -1 });

  return amendments;
}

export async function getAmendment(input) {
  await dbConnect();

  const amendment = await AmendmentRequest.findOne({
    _id: input.id,
    userId: input.userId
  })
    .populate('submissionId')
    .populate('approvedContentId')
    .populate('reviewedBy', 'name email');

  if (!amendment) {
    throw new ServiceError(404, {
      errors: [{ msg: 'Amendment request not found' }]
    });
  }

  // Prepare comparison
  const comparison = {
    current: {
      version: amendment.previousVersionNumber,
      data: amendment.currentApprovedSnapshot
    },
    proposed: {
      version: amendment.versionNumber,
      data: amendment.proposedChanges
    },
    changes: amendment.changedFields
  };

  return {
    amendment,
    comparison
  };
}

export async function deleteAmendment(input) {
  await dbConnect();

  const amendment = await AmendmentRequest.findOne({
    _id: input.id,
    userId: input.userId,
    status: 'pending'
  });

  if (!amendment) {
    throw new ServiceError(404, {
      errors: [{ msg: 'Pending amendment not found' }]
    });
  }

  // Retain the proposal and its media as part of the immutable history.
  await cancelAmendment(amendment._id, input.userId);

  console.log('✅ Amendment request cancelled');

  return { message: 'Amendment request cancelled successfully' };
}

export async function getSubmissionVersions(input) {
  await dbConnect();

  const submission = await Submission.findOne({
    _id: input.submissionId,
    userId: input.userId
  });

  if (!submission) {
    throw new ServiceError(404, {
      errors: [{ msg: 'Submission not found' }]
    });
  }

  const amendments = await AmendmentRequest.find({
    submissionId: submission._id
  })
    .sort({ versionNumber: -1 })
    .populate('reviewedBy', 'name email');

  const approvedContent = await ApprovedContent.findOne({
    submissionId: submission._id
  });

  return {
    currentVersion: approvedContent?.currentVersion || 0,
    totalAmendments: approvedContent?.totalAmendments || 0,
    versionHistory: amendments.map(a => ({
      version: a.versionNumber,
      status: a.status,
      changesSummary: a.changesSummary,
      requestedAt: a.requestedAt,
      reviewedAt: a.reviewedAt,
      reviewedBy: a.reviewedBy
    }))
  };
}
