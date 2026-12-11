import * as service from "../services/uploads.service.js";
import ServiceError from "../utils/ServiceError.js";

export async function uploadFile(req, res, next) {
  try {
    const result = await service.uploadFile({ file: req.file, userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('Upload error:', error);
    // Check for specific Cloudinary errors
    if (error.message.includes('File size too large')) {
      return res.status(413).json({
        errors: [{ msg: 'File is too large. Maximum size is 200MB.' }]
      });
    }
    if (error.message.includes('File type not allowed')) {
      return res.status(400).json({
        errors: [{ msg: 'This file type is not allowed.' }]
      });
    }

    return res.status(500).json({
      errors: [{
        msg: error.message || 'Upload failed. Please try again.'
      }]
    });
  }
}

export async function deleteFile(req, res, next) {
  try {
    const result = await service.deleteFile({ data: req.body, userId: req.userId });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
    console.error('Delete error:', error);
    return res.status(500).json({
      errors: [{
        msg: error.message || 'Failed to delete file'
      }]
    });
  }
}
