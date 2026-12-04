import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 100 },
    email: { type: String, required: true, maxlength: 254 },
    subject: { type: String, required: true, maxlength: 150 },
    // A name from the enquiryType master list, when the visitor picked one.
    enquiryType: { type: String, maxlength: 120, default: "" },
    message: { type: String, required: true, maxlength: 5000 },
    status: { type: String, enum: ["new", "read", "replied"], default: "new" },
  },
  { timestamps: true },
);

export default mongoose.model("ContactMessage", schema);
