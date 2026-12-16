import crypto from "crypto";
import { z } from "zod";

export const SESSION_COOKIE_NAME = "library_session_token";
export const DEVICE_COOKIE_NAME = "library_device_id";

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function generateRecoveryCode(): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = crypto.randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

export const rollNumberSchema = z
  .string()
  .trim()
  .min(1, "Please enter your roll number.")
  .max(40, "Roll number must be 40 characters or fewer.")
  .regex(/^[A-Za-z0-9/_-]+$/, "Roll number contains invalid characters.");

export const studentNameSchema = z
  .string()
  .trim()
  .min(2, "Full name must be at least 2 characters.")
  .max(100, "Name must be 100 characters or fewer.");

export const seatNumberSchema = z
  .string()
  .trim()
  .min(1, "Seat number is required.")
  .max(20, "Seat number must be 20 characters or fewer.")
  .regex(/^[A-Za-z0-9-]+$/, "Seat number may only contain letters, numbers, and hyphens.");

export const adminReasonSchema = z
  .string()
  .trim()
  .min(3, "Please provide a brief reason (at least 3 characters).")
  .max(300, "Reason must be 300 characters or fewer.");

export const uuidSchema = z.string().uuid("Invalid identifier format.");

export function sanitizeText(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}
