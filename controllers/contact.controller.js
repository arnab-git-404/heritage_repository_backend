import { createContactService } from "../services/contact.service.js";
import { validateContact } from "../services/contactValidation.js";

export function createContactController(dependencies) {
  const service = createContactService(dependencies);
  return async (req, res) => {
    if (typeof req.body?.website === "string" && req.body.website.trim()) {
      return res.status(400).json({ errors: [{ msg: "Unable to submit this message." }] });
    }
    const { fields, errors } = validateContact(req.body);
    if (errors.length) return res.status(400).json({ errors });
    let message;
    try { message = await service.save(fields); }
    catch (error) {
      console.error("Contact enquiry could not be saved:", error.message);
      return res.status(503).json({ errors: [{ msg: "We could not receive your message. Please try again or contact us by email." }] });
    }
    res.status(201).json({
      message: "Your message has been received. Thank you for contacting us.",
      reference: String(message._id),
    });
    service.notify(message, fields);
  };
}
