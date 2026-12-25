import "server-only";
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { firestore } from "@/lib/firebase-admin";

type Rule = { key: string; limit: number; seconds: number };
type Bucket = { count: number; until: number };
const local = new Map<string, Bucket>();

export function requestIdentity(headers: Pick<Headers, "get">) {
  // Only trust Vercel's overwritten header on Vercel; never browser-supplied XFF.
  const ip = process.env.VERCEL === "1" ? headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() : "local";
  return ip && (ip === "local" || isIP(ip)) ? ip : "unknown";
}

export async function consumeRateLimits(rules: Rule[]): Promise<{ allowed: boolean; retryAfter: number }> {
  const now = Date.now();
  const ids = rules.map((rule) => createHash("sha256").update(rule.key).digest("hex"));
  const evaluate = (buckets: (Bucket | undefined)[]) => {
    const active = buckets.map((bucket) => bucket && bucket.until > now ? bucket : undefined);
    const blocked = active.map((bucket, i) => bucket && bucket.count >= rules[i].limit ? Math.ceil((bucket.until - now) / 1000) : 0);
    return { active, retryAfter: Math.max(0, ...blocked) };
  };
  if (process.env.NODE_ENV !== "production") {
    for (const [key, bucket] of local) if (bucket.until <= now) local.delete(key);
    const { active, retryAfter } = evaluate(ids.map((id) => local.get(id)));
    if (retryAfter) return { allowed: false, retryAfter };
    ids.forEach((id, i) => local.set(id, { count: (active[i]?.count ?? 0) + 1, until: active[i]?.until ?? now + rules[i].seconds * 1000 }));
    return { allowed: true, retryAfter: 0 };
  }
  // Production is shared across functions/instances and fails closed on DB errors.
  const db = firestore();
  const refs = ids.map((id) => db.collection("_rateLimits").doc(id));
  return db.runTransaction(async (transaction) => {
    const snapshots = await transaction.getAll(...refs);
    const { active, retryAfter } = evaluate(snapshots.map((snapshot) => snapshot.exists ? snapshot.data() as Bucket : undefined));
    if (retryAfter) return { allowed: false, retryAfter };
    refs.forEach((ref, i) => {
      const until = active[i]?.until ?? now + rules[i].seconds * 1000;
      transaction.set(ref, { count: (active[i]?.count ?? 0) + 1, until, expiresAt: new Date(until) });
    });
    return { allowed: true, retryAfter: 0 };
  });
}
