import React, { useState } from "react";
import { Link as RouterLink, useLocation, useNavigate } from "react-router-dom";
import {
  Alert,
  Button,
  CircularProgress,
  IconButton,
  InputAdornment,
  TextField,
} from "@mui/material";
import MailOutlineRoundedIcon from "@mui/icons-material/MailOutlineRounded";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import { AuthLayout } from "../components/AuthLayout.jsx";
import { authService } from "../services/authService.js";
import { extractApiError } from "../services/api.js";

export function ForgotPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const [step, setStep] = useState(1); // 1 = request OTP, 2 = reset password
  const [email, setEmail] = useState(location.state?.email || "");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [infoMessage, setInfoMessage] = useState("");

  const handleRequestResetOtp = async (e) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    setLoading(true);

    try {
      const data = await authService.forgotPassword({
        email: email.trim().toLowerCase(),
      });
      setInfoMessage(data.message || "Password reset OTP sent to your email.");
      setStep(2);
    } catch (err) {
      const parsed = extractApiError(err);
      if (parsed.requiresVerification) {
        navigate("/verify-email", {
          state: {
            email: email.trim().toLowerCase(),
            infoMessage: parsed.message,
          },
        });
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
    setError("");
    setFieldErrors({});
    setLoading(true);

    try {
      const data = await authService.resetPassword({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
        newPassword,
      });
      navigate("/login", {
        state: {
          email: email.trim().toLowerCase(),
          successMessage:
            data.message || "Password reset successful! Sign in with your new password.",
        },
      });
    } catch (err) {
      const parsed = extractApiError(err);
      setError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title={step === 1 ? "Reset your password" : "Set a new password"}
      subtitle={
        step === 1
          ? "We'll send a 6-digit password reset OTP to your registered email."
          : "Enter the OTP from your inbox and choose a strong new password."
      }
    >
      {infoMessage && (
        <Alert severity="info" sx={{ mb: 2.5, borderRadius: 2 }}>
          {infoMessage}
        </Alert>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 2.5, borderRadius: 2 }}>
          {error}
        </Alert>
      )}

      {step === 1 ? (
        <form onSubmit={handleRequestResetOtp} className="space-y-4">
          <TextField
            label="Work Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            fullWidth
            required
            autoComplete="email"
            error={Boolean(fieldErrors.email)}
            helperText={fieldErrors.email}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <MailOutlineRoundedIcon fontSize="small" sx={{ color: "#64748b" }} />
                </InputAdornment>
              ),
            }}
          />

          <Button
            type="submit"
            variant="contained"
            fullWidth
            size="large"
            disabled={loading}
            sx={{
              py: 1.4,
              background: "linear-gradient(135deg, #3b82f6 0%, #10b981 100%)",
              "&:hover": {
                background: "linear-gradient(135deg, #2563eb 0%, #059669 100%)",
              },
            }}
          >
            {loading ? <CircularProgress size={22} color="inherit" /> : "Send Reset OTP"}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleResetPassword} className="space-y-4">
          <TextField
            label="Email Address"
            type="email"
            value={email}
            disabled
            fullWidth
          />

          <TextField
            label="6-Digit Reset OTP"
            value={otp}
            onChange={(e) =>
              setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
            }
            fullWidth
            required
            placeholder="123456"
            inputProps={{
              inputMode: "numeric",
              maxLength: 6,
              style: { letterSpacing: "0.35em", fontWeight: 700, textAlign: "center" },
            }}
            error={Boolean(fieldErrors.otp)}
            helperText={fieldErrors.otp}
          />

          <TextField
            label="New Password"
            type={showPassword ? "text" : "password"}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            fullWidth
            required
            autoComplete="new-password"
            error={Boolean(fieldErrors.newPassword)}
            helperText={fieldErrors.newPassword || "Minimum 8 characters"}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <LockOutlinedIcon fontSize="small" sx={{ color: "#64748b" }} />
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    aria-label="Toggle password visibility"
                    onClick={() => setShowPassword((prev) => !prev)}
                    edge="end"
                    size="small"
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

          <Button
            type="submit"
            variant="contained"
            fullWidth
            size="large"
            disabled={loading || otp.length !== 6}
            sx={{
              py: 1.4,
              background: "linear-gradient(135deg, #3b82f6 0%, #10b981 100%)",
              "&:hover": {
                background: "linear-gradient(135deg, #2563eb 0%, #059669 100%)",
              },
            }}
          >
            {loading ? <CircularProgress size={22} color="inherit" /> : "Reset Password"}
          </Button>

          <div className="text-center">
            <Button
              type="button"
              variant="text"
              size="small"
              onClick={handleRequestResetOtp}
              disabled={loading}
              sx={{ color: "#60a5fa" }}
            >
              Resend Reset OTP
            </Button>
          </div>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-slate-400">
        Remembered your password?{" "}
        <RouterLink
          to="/login"
          className="font-semibold text-blue-400 hover:text-blue-300"
        >
          Back to Sign In
        </RouterLink>
      </p>
    </AuthLayout>
  );
}
