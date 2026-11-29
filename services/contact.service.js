import ContactMessage from "../models/ContactMessage.js";
import { dbConnect } from "../utils/db.js";
import { sendMail } from "../utils/mailer.js";
import { getContactRecipient } from "./settings.service.js";

export function createContactService({
  model = ContactMessage,
  connect = dbConnect,
  notify = sendMail,
  recipient = getContactRecipient,
} = {}) {
  return {
    async save(fields) {
      await connect();
      return model.create(fields);
    },
    notify(message, fields) {
      // Notification delivery does not determine whether the saved enquiry was received.
      Promise.resolve().then(recipient).then(to => to && notify({
        to,
        replyTo: fields.email,
        subject: `Website enquiry: ${fields.subject}`,
        text: `From: ${fields.name} <${fields.email}>\nReference: ${message._id}\n\n${fields.message}`,
      })).catch(error => console.error("Contact notification failed:", error.message));
    },
  };
}
