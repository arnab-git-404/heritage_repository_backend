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
  // Optional; whether it is a known type is checked against the master list by the controller.
  const enquiryType = typeof body?.enquiryType === "string" ? body.enquiryType.trim() : "";
  if (enquiryType.length > 120 || /[\r\n\0]/.test(enquiryType))
    errors.push({ field: "enquiryType", msg: "Choose a type of enquiry from the list." });
  fields.enquiryType = enquiryType;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email))
    errors.push({ field: "email", msg: "Enter a valid email address." });
  return { fields, errors };
}
