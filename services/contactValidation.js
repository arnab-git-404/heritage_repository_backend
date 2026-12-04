export function validateContact(body) {
  const fields = {};
  const errors = [];
  for (const [field, minimum, maximum] of [
    ["name", 2, 100],
    ["email", 3, 254],
    ["subject", 3, 150],
    ["message", 10, 5000],
  ]) {
    const value = typeof body?.[field] === "string" ? body[field].trim() : "";
    if (
      value.length < minimum ||
      value.length > maximum ||
      (field !== "message" && /[\r\n\0]/.test(value)) ||
      value.includes("\0")
    ) {
      errors.push({
        field,
        msg: `${field[0].toUpperCase() + field.slice(1)} must contain ${minimum}–${maximum} characters.`,
      });
    }
    fields[field] = value;
  }
  // Optional master id; the controller resolves it to an active enquiry type and its name.
  const enquiryTypeId = typeof body?.enquiryTypeId === "string" ? body.enquiryTypeId.trim() : "";
  if (enquiryTypeId && !/^[a-f\d]{24}$/i.test(enquiryTypeId))
    errors.push({ field: "enquiryTypeId", msg: "Choose a type of enquiry from the list." });
  fields.enquiryTypeId = enquiryTypeId || null;
  fields.enquiryType = "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email))
    errors.push({ field: "email", msg: "Enter a valid email address." });
  return { fields, errors };
}
