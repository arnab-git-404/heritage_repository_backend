import { rateLimit } from "express-rate-limit";

export const createContactRateLimit = () => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { errors: [{ msg: "Too many messages. Please try again in 15 minutes." }] },
});

export const createOtpRateLimit = () => rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10,
  standardHeaders: "draft-7", legacyHeaders: false,
  message: { errors: [{ msg: "Too many code requests. Please try again in 15 minutes." }] },
});

export const createSmtpTestRateLimit = () => rateLimit({
  windowMs: 15 * 60 * 1000, limit: 5,
  keyGenerator: req => String(req.userId),
  standardHeaders: "draft-7", legacyHeaders: false,
  message: { errors: [{ msg: "Too many SMTP tests. Please try again in 15 minutes." }] },
});
