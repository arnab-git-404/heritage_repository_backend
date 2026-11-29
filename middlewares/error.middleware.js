import multer from "multer";
import ServiceError from "../utils/ServiceError.js";

export default function errorMiddleware(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.type === "entity.parse.failed") res.locals.activityUnparsedBody = true;
  if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
  if (error instanceof multer.MulterError || error.message === "File type not allowed") {
    const tooLarge = error.code === "LIMIT_FILE_SIZE";
    return res.status(tooLarge ? 413 : 400).json({ errors: [{ msg: tooLarge ? "File is too large." : error.message }] });
  }
  const statusCode = error.statusCode || 500;
  return res.status(statusCode).json({
    status: error.status,
    message: error.message || "Internal Server Error",
    ...(process.env.NODE_ENV === "development" ? { stack: error.stack } : {}),
  });
}
