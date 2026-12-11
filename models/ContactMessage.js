import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 100 },
    email: { type: String, required: true, maxlength: 254 },
    subject: { type: String, required: true, maxlength: 150 },
    // The enquiryType master entry the visitor picked, and its name (kept in step on rename).
    enquiryTypeId: { type: mongoose.Schema.Types.ObjectId, ref: "MasterData", default: null },
    enquiryType: { type: String, maxlength: 120, default: "" },
    message: { type: String, required: true, maxlength: 5000 },
    status: { type: String, enum: ["new", "read", "replied"], default: "new" },
  },
  { timestamps: true },
);

export default mongoose.model("ContactMessage", schema);
