import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { recordActivity } from "../services/activityLog.service.js";
import { HTTP_METHODS } from "../models/ActivityLog.js";
import {
  activityAction,
  clientDetails,
  safeRequestHeaders,
  sanitizeActivityData,
} from "../services/activityLogCapture.js";

export function activityLog(req, res, next) {
  if (!HTTP_METHODS.includes(req.method)) return next();
  const requestId = randomUUID();
  const startedAt = new Date();
  const start = process.hrtime.bigint();
  const method = req.method.slice(0, 20);
  // Do not retain query strings: password-reset tokens and search inputs may be private.
  const path = req.originalUrl.split("?")[0].slice(0, 1024);
  const client = clientDetails(req);
  const requestHeaders = sanitizeActivityData(
    safeRequestHeaders(req.headers, client),
  );
  const queryParams = sanitizeActivityData(req.query);
  let responseBody = {
    data: "[Not captured: non-JSON response]",
    truncated: false,
  };
  const originalJson = res.json;
  if (originalJson)
    res.json = function (body) {
      responseBody = sanitizeActivityData(
        /^\/api\/admin\/activity-logs(?:\/|$)/i.test(path)
          ? "[Not captured: activity log response]"
          : res.locals?.activityUnparsedBody
            ? "[Not captured: malformed request]"
            : body,
      );
      return originalJson.call(this, body);
    };
  let recorded = false;
  res.setHeader("X-Request-Id", requestId);

  function save(aborted) {
    if (recorded) return;
    recorded = true;
    let actorId = req.userId;
    // Public endpoints can also be called with a valid signed-in user's token.
    if (
      !actorId &&
      req.headers.authorization?.startsWith("Bearer ") &&
      process.env.JWT_SECRET
    ) {
      try {
        actorId = jwt.verify(
          req.headers.authorization.slice(7),
          process.env.JWT_SECRET,
        )?.user?.id;
      } catch {
        /* An invalid token is never treated as an authenticated actor. */
      }
    }
    if (!mongoose.isObjectIdOrHexString(actorId)) actorId = null;
    const statusCode = aborted ? 499 : res.statusCode;
    const requestBody = sanitizeActivityData(
      /^multipart\//i.test(req.headers["content-type"] || "")
        ? "[Not captured: multipart form data]"
        : req.body,
    );
    void recordActivity({
      requestId,
      method,
      path,
      actorId,
      actorType: actorId ? "user" : "anonymous",
      actorIdentifier: actorId ? String(actorId) : "",
      action: activityAction(method, path, req.body),
      ...client,
      requestBody: requestBody.data,
      queryParams: queryParams.data,
      requestHeaders: requestHeaders.data,
      responseBody: responseBody.data,
      captureTruncated: {
        requestBody: requestBody.truncated,
        queryParams: queryParams.truncated,
        requestHeaders: requestHeaders.truncated,
        responseBody: responseBody.truncated,
      },
      startedAt,
      statusCode,
      outcome: aborted
        ? "aborted"
        : statusCode >= 500
          ? "server_error"
          : statusCode >= 400
            ? "client_error"
            : "success",
      durationMs:
        Math.round((Number(process.hrtime.bigint() - start) / 1e6) * 100) / 100,
    });
  }

  res.once("finish", () => save(false));
  res.once("close", () => save(!res.writableFinished));
  next();
}
