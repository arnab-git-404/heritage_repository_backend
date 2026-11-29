import { rateLimit } from "express-rate-limit";

export const createContactRateLimit = () => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { errors: [{ msg: "Too many messages. Please try again in 15 minutes." }] },
});
