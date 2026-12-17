import { Router } from "express";
import {
  signup,
  verifyEmail,
  resendVerificationOtp,
  loginWithPassword,
  requestLoginOtp,
  verifyLoginOtp,
  forgotPassword,
  resetPassword,
  refreshAccessToken,
  logout,
  getMe,
} from "../controllers/auth.controller.js";
import { validateBody } from "../middlewares/validate.middleware.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { authLimiter, otpLimiter } from "../middlewares/rateLimit.middleware.js";
import {
  signupSchema,
  verifyEmailSchema,
  resendOtpSchema,
  loginPasswordSchema,
  loginOtpRequestSchema,
  loginOtpVerifySchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  refreshTokenSchema,
} from "../validations/auth.validation.js";

const router = Router();

// Registration & Email Verification
router.post("/signup", authLimiter, validateBody(signupSchema), signup);
router.post("/verify-email", authLimiter, validateBody(verifyEmailSchema), verifyEmail);
router.post("/resend-otp", otpLimiter, validateBody(resendOtpSchema), resendVerificationOtp);

// Login Type 1: Email + Password
router.post("/login", authLimiter, validateBody(loginPasswordSchema), loginWithPassword);

// Login Type 2: Email + OTP
router.post("/login-otp/request", otpLimiter, validateBody(loginOtpRequestSchema), requestLoginOtp);
router.post("/login-otp/verify", authLimiter, validateBody(loginOtpVerifySchema), verifyLoginOtp);

// Forgot & Reset Password
router.post("/forgot-password", otpLimiter, validateBody(forgotPasswordSchema), forgotPassword);
router.post("/reset-password", authLimiter, validateBody(resetPasswordSchema), resetPassword);

// Token Refresh
router.post("/refresh-token", validateBody(refreshTokenSchema), refreshAccessToken);

// Protected Routes
router.post("/logout", requireAuth, logout);
router.get("/me", requireAuth, getMe);

export default router;
