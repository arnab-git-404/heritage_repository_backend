import * as service from "../services/auth.service.js";
import ServiceError from "../utils/ServiceError.js";
import jwt from "jsonwebtoken";

export async function register(req, res, next) {
  try {
    const result = await service.register({ data: req.body });
    req.userId = jwt.decode(result.token).user.id;
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof ServiceError)
      return res.status(err.statusCode).json(err.payload);
    console.error(err);
    if (err && err.code === 11000) {
      return res
        .status(400)
        .json({ errors: [{ msg: "Email already registered" }] });
    }
    if (err && err.name === "ValidationError") {
      const msgs = Object.values(err.errors).map((e) => ({ msg: e.message }));
      return res.status(400).json({ errors: msgs });
    }
    res.status(500).json({ errors: [{ msg: "Server error" }] });
  }
}

export async function sendRegistrationOtp(req, res, next) {
  try {
    const result = await service.sendRegistrationOtp({ data: req.body });
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof ServiceError)
      return res.status(err.statusCode).json(err.payload);
    console.error(err);
    return res.status(500).json({ errors: [{ msg: "Server error" }] });
  }
}

export async function login(req, res, next) {
  try {
    const result = await service.login({ data: req.body });
    req.userId = jwt.decode(result.token).user.id;
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof ServiceError)
      return res.status(err.statusCode).json(err.payload);
    console.error(err);
    res.status(500).json({ errors: [{ msg: "Server error" }] });
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const result = await service.forgotPassword({ data: req.body });
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof ServiceError)
      return res.status(err.statusCode).json(err.payload);
    console.error(err);
    return res.status(500).json({ errors: [{ msg: "Server error" }] });
  }
}

export async function resetPassword(req, res, next) {
  try {
    const result = await service.resetPassword({ data: req.body });
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof ServiceError)
      return res.status(err.statusCode).json(err.payload);
    console.error(err);
    return res.status(500).json({ errors: [{ msg: "Server error" }] });
  }
}

export async function refreshToken(req, res, next) {
  try {
    const result = await service.refreshToken({
      token: req.headers.authorization?.split(" ")[1],
    });
    req.userId = jwt.decode(result.token).user.id;
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError)
      return res.status(error.statusCode).json(error.payload);
    console.error("Error refreshing token:", error);
    return res.status(401).json({ errors: [{ msg: "Invalid token" }] });
  }
}

export async function getProfile(req, res, next) {
  try {
    const result = await service.getProfile({ userId: req.userId });
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof ServiceError)
      return res.status(err.statusCode).json(err.payload);
    res.status(500).json({ errors: [{ msg: "Server error" }] });
  }
}

export async function deleteProfile(req, res, next) {
  try {
    const result = await service.deleteProfile({ userId: req.userId });
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof ServiceError)
      return res.status(err.statusCode).json(err.payload);
    res.status(500).json({ errors: [{ msg: "Server error" }] });
  }
}

export async function updateProfile(req, res, next) {
  try {
    const result = await service.updateProfile({
      data: req.body,
      userId: req.userId,
    });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError)
      return res.status(error.statusCode).json(error.payload);
    console.error("Profile update error:", error);
    res.status(500).json({ errors: [{ msg: "Server error" }] });
  }
}

export async function uploadAvatar(req, res, next) {
  try {
    const result = await service.uploadAvatar({
      file: req.file,
      userId: req.userId,
    });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ServiceError)
      return res.status(error.statusCode).json(error.payload);
    console.error("Avatar upload error:", error);
    res.status(500).json({ errors: [{ msg: "Failed to upload avatar" }] });
  }
}

export function logout(req, res) {
  res.clearCookie("accessToken").clearCookie("refreshToken").json({
    status: "success",
    message: "Logged out successfully",
  });
}
