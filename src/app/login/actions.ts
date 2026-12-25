"use server";

import { cookies, headers } from "next/headers";
import { adminEmail } from "@/lib/admin-email";
import { consumeRateLimits, requestIdentity } from "@/lib/rate-limit";
import { redirect } from "next/navigation";
import {
  SESSION_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
} from "@/lib/admin-session";
import { firebaseAuth, isAllowedAdmin, isFirebaseConfigured } from "@/lib/firebase-admin";

export type LoginState = {
  error?: string;
  success?: string;
};

export async function resetAdminPasswordAction(): Promise<LoginState> {
  const apiKey = process.env.FIREBASE_WEB_API_KEY;
  if (!apiKey || !isFirebaseConfigured()) return { error: "Password reset is not configured on the server yet." };
  try {
    const limit = await consumeRateLimits([
      { key: `reset:ip:${requestIdentity(await headers())}`, limit: 3, seconds: 900 },
      { key: "reset:admin:minute", limit: 1, seconds: 60 },
      { key: "reset:admin:hour", limit: 5, seconds: 3600 },
    ]);
    if (!limit.allowed) return { error: "Please wait a minute or longer before requesting another reset email." };
    // Never accept a recipient from the browser or send to a different address.
    const email = adminEmail();
    const account = await firebaseAuth().getUserByEmail(email);
    if (!isAllowedAdmin(account) || account.disabled) return { error: "Unable to reset the admin password. Please check the admin account configuration." };
    const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestType: "PASSWORD_RESET", email }),
      cache: "no-store", signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return { error: "Unable to send the reset email. Please try again later or check Firebase Authentication settings." };
    return { success: "Password reset requested. Check your admin email inbox and spam folder for the reset link." };
  } catch {
    return { error: "Unable to request a password reset. Please check Firebase configuration and try again shortly." };
  }
}

export async function loginAction(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const apiKey = process.env.FIREBASE_WEB_API_KEY;
  const email = formData.get("email");
  const password = formData.get("password");

  if (!apiKey || !isFirebaseConfigured()) {
    return { error: "Firebase admin access has not been configured on the server yet." };
  }

  if (typeof email !== "string" || typeof password !== "string" || email.length > 254 || !password || password.length > 4096) {
    return { error: "Enter your admin email and password." };
  }

  let token: string;
  try {
    const limit = await consumeRateLimits([
      { key: `login:ip:${requestIdentity(await headers())}`, limit: 10, seconds: 900 },
    ]);
    if (!limit.allowed) return { error: "Too many sign-in attempts. Please try again in 15 minutes." };
    const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), password, returnSecureToken: true }),
      cache: "no-store", signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return { error: "Unable to sign in. Check your admin credentials and try again." };
    const result = await response.json() as { idToken?: string };
    if (!result.idToken) return { error: "Unable to sign in. Please try again." };
    const identity = await firebaseAuth().verifyIdToken(result.idToken, true);
    if (!isAllowedAdmin(identity) || Date.now() / 1000 - identity.auth_time > 300) {
      return { error: "This account does not have admin access." };
    }
    token = await firebaseAuth().createSessionCookie(result.idToken, { expiresIn: SESSION_DURATION_SECONDS * 1000 });
  } catch {
    return { error: "Unable to reach the sign-in service. Please try again shortly." };
  }
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: SESSION_DURATION_SECONDS,
    path: "/",
  });

  redirect("/admin/clients");
}

export async function logoutAction() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  cookieStore.delete(SESSION_COOKIE_NAME);
  if (token && isFirebaseConfigured()) {
    try {
      const identity = await firebaseAuth().verifySessionCookie(token);
      await firebaseAuth().revokeRefreshTokens(identity.uid);
    } catch { /* Expired sessions are already signed out locally. */ }
  }
  redirect("/login");
}
