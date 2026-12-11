import multer from "multer";

const storage = multer.memoryStorage();
export const avatarUpload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });
export const logoUpload = multer({ storage, limits: { fileSize: 1024 * 1024, files: 1 } });
export const contentUpload = multer({ storage, limits: { fileSize: 200 * 1024 * 1024, files: 5 } });
export const mediaUpload = multer({
  storage,
  limits: { fileSize: 200 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    const allowed = ["image/jpeg", "image/png", "image/gif", "application/pdf",
      "video/mp4", "video/quicktime", "audio/mpeg", "audio/wav"];
    if (!allowed.includes(file.mimetype)) return callback(new Error("File type not allowed"), false);
    callback(null, true);
  },
});
