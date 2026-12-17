import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getEncryptionKeyBuffer() {
  const seed = env.TOKEN_ENCRYPTION_KEY || env.JWT_ACCESS_SECRET;
  return crypto.createHash("sha256").update(seed).digest();
}

/**
 * Encrypts sensitive strings (such as OAuth access/refresh tokens) using AES-256-GCM.
 * Returns a dot-delimited string: ivHex.authTagHex.cipherHex
 */
export function encryptSecret(plainText) {
  if (!plainText) return null;

  const iv = crypto.randomBytes(IV_LENGTH);
  const key = getEncryptionKeyBuffer();
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(String(plainText), "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString("hex")}.${authTag.toString("hex")}.${encrypted.toString("hex")}`;
}

/**
 * Decrypts a value previously encrypted with encryptSecret().
 */
export function decryptSecret(encoded) {
  if (!encoded) return null;

  const parts = String(encoded).split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted token format");
  }

  const [ivHex, authTagHex, cipherHex] = parts;
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const encrypted = Buffer.from(cipherHex, "hex");
  const key = getEncryptionKeyBuffer();

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}

/**
 * Creates a short-lived signed OAuth state token for CSRF protection.
 */
export function signOAuthState({ userId, provider }) {
  return jwt.sign(
    {
      sub: String(userId),
      provider,
      nonce: crypto.randomBytes(12).toString("hex"),
      type: "oauth_state",
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: "10m" }
  );
}

/**
 * Verifies and decodes an OAuth state token.
 */
export function verifyOAuthState(stateToken, expectedProvider) {
  const payload = jwt.verify(stateToken, env.JWT_ACCESS_SECRET);
  if (payload.type !== "oauth_state" || payload.provider !== expectedProvider) {
    throw new Error("Invalid OAuth state");
  }
  return payload;
}
