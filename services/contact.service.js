import ContactMessage from "../models/ContactMessage.js";
import { dbConnect } from "../utils/db.js";
import { sendMail } from "../utils/mailer.js";

export function createContactService({
  model = ContactMessage,
  connect = dbConnect,
  notify = sendMail,
  recipient = () => process.env.CONTACT_EMAIL || process.env.SUPPORT_EMAIL || process.env.SMTP_FROM,
} = {}) {
  return {
    async save(fields) {
      await connect();
      return model.create(fields);
    },
    notify(message, fields) {
      const to = recipient();
      if (!to) return;
      // Notification delivery does not determine whether the saved enquiry was received.
      Promise.resolve().then(() => notify({
        to,
        replyTo: fields.email,
        subject: `Website enquiry: ${fields.subject}`,
        text: `From: ${fields.name} <${fields.email}>\nReference: ${message._id}\n\n${fields.message}`,
      })).catch(error => console.error("Contact notification failed:", error.message));
    },
  };
}
