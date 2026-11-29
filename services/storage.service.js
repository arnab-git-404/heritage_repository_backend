import cloudinary from "../config/cloudinary.js";
import streamifier from "streamifier";
import { registerUpload } from "./mediaAssets.js";

// Submission and amendment uploads share provider settings and asset retention tracking.
export async function uploadContentFile(buffer, folder = "submissions", originalFilename = "", ownerId, mimeType) {
  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      folder,
      resource_type: "auto",
      type: "upload",
      access_mode: "public",
      unique_filename: true,
      transformation: [{ fetch_format: "auto" }],
    }, (error, uploaded) => {
      if (error) return reject(error);
      resolve({
        public_id: uploaded.public_id,
        secure_url: uploaded.secure_url,
        resource_type: uploaded.resource_type,
        bytes: uploaded.bytes,
      });
    });
    streamifier.createReadStream(buffer).pipe(stream);
  });
  await registerUpload(ownerId, result, {
    originalname: originalFilename, mimetype: mimeType, buffer, size: buffer.length,
  });
  return result;
}
