import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { pool } from "./db";

export type Role = "admin" | "manager" | "viewer";
export type User = { id: string; name: string; email: string; role: Role };

export const SESSION_COOKIE = "stockalert_session";
export const SESSION_DAYS = 7;
export const MAX_FAILURES = 10;
export const FAILURE_WINDOW_MINUTES = 15;

export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export async function userForToken(token: string | undefined) {
  if (!token) return null;
  const { rows } = await pool.query<User>(
    `SELECT u.id, u.name, u.email, u.role FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND u.active`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

/** The signed-in user for the current request, or null. */
export async function currentUser(): Promise<User | null> {
  const store = await cookies();
  return userForToken(store.get(SESSION_COOKIE)?.value);
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await pool.query("DELETE FROM sessions WHERE expires_at < now()");
  await pool.query(
    `INSERT INTO sessions(token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(days => $3))`,
    [hashToken(token), userId, SESSION_DAYS],
  );
  return token;
}

export const cookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.COOKIE_SECURE === "true",
  path: "/",
  maxAge: SESSION_DAYS * 86400,
});

export const can = {
  edit: (u: User) => u.role === "admin" || u.role === "manager",
  administer: (u: User) => u.role === "admin",
};
