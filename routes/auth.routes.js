import { Router } from "express";
import * as controller from "../controllers/auth.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { avatarUpload as upload } from "../middlewares/upload.middleware.js";
import { body } from "express-validator";
import { validateRequest } from "../middlewares/validation.middleware.js";
import { createOtpRateLimit } from "../middlewares/rateLimit.middleware.js";

const router = Router();

// One password policy for sign-up and reset (mirrored in the ERP's AuthForm).
export const passwordRule = body('password')
  .isString()
  .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}$/)
  .withMessage('Password must be at least 8 characters and include uppercase, lowercase, and a special character');

router.post('/register/otp', createOtpRateLimit(),
  [body('email', 'Please include a valid email').isEmail()], validateRequest, controller.sendRegistrationOtp);

router.post('/register', [
  body('name', 'Name is required').not().isEmpty(),
  body('email', 'Please include a valid email').isEmail(),
  passwordRule,
  body('otp', 'Enter the 6-digit verification code').isString().matches(/^\d{6}$/),
], validateRequest, controller.register);

router.post('/login', [
  body('email', 'Please include a valid email').isEmail(),
  body('password', 'Password is required').exists()
], validateRequest, controller.login);

router.post('/forgot-password', [body('email', 'Please include a valid email').isEmail()], validateRequest, controller.forgotPassword);

router.post('/reset-password', [
  body('token', 'Token is required').isString().notEmpty(),
  passwordRule,
], validateRequest, controller.resetPassword);

router.post('/refresh-token', controller.refreshToken);

router.get('/me', requireAuth, controller.getProfile);

router.delete('/me', requireAuth, controller.deleteProfile);

router.patch('/profile', requireAuth, [
  body('name').optional().trim().notEmpty().withMessage('Name cannot be empty'),
  body(['countryId', 'stateRegionId', 'tribeId', 'villageId'])
    .optional({ values: 'null' })
    .custom((value) => value === '' || /^[a-f\d]{24}$/i.test(value))
    .withMessage('Choose a location from the list'),
  body('bio').optional().trim(),
], validateRequest, controller.updateProfile);

router.post('/avatar', requireAuth, upload.single('avatar'), controller.uploadAvatar);

router.post("/logout", controller.logout);

export default router;
