import React, { useState } from "react";
import { Link as RouterLink, useLocation, useNavigate } from "react-router-dom";
import {
  Alert,
  Button,
  CircularProgress,
  IconButton,
  InputAdornment,
  Tab,
  Tabs,
  TextField,
} from "@mui/material";
import MailOutlineRoundedIcon from "@mui/icons-material/MailOutlineRounded";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import { AuthLayout } from "../components/AuthLayout.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { authService } from "../services/authService.js";
import { extractApiError } from "../services/api.js";

export function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { loginWithPassword, verifyLoginOtp } = useAuth();

  const redirectTo = location.state?.from?.pathname || "/dashboard";

  const [tab, setTab] = useState(0); // 0 = Email + Password, 1 = Email + OTP
  const [email, setEmail] = useState(location.state?.email || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [successMessage, setSuccessMessage] = useState(
    location.state?.successMessage || ""
  );

  const handleTabChange = (_e, newValue) => {
    setTab(newValue);
    setError("");
    setFieldErrors({});
  };

  const handleVerificationRedirect = (parsedError, targetEmail) => {
    navigate("/verify-email", {
      state: {
        email: targetEmail.trim().toLowerCase(),
        infoMessage: parsedError.message,
      },
    });
  };

  const handlePasswordLogin = async (e) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    setSuccessMessage("");
    setLoading(true);

    try {
      await loginWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const parsed = extractApiError(err);
      if (parsed.requiresVerification) {
        handleVerificationRedirect(parsed, email);
        return;
      }
      setError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    setSuccessMessage("");
    setLoading(true);

    try {
      const data = await authService.requestLoginOtp({
        email: email.trim().toLowerCase(),
      });
      setOtpSent(true);
      setSuccessMessage(data.message || "Login OTP sent to your email.");
    } catch (err) {
      const parsed = extractApiError(err);
      if (parsed.requiresVerification) {
        handleVerificationRedirect(parsed, email);
        return;
      }
      setError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    setLoading(true);

    try {
      await verifyLoginOtp({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const parsed = extractApiError(err);
      if (parsed.requiresVerification) {
        handleVerificationRedirect(parsed, email);
        return;
      }
      setError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in with your password or request a one-time email OTP."
    >
      <Tabs
        value={tab}
        onChange={handleTabChange}
        variant="fullWidth"
        sx={{
          mb: 3,
          bgcolor: "rgba(15, 23, 42, 0.9)",
          borderRadius: 2.5,
          p: 0.5,
          border: "1px solid rgba(148, 163, 184, 0.16)",
          "& .MuiTabs-indicator": { display: "none" },
          "& .MuiTab-root": {
            minHeight: 40,
            borderRadius: 2,
            color: "#94a3b8",
            fontWeight: 600,
            fontSize: "0.85rem",
          },
          "& .Mui-selected": {
            bgcolor: "rgba(59, 130, 246, 0.2)",
            color: "#93c5fd !important",
          },
        }}
      >
        <Tab label="Password" />
        <Tab label="Email OTP" />
      </Tabs>

      {successMessage && (
        <Alert severity="success" sx={{ mb: 2.5, borderRadius: 2 }}>
          {successMessage}
        </Alert>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 2.5, borderRadius: 2 }}>
          {error}
        </Alert>
      )}

      {tab === 0 ? (
        <form onSubmit={handlePasswordLogin} className="space-y-4">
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

          <TextField
            label="Password"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            fullWidth
            required
            autoComplete="current-password"
            error={Boolean(fieldErrors.password)}
            helperText={fieldErrors.password}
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

          <div className="flex justify-end">
            <RouterLink
              to="/forgot-password"
              state={{ email }}
              className="text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              Forgot password?
            </RouterLink>
          </div>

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
            {loading ? <CircularProgress size={22} color="inherit" /> : "Sign In"}
          </Button>
        </form>
      ) : (
        <form
          onSubmit={otpSent ? handleVerifyOtp : handleRequestOtp}
          className="space-y-4"
        >
          <TextField
            label="Work Email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (otpSent) setOtpSent(false);
            }}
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

          {otpSent && (
            <TextField
              label="6-Digit Login OTP"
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
              helperText={fieldErrors.otp || "Check your inbox for the 6-digit login code"}
            />
          )}

          <Button
            type="submit"
            variant="contained"
            fullWidth
            size="large"
            disabled={loading || (otpSent && otp.length !== 6)}
            sx={{
              py: 1.4,
              background: "linear-gradient(135deg, #3b82f6 0%, #10b981 100%)",
              "&:hover": {
                background: "linear-gradient(135deg, #2563eb 0%, #059669 100%)",
              },
            }}
          >
            {loading ? (
              <CircularProgress size={22} color="inherit" />
            ) : otpSent ? (
              "Verify OTP & Sign In"
            ) : (
              "Send Login OTP"
            )}
          </Button>

          {otpSent && (
            <div className="text-center">
              <Button
                type="button"
                variant="text"
                size="small"
                onClick={handleRequestOtp}
                disabled={loading}
                sx={{ color: "#60a5fa" }}
              >
                Resend Login OTP
              </Button>
            </div>
          )}
        </form>
      )}

      <p className="mt-6 text-center text-sm text-slate-400">
        Don&apos;t have an account?{" "}
        <RouterLink
          to="/signup"
          className="font-semibold text-blue-400 hover:text-blue-300"
        >
          Create one free
        </RouterLink>
      </p>
    </AuthLayout>
  );
}
