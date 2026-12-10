import { deleteSubmissionPreservingHistory } from './historyMaintenance.js';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import UserDetails from '../models/UserDetails.js';
import Role from '../models/Role.js';
import Submission from '../models/Submission.js';
import EmailOtp from '../models/EmailOtp.js';
import { mergeUserWithDetails } from '../utils/userDetails.js';
import { DEFAULT_ROLE } from '../constants/roles.js';
import crypto from 'crypto';
import { sendMail } from '../utils/mailer.js';
import cloudinary from "../config/cloudinary.js";
import streamifier from 'streamifier';
import { dbConnect } from '../utils/db.js';
import ServiceError from "../utils/ServiceError.js";
import { resolveProfileRefs } from "./masterRefs.js";

async function uploadAvatarToCloudinary(buffer, folder = 'avatars') {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: folder,
        resource_type: 'image',
        type: 'upload',
        access_mode: 'public',
        transformation: [
          { width: 400, height: 400, crop: 'fill', gravity: 'face' },
          { quality: 'auto' }
        ]
      },
      (error, result) => {
        if (error) reject(error);
        else resolve(result);
      }
    );
    streamifier.createReadStream(buffer).pipe(uploadStream);
  });
}

const OTP_VALID_MINUTES = 10;
const OTP_RESEND_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;

const otpEmail = (email) => email.trim().toLowerCase();
const hashOtp = (email, otp) =>
  crypto.createHmac('sha256', process.env.JWT_SECRET).update(`${email}:${otp}`).digest('hex');

export async function sendRegistrationOtp(input, notify = sendMail) {
  const email = otpEmail(input.data.email);

  if (!process.env.JWT_SECRET) {
    throw new ServiceError(500, { errors: [{ msg: 'Server misconfiguration: JWT secret not set' }] });
  }

  await dbConnect();

  if (await User.findOne({ email })) {
    throw new ServiceError(400, { errors: [{ msg: 'User already exists' }] });
  }

  const otp = String(crypto.randomInt(1000000)).padStart(6, '0');
  const now = Date.now();
  try {
    // Matches only when a resend is allowed; otherwise the upsert hits the unique email index.
    // Attempts are not reset, so resending does not buy more guesses.
    await EmailOtp.findOneAndUpdate(
      { email, sentAt: { $lte: new Date(now - OTP_RESEND_SECONDS * 1000) }, attempts: { $lt: OTP_MAX_ATTEMPTS } },
      { $set: { codeHash: hashOtp(email, otp), sentAt: new Date(now), expiresAt: new Date(now + OTP_VALID_MINUTES * 60 * 1000) } },
      { upsert: true }
    );
  } catch (err) {
    if (err.code !== 11000) throw err;
    throw new ServiceError(429, { errors: [{ msg: `Please wait before requesting another code. After ${OTP_MAX_ATTEMPTS} wrong attempts, try again in ${OTP_VALID_MINUTES} minutes.` }] });
  }

  const sent = await notify({
    to: email,
    subject: 'Your verification code',
    text: `Your verification code is ${otp}. It is valid for ${OTP_VALID_MINUTES} minutes. If you did not request it, ignore this email.`,
    html: `<p>Your verification code is <strong style="font-size:20px">${otp}</strong>.</p><p>It is valid for ${OTP_VALID_MINUTES} minutes. If you did not request it, ignore this email.</p>`
  });
  if (!sent) {
    await EmailOtp.updateOne({ email }, { sentAt: new Date(0) }); // allow an immediate retry
    throw new ServiceError(503, { errors: [{ msg: 'We could not send the verification email. Please try again later.' }] });
  }

  return { message: `A verification code was sent to ${email}. It is valid for ${OTP_VALID_MINUTES} minutes.` };
}

async function verifyRegistrationOtp(email, otp) {
  // The attempt is counted before comparing, so parallel guesses cannot exceed the limit.
  const record = await EmailOtp.findOneAndUpdate(
    { email, expiresAt: { $gt: new Date() }, attempts: { $lt: OTP_MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } }
  );
  if (!record || record.codeHash !== hashOtp(email, otp)) {
    throw new ServiceError(400, { errors: [{ msg: 'Invalid or expired verification code' }] });
  }
}

export async function register(input) {
  const { name, email, password, otp } = input.data;

  if (!process.env.JWT_SECRET) {
    throw new ServiceError(500, { errors: [{ msg: 'Server misconfiguration: JWT secret not set' }] });
  }

  await dbConnect();

  // Check if user exists
  let user = await User.findOne({ email });

  if (user) {
    throw new ServiceError(400, { errors: [{ msg: 'User already exists' }] });
  }

  const defaultRole = await Role.findOne({ name: DEFAULT_ROLE });
  if (!defaultRole) {
    console.error(`Default role "${DEFAULT_ROLE}" not found - run "npm run seed:rbac" first`);
    throw new ServiceError(500, { errors: [{ msg: 'Server misconfiguration: roles not seeded' }] });
  }

  await verifyRegistrationOtp(otpEmail(email), otp);

  // Create new user
  user = new User({
    name,
    email,
    password,
    role: defaultRole._id
  });

  // Save user to database
  await user.save();

  // Create the accompanying profile-details record
  try {
    await UserDetails.create({ user: user._id });
  } catch (detailsErr) {
    await User.findByIdAndDelete(user._id);
    throw detailsErr;
  }

  await EmailOtp.deleteOne({ email: otpEmail(email) });

  // Create JWT
  const payload = {
    user: {
      id: user.id
    }
  };

  return { token: jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '30d' }) };
}

export async function login(input) {
  const { email, password } = input.data;

  await dbConnect();

  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw new ServiceError(400, { errors: [{ msg: 'Invalid credentials' }] });
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ServiceError(400, { errors: [{ msg: 'Invalid credentials' }] });
  }

  if (!process.env.JWT_SECRET) {
    throw new ServiceError(500, { errors: [{ msg: 'Server misconfiguration: JWT secret not set' }] });
  }

  const payload = {
    user: {
      id: user.id
    }
  };

  return { token: jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '30d' }) };
}

export async function forgotPassword(input) {
  const { email } = input.data;

  await dbConnect();

  const user = await User.findOne({ email });
  if (user) {
    const resetToken = crypto.randomBytes(32).toString('hex');
    const hashed = crypto.createHash('sha256').update(resetToken).digest('hex');
    user.resetPasswordToken = hashed;
    user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await user.save();

    const response = { message: 'If that email exists, a reset link has been sent' };
    // Build reset URL
    const base = (process.env.ERP_URL || process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
    const resetUrl = `${base}/reset-password?token=${resetToken}`;
    // Try to send email if SMTP is configured
    try {
      const sent = await sendMail({
        to: email,
        subject: 'Reset your password',
        text: `Click the link to reset your password: ${resetUrl}`,
        html: `<p>Click the link to reset your password:</p><p><a href="${resetUrl}">${resetUrl}</a></p>`
      });
      if (sent) {
        response.email = 'sent';
      } else {
        response.email = 'not_configured';
      }
    } catch (e) {
      response.email = 'error_sending';
    }
    if (process.env.NODE_ENV !== 'production') {
      response.token = resetToken;
    }
    return response;
  }

  return { message: 'If that email exists, a reset link has been sent' };
}

export async function resetPassword(input) {
  const { token, password } = input.data;
  const hashed = crypto.createHash('sha256').update(token).digest('hex');

  await dbConnect();

  const user = await User.findOne({
    resetPasswordToken: hashed,
    resetPasswordExpires: { $gt: new Date() }
  }).select('+password');

  if (!user) {
    throw new ServiceError(400, { errors: [{ msg: 'Invalid or expired token' }] });
  }

  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();

  return { message: 'Password has been reset' };
}

export async function refreshToken(input) {
  const token = input.token;
  if (!token) {
    throw new ServiceError(401, { errors: [{ msg: 'No token provided' }] });
  }

  // Signature must be valid; an expired token is renewable only within a short grace window,
  // otherwise a leaked token could be refreshed forever.
  const decoded = jwt.verify(token, process.env.JWT_SECRET, { ignoreExpiration: true });
  const REFRESH_GRACE_SECONDS = 7 * 24 * 60 * 60;
  if (!decoded?.user?.id || (decoded.exp && decoded.exp + REFRESH_GRACE_SECONDS < Date.now() / 1000)) {
    throw new ServiceError(401, { errors: [{ msg: 'Session expired. Please log in again.' }] });
  }

  await dbConnect();

  // Get the user
  const user = await User.findById(decoded.user.id);
  if (!user) {
    throw new ServiceError(401, { errors: [{ msg: 'User not found' }] });
  }

  // Create a new token
  const payload = { user: { id: user.id } };
  const newToken = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '30d' });

  return { token: newToken };
}

export async function getProfile(input) {
  await dbConnect();
  const user = await User.findById(input.userId)
    .select('-password -resetPasswordToken -resetPasswordExpires')
    .populate('role', 'name');
  if (!user) throw new ServiceError(404, { errors: [{ msg: 'User not found' }] });
  const details = await UserDetails.findOne({ user: user._id });
  return { user: mergeUserWithDetails(user, details) };
}

export async function deleteProfile(input) {
  await dbConnect();

  const user = await User.findById(input.userId);
  if (!user) throw new ServiceError(404, { errors: [{ msg: 'User not found' }] });
  for (const submission of await Submission.find({ userId: input.userId })) {
    await deleteSubmissionPreservingHistory(submission._id);
  }
  await UserDetails.findOneAndDelete({ user: input.userId });
  await User.findByIdAndDelete(input.userId);
  return { message: 'Account deleted' };
}

export async function updateProfile(input) {
  const { name, bio } = input.data;

  const userFields = {};
  if (name !== undefined) userFields.name = name;

  await dbConnect();

  // Location comes only as master ids; the names are looked up, never taken from the client.
  const currentDetails = (await UserDetails.findOne({ user: input.userId }).lean()) || {};
  const detailsFields = await resolveProfileRefs(input.data, currentDetails);
  if (bio !== undefined) detailsFields.bio = bio;

  let updatedUser = input.userId;
  if (Object.keys(userFields).length > 0) {
    updatedUser = await User.findByIdAndUpdate(
      input.userId,
      { $set: userFields },
      { new: true, runValidators: true, select: '-password -resetPasswordToken -resetPasswordExpires' }
    ).populate('role', 'name');
    if (!updatedUser) {
      throw new ServiceError(404, { errors: [{ msg: 'User not found' }] });
    }
  } else {
    updatedUser = await User.findById(input.userId)
      .select('-password -resetPasswordToken -resetPasswordExpires')
      .populate('role', 'name');
    if (!updatedUser) {
      throw new ServiceError(404, { errors: [{ msg: 'User not found' }] });
    }
  }

  let details;
  if (Object.keys(detailsFields).length > 0) {
    details = await UserDetails.findOneAndUpdate(
      { user: input.userId },
      { $set: detailsFields },
      { new: true, upsert: true, runValidators: true }
    );
  } else {
    details = await UserDetails.findOne({ user: input.userId });
  }

  return { user: mergeUserWithDetails(updatedUser, details) };
}

export async function uploadAvatar(input) {
  if (!input.file) {
    throw new ServiceError(400, { errors: [{ msg: 'No file uploaded' }] });
  }

  // Validate file type
  if (!input.file.mimetype.startsWith('image/')) {
    throw new ServiceError(400, { errors: [{ msg: 'File must be an image' }] });
  }

  // Upload to Cloudinary
  const result = await uploadAvatarToCloudinary(
    input.file.buffer,
    `avatars/${input.userId}`
  );

  await dbConnect();

  const user = await User.findById(input.userId)
    .select('-password -resetPasswordToken -resetPasswordExpires')
    .populate('role', 'name');
  if (!user) {
    throw new ServiceError(404, { errors: [{ msg: 'User not found' }] });
  }

  const details = await UserDetails.findOneAndUpdate(
    { user: input.userId },
    { avatar: result.secure_url },
    { new: true, upsert: true }
  );

  return {
    avatarUrl: result.secure_url,
    user: mergeUserWithDetails(user, details)
  };
}
