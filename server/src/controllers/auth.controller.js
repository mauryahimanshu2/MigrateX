import { User } from "../models/user.model.js";
import {
  generateOtp,
  getOtpExpiryDate,
  hashValue,
  verifyHashedValue,
} from "../utils/otp.js";
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  setAuthCookies,
  clearAuthCookies,
} from "../utils/token.js";
import { sendOtpEmail } from "../utils/email.js";

// Format user object safely for API responses (never include password, OTP, or token hashes)
function formatUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

const MAX_OTP_ATTEMPTS = 5;

// Generate an OTP, save its hash + expiry in MongoDB, and email it via Brevo
async function assignAndSendOtp(user, purpose) {
  const otp = generateOtp();

  user.otpHash = hashValue(otp);
  user.otpPurpose = purpose;
  user.otpExpiresAt = getOtpExpiryDate();
  user.otpAttempts = 0;
  await user.save();

  await sendOtpEmail({
    toEmail: user.email,
    toName: user.name,
    otp,
    purpose,
  });
}

// Check whether the provided OTP matches the stored hash, purpose, and has not expired
function isOtpValid(user, otp, expectedPurpose) {
  if (!user.otpHash || !user.otpExpiresAt || user.otpPurpose !== expectedPurpose) {
    return false;
  }

  if (user.otpExpiresAt < new Date()) {
    return false;
  }

  return verifyHashedValue(otp, user.otpHash);
}

function clearOtpFields(user) {
  user.otpHash = null;
  user.otpPurpose = null;
  user.otpExpiresAt = null;
  user.otpAttempts = 0;
}

async function recordFailedOtpAttempt(user) {
  if (!user.otpHash) return false;
  user.otpAttempts = (user.otpAttempts || 0) + 1;
  const locked = user.otpAttempts >= MAX_OTP_ATTEMPTS;
  if (locked) {
    clearOtpFields(user);
  }
  await user.save();
  return locked;
}

// Create new access + refresh tokens, persist hashed refresh token in DB, and set cookies
async function issueAuthTokens(res, user) {
  const accessToken = generateAccessToken(user._id);
  const refreshToken = generateRefreshToken(user._id);

  user.refreshTokenHash = hashValue(refreshToken);
  await user.save();

  setAuthCookies(res, accessToken, refreshToken);

  return { accessToken, refreshToken };
}

/**
 * 1. SIGNUP (Name, Email, Password)
 * POST /api/auth/signup
 */
export async function signup(req, res, next) {
  try {
    const { name, email, password } = req.body;

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      // Case A: User is already registered and verified
      if (existingUser.isActive) {
        return res.status(409).json({
          success: false,
          message: "An account with this email already exists. Please log in.",
        });
      }

      // Case B: User signed up earlier but missed OTP verification
      // Update their details and send a fresh verification OTP
      existingUser.name = name;
      existingUser.password = password;
      await assignAndSendOtp(existingUser, "verify_email");

      return res.status(200).json({
        success: true,
        requiresVerification: true,
        message:
          "Your email is not verified yet. A new OTP has been sent to your email. Please verify your account first.",
      });
    }

    // Case C: Brand-new user (stored with isActive: false until OTP verification)
    const user = new User({
      name,
      email,
      password,
      isActive: false,
    });

    await assignAndSendOtp(user, "verify_email");

    return res.status(201).json({
      success: true,
      requiresVerification: true,
      message: "Signup successful! Please verify your email using the OTP sent to your inbox.",
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * 2. VERIFY EMAIL OTP
 * POST /api/auth/verify-email
 */
export async function verifyEmail(req, res, next) {
  try {
    const { email, otp } = req.body;

    const user = await User.findOne({ email }).select("+otpHash +otpPurpose +otpExpiresAt +otpAttempts");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account found with this email.",
      });
    }

    if (user.isActive) {
      return res.status(200).json({
        success: true,
        message: "Email is already verified. You can log in.",
      });
    }

    if (!isOtpValid(user, otp, "verify_email")) {
      const invalidated = await recordFailedOtpAttempt(user);
      return res.status(400).json({
        success: false,
        message: invalidated
          ? "Too many invalid OTP attempts. Please request a new OTP."
          : "Invalid or expired OTP. Please request a new one.",
      });
    }

    user.isActive = true;
    clearOtpFields(user);
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Email verified successfully! Your account is now active and you can log in.",
      user: formatUser(user),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * 3. RESEND EMAIL VERIFICATION OTP
 * POST /api/auth/resend-otp
 */
export async function resendVerificationOtp(req, res, next) {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account found with this email.",
      });
    }

    if (user.isActive) {
      return res.status(400).json({
        success: false,
        message: "This account is already verified. Please log in.",
      });
    }

    await assignAndSendOtp(user, "verify_email");

    return res.status(200).json({
      success: true,
      requiresVerification: true,
      message: "A new verification OTP has been sent to your email.",
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * 4. LOGIN TYPE 1: EMAIL + PASSWORD
 * POST /api/auth/login
 */
export async function loginWithPassword(req, res, next) {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const isPasswordCorrect = await user.comparePassword(password);

    if (!isPasswordCorrect) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    // User signed up earlier but did not verify their email yet
    if (!user.isActive) {
      await assignAndSendOtp(user, "verify_email");

      return res.status(403).json({
        success: false,
        requiresVerification: true,
        message:
          "Your email is not verified yet. We sent a new verification OTP to your email. Please verify your email first before logging in.",
      });
    }

    const tokens = await issueAuthTokens(res, user);

    return res.status(200).json({
      success: true,
      message: "Login successful!",
      user: formatUser(user),
      ...tokens,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * 5. LOGIN TYPE 2 (Step 1): REQUEST LOGIN OTP
 * POST /api/auth/login-otp/request
 */
export async function requestLoginOtp(req, res, next) {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account found with this email. Please sign up first.",
      });
    }

    // If the account is not verified yet, require email verification first
    if (!user.isActive) {
      await assignAndSendOtp(user, "verify_email");

      return res.status(403).json({
        success: false,
        requiresVerification: true,
        message:
          "Your email is not verified yet. We sent a verification OTP to your email. Please verify your account first.",
      });
    }

    await assignAndSendOtp(user, "login");

    return res.status(200).json({
      success: true,
      message: "Login OTP sent to your email.",
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * 6. LOGIN TYPE 2 (Step 2): VERIFY LOGIN OTP
 * POST /api/auth/login-otp/verify
 */
export async function verifyLoginOtp(req, res, next) {
  try {
    const { email, otp } = req.body;

    const user = await User.findOne({ email }).select("+otpHash +otpPurpose +otpExpiresAt +otpAttempts");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account found with this email.",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        requiresVerification: true,
        message: "Your email is not verified yet. Please verify your email first.",
      });
    }

    if (!isOtpValid(user, otp, "login")) {
      const invalidated = await recordFailedOtpAttempt(user);
      return res.status(400).json({
        success: false,
        message: invalidated
          ? "Too many invalid OTP attempts. Please request a new login OTP."
          : "Invalid or expired login OTP.",
      });
    }

    clearOtpFields(user);
    const tokens = await issueAuthTokens(res, user);

    return res.status(200).json({
      success: true,
      message: "Login successful!",
      user: formatUser(user),
      ...tokens,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * 7. FORGOT PASSWORD (Step 1): SEND RESET OTP
 * POST /api/auth/forgot-password
 */
export async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account found with this email.",
      });
    }

    if (!user.isActive) {
      await assignAndSendOtp(user, "verify_email");

      return res.status(403).json({
        success: false,
        requiresVerification: true,
        message:
          "Your email is not verified yet. We sent a verification OTP to your email. Please verify your email first.",
      });
    }

    await assignAndSendOtp(user, "reset_password");

    return res.status(200).json({
      success: true,
      message: "Password reset OTP sent to your email.",
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * 8. RESET PASSWORD (Step 2): VERIFY OTP & SET NEW PASSWORD
 * POST /api/auth/reset-password
 */
export async function resetPassword(req, res, next) {
  try {
    const { email, otp, newPassword } = req.body;

    const user = await User.findOne({ email }).select("+otpHash +otpPurpose +otpExpiresAt +otpAttempts");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account found with this email.",
      });
    }

    if (!isOtpValid(user, otp, "reset_password")) {
      const invalidated = await recordFailedOtpAttempt(user);
      return res.status(400).json({
        success: false,
        message: invalidated
          ? "Too many invalid OTP attempts. Please request a new password reset OTP."
          : "Invalid or expired password reset OTP.",
      });
    }

    user.password = newPassword; // Hashed automatically by Mongoose pre-save hook
    clearOtpFields(user);
    user.refreshTokenHash = null; // Force re-login on all sessions after password reset
    await user.save();

    clearAuthCookies(res);

    return res.status(200).json({
      success: true,
      message: "Password reset successful! Please log in with your new password.",
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * 9. REFRESH ACCESS TOKEN
 * POST /api/auth/refresh-token
 */
export async function refreshAccessToken(req, res, next) {
  try {
    const incomingRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

    if (!incomingRefreshToken) {
      return res.status(401).json({
        success: false,
        message: "Refresh token is missing.",
      });
    }

    let payload;
    try {
      payload = verifyRefreshToken(incomingRefreshToken);
    } catch {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired refresh token.",
      });
    }

    if (payload.type !== "refresh") {
      return res.status(401).json({
        success: false,
        message: "Invalid token type.",
      });
    }

    const user = await User.findById(payload.sub).select("+refreshTokenHash");

    if (!user || !user.isActive || !verifyHashedValue(incomingRefreshToken, user.refreshTokenHash)) {
      return res.status(401).json({
        success: false,
        message: "Refresh token is no longer valid. Please log in again.",
      });
    }

    // Rotate tokens: issue brand-new access & refresh tokens
    const tokens = await issueAuthTokens(res, user);

    return res.status(200).json({
      success: true,
      message: "Tokens refreshed successfully.",
      ...tokens,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * 10. LOGOUT
 * POST /api/auth/logout
 */
export async function logout(req, res, next) {
  try {
    req.user.refreshTokenHash = null;
    await req.user.save();

    clearAuthCookies(res);

    return res.status(200).json({
      success: true,
      message: "Logged out successfully.",
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * 11. GET CURRENT LOGGED-IN USER (Protected route example)
 * GET /api/auth/me
 */
export async function getMe(req, res) {
  return res.status(200).json({
    success: true,
    user: formatUser(req.user),
  });
}
