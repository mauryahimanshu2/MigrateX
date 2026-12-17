import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
} from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import PersonOutlineRoundedIcon from "@mui/icons-material/PersonOutlineRounded";
import MailOutlineRoundedIcon from "@mui/icons-material/MailOutlineRounded";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import MarkEmailReadOutlinedIcon from "@mui/icons-material/MarkEmailReadOutlined";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import KeyRoundedIcon from "@mui/icons-material/KeyRounded";
import PinOutlinedIcon from "@mui/icons-material/PinOutlined";
import { Logo } from "./Logo.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { authService } from "../services/authService.js";
import { extractApiError } from "../services/api.js";

function FieldLabel({ htmlFor, children, rightSlot }) {
  return (
    <div className="mb-1.5 flex items-center justify-between">
      <label
        htmlFor={htmlFor}
        className="text-[13px] font-semibold text-slate-700"
      >
        {children}
      </label>
      {rightSlot}
    </div>
  );
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthModal({
  open,
  initialMode = "login",
  initialEmail = "",
  redirectTo = "/dashboard",
  onClose,
}) {
  const navigate = useNavigate();
  const { loginWithPassword, verifyLoginOtp } = useAuth();

  const [mode, setMode] = useState(initialMode);
  const [loginMethod, setLoginMethod] = useState("password"); // "password" | "otp"

  // Fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Sub-steps
  const [loginOtpSent, setLoginOtpSent] = useState(false);
  const [forgotStep, setForgotStep] = useState(1);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Status
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      if (initialEmail) setEmail(initialEmail);
      setError("");
      setInfoMessage("");
      setSuccessMessage("");
      setFieldErrors({});
      setOtp("");
      setLoginOtpSent(false);
      setForgotStep(1);
    }
  }, [open, initialMode, initialEmail]);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const clearFieldError = (field) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const switchMode = (nextMode, opts = {}) => {
    setMode(nextMode);
    setError("");
    setFieldErrors({});
    setOtp("");
    setLoginOtpSent(false);
    setForgotStep(1);
    setInfoMessage(opts.info || "");
    setSuccessMessage(opts.success || "");
  };

  const handleClose = () => {
    if (!loading) onClose?.();
  };

  // --- SIGN UP ---
  const handleSignUp = async (e) => {
    e.preventDefault();
    const errs = {};
    if (name.trim().length < 2) errs.name = "Please enter your full name (min 2 characters).";
    if (!EMAIL_REGEX.test(email.trim())) errs.email = "Please enter a valid work email address.";
    if (password.length < 8) errs.password = "Password must be at least 8 characters long.";

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setError("");
    setFieldErrors({});
    setLoading(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const data = await authService.signup({
        name: name.trim(),
        email: normalizedEmail,
        password,
      });
      setEmail(normalizedEmail);
      switchMode("verify-email", {
        info:
          data.message ||
          "Signup successful! Enter the 6-digit OTP sent to your email.",
      });
    } catch (err) {
      const parsed = extractApiError(err);
      setError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setLoading(false);
    }
  };

  // --- VERIFY EMAIL ---
  const handleVerifyEmail = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!EMAIL_REGEX.test(email.trim())) errs.email = "Please enter a valid email address.";
    if (!/^\d{6}$/.test(otp.trim())) errs.otp = "Enter the 6-digit code from your email.";

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setError("");
    setFieldErrors({});
    setLoading(true);
    try {
      const data = await authService.verifyEmail({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      });
      switchMode("login", {
        success: data.message || "Email verified! You can now sign in.",
      });
    } catch (err) {
      const parsed = extractApiError(err);
      setError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerifyOtp = async () => {
    if (!EMAIL_REGEX.test(email.trim())) {
      setFieldErrors({ email: "Please enter a valid email address first." });
      return;
    }
    setError("");
    setResending(true);
    try {
      const data = await authService.resendOtp({
        email: email.trim().toLowerCase(),
      });
      setInfoMessage(data.message || "A new verification OTP has been sent.");
      setResendCooldown(45);
    } catch (err) {
      const parsed = extractApiError(err);
      setError(parsed.message);
    } finally {
      setResending(false);
    }
  };

  // --- LOGIN: PASSWORD ---
  const handlePasswordLogin = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!EMAIL_REGEX.test(email.trim())) errs.email = "Please enter a valid email address.";
    if (!password) errs.password = "Please enter your password.";

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setError("");
    setFieldErrors({});
    setSuccessMessage("");
    setLoading(true);
    try {
      await loginWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      onClose?.();
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const parsed = extractApiError(err);
      if (parsed.requiresVerification) {
        switchMode("verify-email", { info: parsed.message });
        return;
      }
      setError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setLoading(false);
    }
  };

  // --- LOGIN: OTP REQUEST ---
  const handleRequestLoginOtp = async (e) => {
    e.preventDefault();
    if (!EMAIL_REGEX.test(email.trim())) {
      setFieldErrors({ email: "Please enter a valid email address." });
      return;
    }

    setError("");
    setFieldErrors({});
    setSuccessMessage("");
    setLoading(true);
    try {
      const data = await authService.requestLoginOtp({
        email: email.trim().toLowerCase(),
      });
      setLoginOtpSent(true);
      setSuccessMessage(data.message || "Login OTP sent to your email.");
    } catch (err) {
      const parsed = extractApiError(err);
      if (parsed.requiresVerification) {
        switchMode("verify-email", { info: parsed.message });
        return;
      }
      setError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setLoading(false);
    }
  };

  // --- LOGIN: OTP VERIFY ---
  const handleVerifyLoginOtp = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setFieldErrors({ otp: "Enter the 6-digit login OTP." });
      return;
    }

    setError("");
    setFieldErrors({});
    setLoading(true);
    try {
      await verifyLoginOtp({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      });
      onClose?.();
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const parsed = extractApiError(err);
      if (parsed.requiresVerification) {
        switchMode("verify-email", { info: parsed.message });
        return;
      }
      setError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setLoading(false);
    }
  };

  // --- FORGOT PASSWORD ---
  const handleForgotRequest = async (e) => {
    e.preventDefault();
    if (!EMAIL_REGEX.test(email.trim())) {
      setFieldErrors({ email: "Please enter a valid email address." });
      return;
    }

    setError("");
    setFieldErrors({});
    setLoading(true);
    try {
      const data = await authService.forgotPassword({
        email: email.trim().toLowerCase(),
      });
      setInfoMessage(data.message || "Password reset OTP sent to your email.");
      setForgotStep(2);
    } catch (err) {
      const parsed = extractApiError(err);
      if (parsed.requiresVerification) {
        switchMode("verify-email", { info: parsed.message });
        return;
      }
      setError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!/^\d{6}$/.test(otp.trim())) errs.otp = "Enter the 6-digit reset OTP.";
    if (newPassword.length < 8) errs.newPassword = "New password must be at least 8 characters.";

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setError("");
    setFieldErrors({});
    setLoading(true);
    try {
      const data = await authService.resetPassword({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
        newPassword,
      });
      switchMode("login", {
        success:
          data.message ||
          "Password reset successful! Sign in with your new password.",
      });
    } catch (err) {
      const parsed = extractApiError(err);
      setError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setLoading(false);
    }
  };

  const headerCopy = {
    login: {
      title: "Sign in to MigrateX",
      subtitle: "Access your Outlook to Google Workspace migration console.",
    },
    signup: {
      title: "Create your account",
      subtitle: "Migrate Emails, Contacts & Calendar Events in minutes.",
    },
    "verify-email": {
      title: "Verify your email",
      subtitle: "Enter the 6-digit verification code sent to your inbox.",
    },
    "forgot-password": {
      title: forgotStep === 1 ? "Reset your password" : "Create a new password",
      subtitle:
        forgotStep === 1
          ? "We'll email you a 6-digit code to reset your password."
          : "Enter the 6-digit code and choose a strong new password.",
    },
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      fullWidth
      maxWidth="xs"
      slotProps={{
        backdrop: {
          sx: {
            backgroundColor: "rgba(15, 23, 42, 0.42)",
            backdropFilter: "blur(8px)",
          },
        },
      }}
      PaperProps={{
        sx: {
          borderRadius: "22px",
          maxWidth: 440,
          width: "100%",
          m: 2,
          overflow: "hidden",
          boxShadow:
            "0 24px 64px -16px rgba(15, 23, 42, 0.24), 0 0 0 1px rgba(226, 232, 240, 0.9)",
        },
      }}
    >
      {/* Crisp top accent strip */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#ea580c] via-[#f27405] to-[#f59e0b]" />

      <div className="bg-[#fffdf9] p-6 sm:p-8">
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <Logo size="sm" />
          <IconButton
            aria-label="Close dialog"
            onClick={handleClose}
            size="small"
            sx={{
              color: "#64748b",
              bgcolor: "#f8fafc",
              border: "1px solid #e2e8f0",
              "&:hover": { bgcolor: "#f1f5f9", color: "#0f172a" },
            }}
          >
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </div>

        {/* Segmented Sign In / Sign Up Switcher */}
        {(mode === "login" || mode === "signup") && (
          <div className="mt-6 grid grid-cols-2 rounded-xl border border-[#efe2d0] bg-[#fff5e6] p-1">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className={`rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer ${
                mode === "login"
                  ? "bg-white text-[#c2410c] shadow-sm ring-1 ring-[#efe2d0]"
                  : "text-[#6b7280] hover:text-[#111827]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode("signup")}
              className={`rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer ${
                mode === "signup"
                  ? "bg-white text-[#c2410c] shadow-sm ring-1 ring-[#efe2d0]"
                  : "text-[#6b7280] hover:text-[#111827]"
              }`}
            >
              Sign Up
            </button>
          </div>
        )}

        {/* Title */}
        <div className="mt-5">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {headerCopy[mode].title}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">
            {headerCopy[mode].subtitle}
          </p>
        </div>

        {/* Feedback Alerts */}
        {(successMessage || infoMessage || error) && (
          <Stack spacing={1.5} sx={{ mt: 2.5 }}>
            {successMessage && (
              <Alert severity="success" sx={{ borderRadius: "12px", fontSize: "0.84rem" }}>
                {successMessage}
              </Alert>
            )}
            {infoMessage && (
              <Alert
                severity="info"
                icon={<MarkEmailReadOutlinedIcon fontSize="inherit" />}
                sx={{ borderRadius: "12px", fontSize: "0.84rem" }}
              >
                {infoMessage}
              </Alert>
            )}
            {error && (
              <Alert severity="error" sx={{ borderRadius: "12px", fontSize: "0.84rem" }}>
                {error}
              </Alert>
            )}
          </Stack>
        )}

        {/* --- SIGN IN --- */}
        {mode === "login" && (
          <div className="mt-5">
            {/* Login method pills */}
            <div className="mb-5 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setLoginMethod("password");
                  setError("");
                  setFieldErrors({});
                }}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                  loginMethod === "password"
                    ? "border-[#f5c78e] bg-[#fff5e6] text-[#c2410c]"
                    : "border-[#efe2d0] bg-white text-[#6b7280] hover:bg-[#fffaf2]"
                }`}
              >
                <KeyRoundedIcon sx={{ fontSize: 15 }} />
                Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginMethod("otp");
                  setError("");
                  setFieldErrors({});
                }}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                  loginMethod === "otp"
                    ? "border-[#f5c78e] bg-[#fff5e6] text-[#c2410c]"
                    : "border-[#efe2d0] bg-white text-[#6b7280] hover:bg-[#fffaf2]"
                }`}
              >
                <PinOutlinedIcon sx={{ fontSize: 15 }} />
                Email OTP
              </button>
            </div>

            {loginMethod === "password" ? (
              <form noValidate onSubmit={handlePasswordLogin}>
                <Stack spacing={2.2}>
                  <div>
                    <FieldLabel htmlFor="login-email">Work Email</FieldLabel>
                    <TextField
                      id="login-email"
                      type="email"
                      size="small"
                      placeholder="you@company.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearFieldError("email");
                      }}
                      fullWidth
                      autoComplete="email"
                      error={Boolean(fieldErrors.email)}
                      helperText={fieldErrors.email}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <MailOutlineRoundedIcon fontSize="small" sx={{ color: "#94a3b8" }} />
                          </InputAdornment>
                        ),
                      }}
                    />
                  </div>

                  <div>
                    <FieldLabel
                      htmlFor="login-password"
                      rightSlot={
                        <button
                          type="button"
                          onClick={() => switchMode("forgot-password")}
                          className="text-xs font-semibold text-[#ea580c] hover:text-[#c2410c] cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      }
                    >
                      Password
                    </FieldLabel>
                    <TextField
                      id="login-password"
                      size="small"
                      placeholder="Enter your password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        clearFieldError("password");
                      }}
                      fullWidth
                      autoComplete="current-password"
                      error={Boolean(fieldErrors.password)}
                      helperText={fieldErrors.password}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <LockOutlinedIcon fontSize="small" sx={{ color: "#94a3b8" }} />
                          </InputAdornment>
                        ),
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              size="small"
                              aria-label="Toggle password visibility"
                              onClick={() => setShowPassword((p) => !p)}
                              edge="end"
                            >
                              {showPassword ? (
                                <VisibilityOffOutlinedIcon fontSize="small" />
                              ) : (
                                <VisibilityOutlinedIcon fontSize="small" />
                              )}
                            </IconButton>
                          </InputAdornment>
                        ),
                      }}
                    />
                  </div>

                  <Button
                    type="submit"
                    variant="contained"
                    fullWidth
                    size="large"
                    disabled={loading}
                    sx={{
                      mt: 0.5,
                      py: 1.35,
                      fontSize: "0.95rem",
                      background: "linear-gradient(90deg, #ea580c 0%, #f59e0b 100%)",
                      boxShadow: "0 10px 24px -8px rgba(234, 88, 12, 0.5)",
                      "&:hover": {
                        background: "linear-gradient(90deg, #c2410c 0%, #d97706 100%)",
                      },
                    }}
                  >
                    {loading ? <CircularProgress size={20} color="inherit" /> : "Sign In"}
                  </Button>
                </Stack>
              </form>
            ) : (
              <form
                noValidate
                onSubmit={loginOtpSent ? handleVerifyLoginOtp : handleRequestLoginOtp}
              >
                <Stack spacing={2.2}>
                  <div>
                    <FieldLabel htmlFor="otp-login-email">Work Email</FieldLabel>
                    <TextField
                      id="otp-login-email"
                      type="email"
                      size="small"
                      placeholder="you@company.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearFieldError("email");
                        if (loginOtpSent) setLoginOtpSent(false);
                      }}
                      fullWidth
                      error={Boolean(fieldErrors.email)}
                      helperText={fieldErrors.email}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <MailOutlineRoundedIcon fontSize="small" sx={{ color: "#94a3b8" }} />
                          </InputAdornment>
                        ),
                      }}
                    />
                  </div>

                  {loginOtpSent && (
                    <div>
                      <FieldLabel htmlFor="login-otp-code">6-Digit Login OTP</FieldLabel>
                      <TextField
                        id="login-otp-code"
                        size="small"
                        value={otp}
                        onChange={(e) => {
                          setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                          clearFieldError("otp");
                        }}
                        fullWidth
                        placeholder="000000"
                        inputProps={{
                          inputMode: "numeric",
                          maxLength: 6,
                          style: {
                            fontFamily: '"JetBrains Mono", monospace',
                            letterSpacing: "0.4em",
                            fontWeight: 700,
                            textAlign: "center",
                            fontSize: "1.05rem",
                          },
                        }}
                        error={Boolean(fieldErrors.otp)}
                        helperText={fieldErrors.otp}
                      />
                    </div>
                  )}

                  <Button
                    type="submit"
                    variant="contained"
                    fullWidth
                    size="large"
                    disabled={loading}
                    sx={{
                      mt: 0.5,
                      py: 1.35,
                      fontSize: "0.95rem",
                      background: "linear-gradient(90deg, #ea580c 0%, #f59e0b 100%)",
                      boxShadow: "0 10px 24px -8px rgba(234, 88, 12, 0.5)",
                      "&:hover": {
                        background: "linear-gradient(90deg, #c2410c 0%, #d97706 100%)",
                      },
                    }}
                  >
                    {loading ? (
                      <CircularProgress size={20} color="inherit" />
                    ) : loginOtpSent ? (
                      "Verify OTP & Sign In"
                    ) : (
                      "Send Login OTP"
                    )}
                  </Button>

                  {loginOtpSent && (
                    <div className="text-center">
                      <Button
                        type="button"
                        size="small"
                        onClick={handleRequestLoginOtp}
                        disabled={loading}
                      >
                        Resend Login OTP
                      </Button>
                    </div>
                  )}
                </Stack>
              </form>
            )}
          </div>
        )}

        {/* --- SIGN UP --- */}
        {mode === "signup" && (
          <form noValidate onSubmit={handleSignUp} className="mt-5">
            <Stack spacing={2.2}>
              <div>
                <FieldLabel htmlFor="signup-name">Full Name</FieldLabel>
                <TextField
                  id="signup-name"
                  size="small"
                  placeholder="Alex Johnson"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearFieldError("name");
                  }}
                  fullWidth
                  autoComplete="name"
                  error={Boolean(fieldErrors.name)}
                  helperText={fieldErrors.name}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <PersonOutlineRoundedIcon fontSize="small" sx={{ color: "#94a3b8" }} />
                      </InputAdornment>
                    ),
                  }}
                />
              </div>

              <div>
                <FieldLabel htmlFor="signup-email">Work Email</FieldLabel>
                <TextField
                  id="signup-email"
                  type="email"
                  size="small"
                  placeholder="alex@company.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError("email");
                  }}
                  fullWidth
                  autoComplete="email"
                  error={Boolean(fieldErrors.email)}
                  helperText={fieldErrors.email}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <MailOutlineRoundedIcon fontSize="small" sx={{ color: "#94a3b8" }} />
                      </InputAdornment>
                    ),
                  }}
                />
              </div>

              <div>
                <FieldLabel htmlFor="signup-password">Password</FieldLabel>
                <TextField
                  id="signup-password"
                  size="small"
                  placeholder="At least 8 characters"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearFieldError("password");
                  }}
                  fullWidth
                  autoComplete="new-password"
                  error={Boolean(fieldErrors.password)}
                  helperText={fieldErrors.password}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockOutlinedIcon fontSize="small" sx={{ color: "#94a3b8" }} />
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          aria-label="Toggle password visibility"
                          onClick={() => setShowPassword((p) => !p)}
                          edge="end"
                        >
                          {showPassword ? (
                            <VisibilityOffOutlinedIcon fontSize="small" />
                          ) : (
                            <VisibilityOutlinedIcon fontSize="small" />
                          )}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                />
              </div>

              <Button
                type="submit"
                variant="contained"
                fullWidth
                size="large"
                disabled={loading}
                sx={{
                  mt: 0.5,
                  py: 1.35,
                  fontSize: "0.95rem",
                  background: "linear-gradient(90deg, #ea580c 0%, #f59e0b 100%)",
                  boxShadow: "0 10px 24px -8px rgba(234, 88, 12, 0.5)",
                  "&:hover": {
                    background: "linear-gradient(90deg, #c2410c 0%, #d97706 100%)",
                  },
                }}
              >
                {loading ? (
                  <CircularProgress size={20} color="inherit" />
                ) : (
                  "Create Free Account"
                )}
              </Button>
            </Stack>
          </form>
        )}

        {/* --- VERIFY EMAIL OTP --- */}
        {mode === "verify-email" && (
          <form noValidate onSubmit={handleVerifyEmail} className="mt-5">
            <Stack spacing={2.2}>
              <div>
                <FieldLabel htmlFor="verify-email">Email Address</FieldLabel>
                <TextField
                  id="verify-email"
                  type="email"
                  size="small"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError("email");
                  }}
                  fullWidth
                  error={Boolean(fieldErrors.email)}
                  helperText={fieldErrors.email}
                />
              </div>

              <div>
                <FieldLabel htmlFor="verify-otp">6-Digit Verification Code</FieldLabel>
                <TextField
                  id="verify-otp"
                  size="small"
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                    clearFieldError("otp");
                  }}
                  fullWidth
                  placeholder="000000"
                  inputProps={{
                    inputMode: "numeric",
                    maxLength: 6,
                    style: {
                      fontFamily: '"JetBrains Mono", monospace',
                      letterSpacing: "0.4em",
                      fontWeight: 700,
                      textAlign: "center",
                      fontSize: "1.05rem",
                    },
                  }}
                  error={Boolean(fieldErrors.otp)}
                  helperText={fieldErrors.otp || "Code expires in 10 minutes"}
                />
              </div>

              <Button
                type="submit"
                variant="contained"
                fullWidth
                size="large"
                disabled={loading}
                sx={{
                  py: 1.35,
                  fontSize: "0.95rem",
                  background: "linear-gradient(90deg, #ea580c 0%, #f59e0b 100%)",
                  "&:hover": {
                    background: "linear-gradient(90deg, #c2410c 0%, #d97706 100%)",
                  },
                }}
              >
                {loading ? <CircularProgress size={20} color="inherit" /> : "Verify Email"}
              </Button>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowBackRoundedIcon sx={{ fontSize: 15 }} />
                  Back to Sign In
                </button>
                <Button
                  type="button"
                  size="small"
                  disabled={resending || resendCooldown > 0}
                  onClick={handleResendVerifyOtp}
                >
                  {resending
                    ? "Sending..."
                    : resendCooldown > 0
                      ? `Resend in ${resendCooldown}s`
                      : "Resend OTP"}
                </Button>
              </div>
            </Stack>
          </form>
        )}

        {/* --- FORGOT / RESET PASSWORD --- */}
        {mode === "forgot-password" && (
          <form
            noValidate
            onSubmit={forgotStep === 1 ? handleForgotRequest : handleResetPassword}
            className="mt-5"
          >
            <Stack spacing={2.2}>
              <div>
                <FieldLabel htmlFor="forgot-email">Work Email</FieldLabel>
                <TextField
                  id="forgot-email"
                  type="email"
                  size="small"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError("email");
                  }}
                  disabled={forgotStep === 2}
                  fullWidth
                  error={Boolean(fieldErrors.email)}
                  helperText={fieldErrors.email}
                />
              </div>

              {forgotStep === 2 && (
                <>
                  <div>
                    <FieldLabel htmlFor="reset-otp">6-Digit Reset OTP</FieldLabel>
                    <TextField
                      id="reset-otp"
                      size="small"
                      value={otp}
                      onChange={(e) => {
                        setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                        clearFieldError("otp");
                      }}
                      fullWidth
                      placeholder="000000"
                      inputProps={{
                        inputMode: "numeric",
                        maxLength: 6,
                        style: {
                          fontFamily: '"JetBrains Mono", monospace',
                          letterSpacing: "0.4em",
                          fontWeight: 700,
                          textAlign: "center",
                          fontSize: "1.05rem",
                        },
                      }}
                      error={Boolean(fieldErrors.otp)}
                      helperText={fieldErrors.otp}
                    />
                  </div>

                  <div>
                    <FieldLabel htmlFor="reset-new-password">New Password</FieldLabel>
                    <TextField
                      id="reset-new-password"
                      size="small"
                      placeholder="At least 8 characters"
                      type={showPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        clearFieldError("newPassword");
                      }}
                      fullWidth
                      error={Boolean(fieldErrors.newPassword)}
                      helperText={fieldErrors.newPassword}
                      InputProps={{
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              size="small"
                              onClick={() => setShowPassword((p) => !p)}
                              edge="end"
                            >
                              {showPassword ? (
                                <VisibilityOffOutlinedIcon fontSize="small" />
                              ) : (
                                <VisibilityOutlinedIcon fontSize="small" />
                              )}
                            </IconButton>
                          </InputAdornment>
                        ),
                      }}
                    />
                  </div>
                </>
              )}

              <Button
                type="submit"
                variant="contained"
                fullWidth
                size="large"
                disabled={loading}
                sx={{
                  py: 1.35,
                  fontSize: "0.95rem",
                  background: "linear-gradient(90deg, #ea580c 0%, #f59e0b 100%)",
                  "&:hover": {
                    background: "linear-gradient(90deg, #c2410c 0%, #d97706 100%)",
                  },
                }}
              >
                {loading ? (
                  <CircularProgress size={20} color="inherit" />
                ) : forgotStep === 1 ? (
                  "Send Reset OTP"
                ) : (
                  "Reset Password"
                )}
              </Button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#ea580c] hover:text-[#c2410c] cursor-pointer"
                >
                  <ArrowBackRoundedIcon sx={{ fontSize: 15 }} />
                  Back to Sign In
                </button>
              </div>
            </Stack>
          </form>
        )}
      </div>
    </Dialog>
  );
}
