import { siteConfig } from "@/lib/data";

export function adminEmail() {
  return (process.env.FIREBASE_ADMIN_EMAIL || siteConfig.email).trim().toLowerCase();
}
