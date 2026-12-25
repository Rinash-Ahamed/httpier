import nodemailer from "nodemailer";
import { consumeRateLimits, requestIdentity } from "@/lib/rate-limit";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { siteConfig } from "@/lib/data";
import { isEmail } from "@/lib/email";
import { readCapped } from "@/lib/read-capped";
import { parseContactEnquiry } from "@/lib/contact";
import { createContactEmail } from "@/lib/contact-email";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_BODY_BYTES = 48 * 1024;

function json(body: object, status: number, headers?: Record<string, string>) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return json({ success: false, error: "Please submit through the HTTPier website." }, 403);
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return json({ success: false, error: "Expected a JSON request." }, 415);
  }

  let input: unknown;
  if (!request.body) return json({ success: false, error: "Please complete the contact form." }, 400);
  try {
    const body = await readCapped(request.body, MAX_BODY_BYTES);
    if (!body) return json({ success: false, error: "Your message is too long." }, 413);
    input = JSON.parse(body.toString("utf8"));
  } catch {
    return json({ success: false, error: "Please complete the contact form." }, 400);
  }

  if (input && typeof input === "object" && "website" in input && input.website) {
    return json({ success: false, error: "Unable to submit this enquiry." }, 400);
  }
  const enquiry = parseContactEnquiry(input);
  if (!enquiry) return json({ success: false, error: "Please check your details and accept the Privacy Policy." }, 400);

  try {
    const limit = await consumeRateLimits([
      { key: `contact:ip:${requestIdentity(request.headers)}`, limit: 5, seconds: 300 },
      { key: "contact:global", limit: 100, seconds: 3600 },
    ]);
    if (!limit.allowed) return json({ success: false, error: "Please wait before trying again." }, 429, { "Retry-After": String(limit.retryAfter) });
  } catch {
    return json({ success: false, error: "Enquiries are temporarily unavailable. Please email us directly." }, 503);
  }

  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.replace(/\s/g, "");
  const recipient = process.env.CONTACT_TO_EMAIL?.trim() || siteConfig.email;
  if (!user || !pass || !isEmail(user) || !isEmail(recipient)) {
    console.error("[contact] Email configuration missing or invalid. Check SMTP_USER, SMTP_PASS and CONTACT_TO_EMAIL.");
    return json({ success: false, error: "Email is temporarily unavailable. Please email us directly." }, 503);
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    dnsTimeout: 4000,
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 10000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });

  try {
    const message = createContactEmail(enquiry);
    const logo = await readFile(path.join(process.cwd(), "public", "icon.png"));
    const result = await transporter.sendMail({
      from: { name: "HTTPier Enquiries", address: user },
      to: recipient,
      replyTo: { name: enquiry.name, address: enquiry.email },
      ...message,
      attachments: [{ filename: "httpier.png", content: logo, cid: "httpier-logo", contentDisposition: "inline" }],
    });
    if (!result.accepted?.length) throw new Error("Recipient not accepted");
    return json({ success: true }, 200);
  } catch (error) {
    // Do not log credentials, submitted content, or raw SMTP responses.
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "SEND_FAILED";
    console.error("[contact] Email delivery failed:", /^[A-Z_]+$/.test(code) ? code : "SEND_FAILED");
    return json({ success: false, error: "We couldn't send your enquiry. Please try again or email us directly." }, 502);
  } finally {
    transporter.close();
  }
}
