import express from "express";
import { rateLimit } from "express-rate-limit";
import ContactMessage from "../models/ContactMessage.js";
import { dbConnect } from "../utils/db.js";
import { sendMail } from "../utils/mailer.js";
import { validateContact } from "../services/contactValidation.js";

export function createContactRouter({
  model = ContactMessage,
  connect = dbConnect,
  notify = sendMail,
  recipient = () =>
    process.env.CONTACT_EMAIL ||
    process.env.SUPPORT_EMAIL ||
    process.env.SMTP_FROM,
} = {}) {
  const router = express.Router();
  router.post(
    "/",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 5,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: {
        errors: [{ msg: "Too many messages. Please try again in 15 minutes." }],
      },
    }),
    async (req, res) => {
      if (typeof req.body?.website === "string" && req.body.website.trim()) {
        return res
          .status(400)
          .json({ errors: [{ msg: "Unable to submit this message." }] });
      }
      const { fields, errors } = validateContact(req.body);
      if (errors.length) return res.status(400).json({ errors });
      try {
        await connect();
        const message = await model.create(fields);
        res
          .status(201)
          .json({
            message:
              "Your message has been received. Thank you for contacting us.",
            reference: String(message._id),
          });
        const to = recipient();
        if (to) {
          // The saved enquiry remains available even if SMTP is temporarily down.
          Promise.resolve()
            .then(() =>
              notify({
                to,
                replyTo: fields.email,
                subject: `Website enquiry: ${fields.subject}`,
                text: `From: ${fields.name} <${fields.email}>\nReference: ${message._id}\n\n${fields.message}`,
              }),
            )
            .catch((error) =>
              console.error("Contact notification failed:", error.message),
            );
        }
      } catch (error) {
        console.error("Contact enquiry could not be saved:", error.message);
        res
          .status(503)
          .json({
            errors: [
              {
                msg: "We could not receive your message. Please try again or contact us by email.",
              },
            ],
          });
      }
    },
  );
  return router;
}

export default createContactRouter();
