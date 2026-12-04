

import mongoose from 'mongoose';
import { masterIdPaths } from './shared/content.js';

const approvedContentSchema = new mongoose.Schema({
  ...masterIdPaths(),
  revisionId: { type: mongoose.Schema.Types.ObjectId, ref: 'SubmissionRevision' },
  ethicsAgreed: Boolean,
  // Reference to original submission
  submissionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Submission',
    required: true
  },
  
  // User who uploaded
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

// VERSION TRACKING
  currentVersion: {
    type: Number,
    default: 1
  },
  
  totalAmendments: {
    type: Number,
    default: 0
  },
  
  lastAmendmentDate: Date,

  // All fields from submission (copied on approval)
  country: { type: String, required: true },
  stateRegion: { type: String, required: true },
  tribe: { type: String, required: true },
  clan: String,
  village: String,
  culturalDomain: { type: String, required: true },
  title: { type: String, required: true },
  description: { type: String, required: true },
  keywords: [String],
  language: { type: String, required: true },
  dateOfRecording: Date,
  culturalSignificance: String,
  
  contentFileType: { type: String, required: true },
  contentUrl: { type: String, required: true },
  contentCloudinaryId: String,
  
  consent: {
    fileType: String,
    fileUrl: String,
    fileCloudinaryId: String,
    consentType: String,
    consentNames: String,
    consentDate: Date,
    permissionType: [String],
    duration: String,
    digitalSignature: String
  },
  
  accessTier: { type: String, required: true },
  contentWarnings: [String],
  warningOtherText: String,
  
  translationFileUrl: String,
  translationCloudinaryId: String,
  backgroundInfo: String,
  verificationDocUrl: String,
  verificationCloudinaryId: String,

  // Approval metadata
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  approvedAt: {
    type: Date,
    default: Date.now
  },

  // Stats
  views: {
    type: Number,
    default: 0
  },
  downloads: {
    type: Number,
    default: 0
  },

  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  optimisticConcurrency: true
});

export default mongoose.model('ApprovedContent', approvedContentSchema);
