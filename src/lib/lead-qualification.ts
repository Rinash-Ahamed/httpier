import type { Lead } from "@/lib/leads";
import { siteConfig } from "@/lib/data";

// Shared plain data/helpers: safe to import directly in browser and server code.
export const leadStages = ["Researching", "Ready to contact", "Contacted", "Replied", "Proposal", "Won", "Lost"] as const;

export const emailSignature = `Rinash Ahamed\nHTTPier | ${siteConfig.url}\n${siteConfig.phoneDisplay}`;

export function leadScore(lead: Lead) {
  if (lead.status === "Opted out") return 0;
  return [lead.fit, lead.verifiedNeed && Boolean(lead.need?.trim()) && Boolean(lead.evidence?.trim()), lead.timing, lead.verifiedContact, lead.budgetFit].filter(Boolean).length * 20;
}

export function canContactLead(lead: Lead) {
  return lead.status !== "Opted out" && Boolean(lead.email && lead.permission?.trim() && lead.verifiedContact && lead.verifiedNeed && lead.need?.trim() && lead.evidence?.trim());
}

export function introEmail(lead: Lead) {
  return { subject: `A website idea for ${lead.company} | HTTPier`, body: `Hello ${lead.company} team,\n\nI'm Rinash, founder of HTTPier. We build websites and digital products for businesses.\n\n${lead.need || "[Add a verified business need before outreach.]"}\n\nWe may be able to help with a clearer, easier-to-use digital experience. Would you be open to a short conversation about your priorities? I can share relevant work first: https://httpier.in/work\n\nIf this is not relevant, no problem. Reply "unsubscribe" if you prefer no further contact.\n\n${emailSignature}` };
}
