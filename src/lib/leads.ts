import { parseInr } from "@/lib/client-records";
import { isEmail } from "@/lib/email";
import { emailSignature } from "@/lib/lead-qualification";

export type Lead = {
  id: string; company: string; email: string; cin: string; website: string;
  source: string; permission: string; review: string; scope: string;
  quotePaise: number; taxRate: number; validUntil: string;
  status: "New" | "Reviewed" | "Prepared" | "Opted out";
  createdAt: string; updatedAt: string;
  niche?: string; location?: string; need?: string; evidence?: string;
  fit?: boolean; verifiedNeed?: boolean; timing?: boolean; verifiedContact?: boolean; budgetFit?: boolean;
  stage?: string; nextAction?: string; followUp?: string; lastContact?: string;
  introApprovedAt?: string | null;
};
export { leadStages, leadScore, canContactLead, introEmail } from "@/lib/lead-qualification";
export type LeadState = { error?: string; success?: string };
export const isLeadId = (id: string) => /^[a-f0-9]{64}$/.test(id);
export const csvHeaders = ["company", "email", "cin", "website", "source", "permission"];

// Small RFC4180-style parser: handles quoted commas, escaped quotes and CRLF.
export function parseLeadCsv(input: string) {
  if (input.length > 100000) throw new Error("CSV must be under 100 KB.");
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false;
  const text = input.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else if (!quoted && cell.length) throw new Error("Invalid CSV quoting.");
      else quoted = !quoted;
    } else if (!quoted && (ch === "," || ch === "\n" || ch === "\r")) {
      row.push(cell.trim()); cell = "";
      if (ch !== ",") { if (row.some(Boolean)) rows.push(row); row = []; if (ch === "\r" && text[i + 1] === "\n") i++; }
    } else cell += ch;
  }
  if (quoted) throw new Error("Unclosed CSV quote.");
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  const header = rows.shift()?.map((s) => s.toLowerCase());
  if (!header || header.join(",") !== csvHeaders.join(",")) throw new Error(`Use these CSV columns in order: ${csvHeaders.join(",")}`);
  if (!rows.length || rows.length > 100) throw new Error("Import between 1 and 100 leads at a time.");
  return rows.map((r, i) => {
    if (r.length !== csvHeaders.length) throw new Error(`Row ${i + 2}: incorrect column count.`);
    return validateLead(Object.fromEntries(csvHeaders.map((key, index) => [key, r[index]])));
  });
}

export function validateLead(value: Record<string, unknown>) {
  const read = (key: string, max: number) => {
    const field = value[key];
    if (typeof field !== "string" || field.length > max) throw new Error(`Check ${key} and its length.`);
    return field.trim();
  };
  const company = read("company", 160), email = read("email", 254).toLowerCase();
  const cin = read("cin", 40).toUpperCase(), website = read("website", 500);
  const source = read("source", 500), permission = read("permission", 1000);
  if (!company || !isEmail(email)) throw new Error("A company name and valid business email are required.");
  if (!source || !permission) throw new Error("Record the lead source and contact permission/basis for every lead.");
  if (website) { const url = new URL(website); if (!["https:", "http:"].includes(url.protocol)) throw new Error("Website must use http or https."); }
  return { company, email, cin, website, source, permission };
}

export function quoteAmount(value: unknown) {
  const amount = parseInr(value);
  if (amount === null || amount <= 0) throw new Error("Enter a quotation amount greater than zero, with up to two decimals.");
  return amount;
}

export function quoteEmail(lead: Lead) {
  const format = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
  const tax = Math.round(lead.quotePaise * lead.taxRate / 100);
  return {
    subject: `Website proposal for ${lead.company} | HTTPier`,
    body: `Hello ${lead.company} team,\n\nI’m Rinash from HTTPier. We build websites and digital products for businesses.\n\n${lead.review}\n\nProposed scope:\n${lead.scope}\n\nQuotation: ${format(lead.quotePaise)}\nGST / tax (${lead.taxRate}%): ${format(tax)}\nTotal: ${format(lead.quotePaise + tax)}\nValid until: ${lead.validUntil}\n\nThis is a proposal, not an invoice or payment demand. Scope, delivery schedule, payment milestones and support terms will be agreed before work starts.\n\nIf this is relevant, reply and we can discuss the next step. If you prefer no further contact, reply “unsubscribe” and we will stop contacting you.\n\n${emailSignature}`,
  };
}
