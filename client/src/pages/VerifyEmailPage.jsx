import React, { useEffect, useState } from "react";
import { Link as RouterLink, useLocation, useNavigate } from "react-router-dom";
import { Alert, Button, CircularProgress, TextField } from "@mui/material";
import MarkEmailReadOutlinedIcon from "@mui/icons-material/MarkEmailReadOutlined";
import { AuthLayout } from "../components/AuthLayout.jsx";
import { authService } from "../services/authService.js";
import { extractApiError } from "../services/api.js";

export function VerifyEmailPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const [email, setEmail] = useState(location.state?.email || "");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [infoMessage, setInfoMessage] = useState(
    location.state?.infoMessage ||
      "Enter the 6-digit verification code sent to your email address."
  );

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleVerify = async (e) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    setLoading(true);

    try {
      const data = await authService.verifyEmail({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      });
      navigate("/login", {
        state: {
          email: email.trim().toLowerCase(),
          successMessage:
            data.message || "Email verified! You can now sign in.",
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

  const handleResend = async () => {
    if (!email.trim()) {
      setError("Please enter your email address first.");
      return;
    }

    setError("");
    setResending(true);

    try {
      const data = await authService.resendOtp({
        email: email.trim().toLowerCase(),
      });
      setInfoMessage(data.message || "A new OTP has been sent to your email.");
      setCooldown(45);
    } catch (err) {
      const parsed = extractApiError(err);
      setError(parsed.message);
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      title="Verify your email"
      subtitle="Activate your MigrateX account with the 6-digit OTP from your inbox."
    >
      {infoMessage && (
        <Alert
          severity="info"
          icon={<MarkEmailReadOutlinedIcon fontSize="inherit" />}
          sx={{ mb: 2.5, borderRadius: 2 }}
        >
          {infoMessage}
        </Alert>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 2.5, borderRadius: 2 }}>
          {error}
        </Alert>
      )}

      <form onSubmit={handleVerify} className="space-y-4">
        <TextField
          label="Email Address"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          fullWidth
          required
          error={Boolean(fieldErrors.email)}
          helperText={fieldErrors.email}
        />

        <TextField
          label="6-Digit OTP"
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
          helperText={fieldErrors.otp || "OTP expires in 10 minutes"}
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
          {loading ? <CircularProgress size={22} color="inherit" /> : "Verify Email"}
        </Button>
      </form>

      <div className="mt-5 flex flex-col items-center gap-3 text-sm">
        <Button
          variant="text"
          size="small"
          disabled={resending || cooldown > 0}
          onClick={handleResend}
          sx={{ color: "#60a5fa" }}
        >
          {resending
            ? "Sending new OTP..."
            : cooldown > 0
              ? `Resend OTP in ${cooldown}s`
              : "Didn't receive the code? Resend OTP"}
        </Button>

        <RouterLink
          to="/login"
          className="text-slate-400 hover:text-white transition-colors"
        >
          Return to Sign In
        </RouterLink>
      </div>
    </AuthLayout>
  );
}
