import cloudinary from "../config/cloudinary.js";
import ContentUpdate from '../models/ContentUpdate.js';
import Submission from '../models/Submission.js';
import ApprovedContent from '../models/ApprovedContent.js';
import { dbConnect } from '../utils/db.js';
import ServiceError from "../utils/ServiceError.js";

async function uploadToCloudinary(buffer, folder = 'updates', originalFilename = '') {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'auto',
        public_id: `${Date.now()}_${originalFilename}`,
      },
      (error, result) => {
        if (error) reject(error);
        else resolve(result);
      }
    );
    uploadStream.end(buffer);
  });
}

function getChangedFields(oldData, newData) {
  const changes = [];
  const fieldsToCheck = [
    'title', 'description', 'tribe', 'village', 'culturalDomain',
    'language', 'culturalSignificance', 'accessTier', 'backgroundInfo'
  ];

  fieldsToCheck.forEach(field => {
    if (newData[field] && oldData[field] !== newData[field]) {
      changes.push({
        fieldName: field,
        oldValue: oldData[field],
        newValue: newData[field]
      });
    }
  });

  return changes;
}

export async function createUpdate(input) {
  console.log('📝 Content update request from user:', input.userId);

  const { submissionId, changesSummary } = input.data;

  if (!submissionId || !changesSummary) {
    throw new ServiceError(400, {
      errors: [{ msg: 'Submission ID and changes summary required' }]
    });
  }

  await dbConnect();

  // Find original approved submission
  const originalSubmission = await Submission.findOne({
    _id: submissionId,
    userId: input.userId,
    status: 'approved'
  });

  if (!originalSubmission) {
    throw new ServiceError(404, {
      errors: [{ msg: 'Approved submission not found or you do not have permission' }]
    });
  }

  // Find approved content
  const approvedContent = await ApprovedContent.findOne({
    submissionId: originalSubmission._id
  });

  if (!approvedContent) {
    throw new ServiceError(404, {
      errors: [{ msg: 'Approved content not found' }]
    });
  }

  // Prepare previous data (backup)
  const previousData = {
    country: approvedContent.country,
    stateRegion: approvedContent.stateRegion,
    tribe: approvedContent.tribe,
    village: approvedContent.village,
    culturalDomain: approvedContent.culturalDomain,
    title: approvedContent.title,
    description: approvedContent.description,
    keywords: approvedContent.keywords,
    language: approvedContent.language,
    dateOfRecording: approvedContent.dateOfRecording,
    culturalSignificance: approvedContent.culturalSignificance,
    contentFileType: approvedContent.contentFileType,
    contentUrl: approvedContent.contentUrl,
    contentCloudinaryId: approvedContent.contentCloudinaryId,
    consent: approvedContent.consent,
    accessTier: approvedContent.accessTier,
    contentWarnings: approvedContent.contentWarnings,
    warningOtherText: approvedContent.warningOtherText,
    translationFileUrl: approvedContent.translationFileUrl,
    translationCloudinaryId: approvedContent.translationCloudinaryId,
    backgroundInfo: approvedContent.backgroundInfo,
    verificationDocUrl: approvedContent.verificationDocUrl,
    verificationCloudinaryId: approvedContent.verificationCloudinaryId
  };

  // Prepare proposed changes
  const {
    country, stateRegion, tribe, village, culturalDomain, title,
    description, keywords, language, dateOfRecording, culturalSignificance,
    contentFileType,
    consentFileType, consentType, consentNames, consentDate,
    permissionType, consentDuration, digitalSignature,
    accessTier, contentWarnings, warningOtherText,
    backgroundInfo
  } = input.data;

  const proposedChanges = {
    country: country || approvedContent.country,
    stateRegion: stateRegion || approvedContent.stateRegion,
    tribe: tribe || approvedContent.tribe,
    village: village || approvedContent.village,
    culturalDomain: culturalDomain || approvedContent.culturalDomain,
    title: title || approvedContent.title,
    description: description || approvedContent.description,
    keywords: keywords ? (typeof keywords === 'string' ? keywords.split(',').map(k => k.trim()) : keywords) : approvedContent.keywords,
    language: language || approvedContent.language,
    dateOfRecording: dateOfRecording || approvedContent.dateOfRecording,
    culturalSignificance: culturalSignificance || approvedContent.culturalSignificance,
    contentFileType: contentFileType || approvedContent.contentFileType,
    contentUrl: approvedContent.contentUrl,
    contentCloudinaryId: approvedContent.contentCloudinaryId,
    accessTier: accessTier || approvedContent.accessTier,
    contentWarnings: contentWarnings ? (typeof contentWarnings === 'string' ? JSON.parse(contentWarnings) : contentWarnings) : approvedContent.contentWarnings,
    warningOtherText: warningOtherText || approvedContent.warningOtherText,
    backgroundInfo: backgroundInfo || approvedContent.backgroundInfo,
    consent: { ...approvedContent.consent },
    translationFileUrl: approvedContent.translationFileUrl,
    translationCloudinaryId: approvedContent.translationCloudinaryId,
    verificationDocUrl: approvedContent.verificationDocUrl,
    verificationCloudinaryId: approvedContent.verificationCloudinaryId
  };

  // Upload new files if provided
  if (input.files?.contentFile?.[0]) {
    const file = input.files.contentFile[0];
    const contentResult = await uploadToCloudinary(
      file.buffer,
      `updates/${input.userId}/content`,
      file.originalname
    );
    proposedChanges.contentUrl = contentResult.secure_url;
    proposedChanges.contentCloudinaryId = contentResult.public_id;
  }

  if (input.files?.consentFile?.[0]) {
    const file = input.files.consentFile[0];
    const consentResult = await uploadToCloudinary(
      file.buffer,
      `updates/${input.userId}/consent`,
      file.originalname
    );
    proposedChanges.consent.fileUrl = consentResult.secure_url;
  }

  if (input.files?.translationFile?.[0]) {
    const file = input.files.translationFile[0];
    const translationResult = await uploadToCloudinary(
      file.buffer,
      `updates/${input.userId}/translation`,
      file.originalname
    );
    proposedChanges.translationFileUrl = translationResult.secure_url;
    proposedChanges.translationCloudinaryId = translationResult.public_id;
  }

  if (input.files?.verificationDoc?.[0]) {
    const file = input.files.verificationDoc[0];
    const verificationResult = await uploadToCloudinary(
      file.buffer,
      `updates/${input.userId}/verification`,
      file.originalname
    );
    proposedChanges.verificationDocUrl = verificationResult.secure_url;
    proposedChanges.verificationCloudinaryId = verificationResult.public_id;
  }

  // Update consent fields
  if (consentFileType) proposedChanges.consent.fileType = consentFileType;
  if (consentType) proposedChanges.consent.consentType = consentType;
  if (consentNames) proposedChanges.consent.consentNames = consentNames;
  if (consentDate) proposedChanges.consent.consentDate = consentDate;
  if (permissionType) proposedChanges.consent.permissionType = typeof permissionType === 'string' ? JSON.parse(permissionType) : permissionType;
  if (consentDuration) proposedChanges.consent.duration = consentDuration;
  if (digitalSignature) proposedChanges.consent.digitalSignature = digitalSignature;

  // Track changed fields
  const changedFields = getChangedFields(previousData, proposedChanges);

  // Create update request
  const contentUpdate = new ContentUpdate({
    originalSubmissionId: originalSubmission._id,
    approvedContentId: approvedContent._id,
    userId: input.userId,
    changesSummary,
    changedFields,
    proposedChanges,
    previousData,
    status: 'pending'
  });

  await contentUpdate.save();

  console.log('✅ Content update request created:', contentUpdate._id);

  return {
    message: 'Update request submitted successfully and is pending admin approval',
    updateRequest: {
      id: contentUpdate._id,
      status: contentUpdate.status,
      changesSummary: contentUpdate.changesSummary,
      changedFields: contentUpdate.changedFields
    }
  };
}

export async function listMyUpdates(input) {
  await dbConnect();

  const updates = await ContentUpdate.find({ userId: input.userId })
    .populate('originalSubmissionId', 'title')
    .sort({ requestedAt: -1 });

  return updates;
}

export async function getUpdate(input) {
  await dbConnect();

  const update = await ContentUpdate.findOne({
    _id: input.id,
    userId: input.userId
  })
    .populate('originalSubmissionId')
    .populate('approvedContentId');

  if (!update) {
    throw new ServiceError(404, {
      errors: [{ msg: 'Update request not found' }]
    });
  }

  return update;
}
