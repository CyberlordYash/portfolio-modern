import crypto from "crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "admin-session";

/* There is deliberately no built-in password: this repo is public, so
   without WORKLOG_PASSWORD nobody can log in. */
function getPassword() {
  const password = process.env.WORKLOG_PASSWORD?.trim();
  if (!password) {
    console.error("WORKLOG_PASSWORD is not set, so admin login is disabled.");
    return null;
  }
  return password;
}

function safeEqual(left: string, right: string) {
  const digest = (value: string) => crypto.createHash("sha256").update(value).digest();
  return crypto.timingSafeEqual(digest(left), digest(right));
}

function buildSessionToken() {
  const password = getPassword();
  if (!password) return null;
  return crypto
    .createHmac("sha256", process.env.WORKLOG_SESSION_SECRET?.trim() || password)
    .update(`admin-session::${password}`)
    .digest("hex");
}

export function isValidAdminPassword(password: string) {
  const expected = getPassword();
  return expected !== null && safeEqual(password, expected);
}

export async function isAdminAuthorized() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;

  if (!token) {
    return false;
  }

  const expected = buildSessionToken();
  return expected !== null && safeEqual(token, expected);
}

export async function createAdminSession() {
  const token = buildSessionToken();
  if (!token) return;
  const cookieStore = await cookies();

  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearAdminSession() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}
