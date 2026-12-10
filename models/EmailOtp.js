import mongoose from 'mongoose';

// One pending sign-up code per email. MongoDB removes the record once it expires.
const emailOtpSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  sentAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});

export default mongoose.model('EmailOtp', emailOtpSchema);
