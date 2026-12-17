import crypto from "node:crypto";
import { env } from "../config/env.js";

// Generate a cryptographically secure 6-digit OTP (e.g., "482910")
export function generateOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

// Compute OTP expiry Date from OTP_EXPIRES_MINUTES
export function getOtpExpiryDate() {
  return new Date(Date.now() + env.OTP_EXPIRES_MINUTES * 60 * 1000);
}

// Hash an OTP or refresh token using SHA-256 before storing in the database
export function hashValue(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

// Safely compare a plain value against a stored SHA-256 hash
export function verifyHashedValue(plainValue, storedHash) {
  if (!plainValue || !storedHash) {
    return false;
  }

  const incomingHash = hashValue(plainValue);
  const incomingBuffer = Buffer.from(incomingHash, "hex");
  const storedBuffer = Buffer.from(storedHash, "hex");

  if (incomingBuffer.length !== storedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(incomingBuffer, storedBuffer);
}
