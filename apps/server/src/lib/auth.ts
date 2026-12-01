/**
 * Password hashing and admin JWT helpers.
 *
 * Passwords are hashed with bcrypt (cost 12). Tokens are short JWTs that
 * carry only the admin and workspace IDs; everything else is loaded from the
 * database on each request, so a deleted admin loses access immediately.
 */
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env, isTest } from "../config/env.js";

/** Production strength; tests use the minimum so the suite stays fast. */
const BCRYPT_COST = isTest ? 4 : 12;

/** What an admin token contains once verified. */
export interface AdminTokenPayload {
  /** Admin user ID. */
  sub: string;
  workspaceId: string;
}

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signAdminToken(payload: AdminTokenPayload): string {
  return jwt.sign({ workspaceId: payload.workspaceId }, env.JWT_SECRET, {
    subject: payload.sub,
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
    algorithm: "HS256",
  });
}

/** Returns the payload for a valid token, or `null` if it is invalid or expired. */
export function verifyAdminToken(token: string): AdminTokenPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
    if (typeof decoded === "string" || !decoded.sub || typeof decoded.workspaceId !== "string") {
      return null;
    }
    return { sub: decoded.sub, workspaceId: decoded.workspaceId };
  } catch {
    return null;
  }
}
