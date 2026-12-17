import { env } from "../config/env.js";

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

const EMAIL_TEMPLATES = {
  verify_email: {
    subject: "Verify your email address",
    heading: "Email Verification",
    message: "Thank you for signing up! Use the OTP below to verify your email address:",
  },
  login: {
    subject: "Your login OTP",
    heading: "Login Verification",
    message: "Use the OTP below to log in to your account:",
  },
  reset_password: {
    subject: "Reset your password",
    heading: "Password Reset",
    message: "We received a request to reset your password. Use the OTP below to continue:",
  },
};

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Send an OTP email using Brevo's Transactional Email API.
 * Docs: https://developers.brevo.com/reference/sendtransacemail
 */
export async function sendOtpEmail({ toEmail, toName, otp, purpose }) {
  const template = EMAIL_TEMPLATES[purpose] || EMAIL_TEMPLATES.verify_email;
  const safeName = escapeHtml(toName || "there");

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 8px;">
      <h2 style="color: #111827; margin-top: 0;">${template.heading}</h2>
      <p style="color: #374151;">Hi ${safeName},</p>
      <p style="color: #374151;">${template.message}</p>
      <div style="background: #f3f4f6; padding: 16px; text-align: center; border-radius: 6px; margin: 20px 0;">
        <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #111827;">${otp}</span>
      </div>
      <p style="color: #6b7280; font-size: 14px;">
        This OTP is valid for ${env.OTP_EXPIRES_MINUTES} minutes. If you did not request this, you can safely ignore this email.
      </p>
    </div>
  `;

  const response = await fetch(BREVO_API_URL, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": env.BREVO_API_KEY,
    },
    body: JSON.stringify({
      sender: {
        name: env.BREVO_SENDER_NAME,
        email: env.BREVO_SENDER_EMAIL,
      },
      to: [
        {
          email: toEmail,
          name: toName || toEmail,
        },
      ],
      subject: template.subject,
      htmlContent,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Brevo email failed (${response.status}): ${errorBody}`);
  }

  return response.json();
}
