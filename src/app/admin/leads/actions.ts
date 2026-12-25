"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { firestore } from "@/lib/firebase-admin";
import { csvHeaders, isLeadId, parseLeadCsv, quoteAmount, validateLead, type Lead, type LeadState } from "@/lib/leads";
import { canContactLead, leadStages } from "@/lib/lead-qualification";
import { indiaDate, validDate } from "@/lib/client-records";

// Email is the persistent deduplication and do-not-contact key.
const leadId = (email: string) => createHash("sha256").update(email).digest("hex");
const newLead = (fields: ReturnType<typeof validateLead>, uid: string | null, now: string) =>
  ({ ...fields, review: "", scope: "", quotePaise: 0, taxRate: 0, validUntil: "", stage: "Researching", status: "New", createdAt: now, updatedAt: now, createdBy: uid });

export async function addLeadAction(_previous: LeadState, form: FormData): Promise<LeadState> {
  const admin = await requireAdmin();
  let lead;
  try { lead = validateLead(Object.fromEntries(csvHeaders.map((key) => [key, form.get(key) ?? ""]))); }
  catch { return { error: "Enter the business name, valid business email, source, contact basis and a full http/https website URL if supplied." }; }
  try {
    const ref = firestore().collection("leads").doc(leadId(lead.email));
    const added = await firestore().runTransaction(async (transaction) => {
      const existing = await transaction.get(ref); if (existing.exists) return false;
      transaction.create(ref, newLead(lead, admin.uid, new Date().toISOString())); return true;
    });
    revalidatePath("/admin/leads");
    return added ? { success: "Prospect added. Open its card to verify the opportunity and plan the next step." } : { error: "This email already exists, including any do-not-contact record. No details were overwritten." };
  } catch { return { error: "Unable to add the prospect. Check Firestore access." }; }
}

export async function qualifyLeadAction(_previous: LeadState, form: FormData): Promise<LeadState> {
  const admin = await requireAdmin();
  const id = form.get("id");
  if (typeof id !== "string" || !isLeadId(id)) return { error: "Invalid prospect." };
  try {
    const read = (key: string, max: number) => { const value = form.get(key); if (typeof value !== "string" || value.length > max) throw new Error("Invalid field"); return value.trim(); };
    const stage = read("stage", 40), followUp = read("followUp", 10), lastContact = read("lastContact", 10);
    if (!leadStages.some((s) => s === stage) || (followUp && !validDate(followUp)) || (lastContact && !validDate(lastContact))) return { error: "Choose a valid pipeline stage and dates." };
    const qualification = { niche: read("niche", 120), location: read("location", 160), need: read("need", 1500), evidence: read("evidence", 1500), nextAction: read("nextAction", 500), followUp, lastContact, stage,
      fit: form.get("fit") === "on", verifiedNeed: form.get("verifiedNeed") === "on", timing: form.get("timing") === "on", verifiedContact: form.get("verifiedContact") === "on", budgetFit: form.get("budgetFit") === "on" };
    const approve = form.get("operation") === "approve-intro";
    await firestore().runTransaction(async (transaction) => {
      const ref = firestore().collection("leads").doc(id), snapshot = await transaction.get(ref);
      if (!snapshot.exists || snapshot.data()?.status === "Opted out") throw new Error("Suppressed");
      const combined = { ...snapshot.data(), ...qualification } as Lead;
      if ((approve || stage === "Ready to contact") && !canContactLead(combined)) throw new Error("Verify contact and need");
      if (approve && form.get("approved") !== "on") throw new Error("Approval required");
      const now = new Date().toISOString();
      transaction.update(ref, { ...qualification, introApprovedAt: approve ? now : null, introApprovedBy: approve ? admin.uid : null, updatedAt: now, updatedBy: admin.uid });
    });
    revalidatePath("/admin/leads"); revalidatePath(`/admin/leads/${id}`);
    return { success: approve ? "Introduction approved. Open the saved draft in your mail app; it has not been sent." : "Qualification and follow-up saved. Previous introduction approval cleared." };
  } catch { return { error: "Unable to save. Verify the business contact, need, evidence and approval, and check the prospect is not opted out." }; }
}

export async function importLeadsAction(_previous: LeadState, form: FormData): Promise<LeadState> {
  const admin = await requireAdmin();
  try {
    if (form.get("permitted") !== "on") return { error: "Confirm you have permission to use this data before importing." };
    const file = form.get("file");
    if (!(file instanceof File) || !file.size || file.size > 100000) return { error: "Choose a CSV file under 100 KB." };
    let leads;
    try { leads = parseLeadCsv(await file.text()); }
    catch (error) { return { error: error instanceof Error ? error.message : "Invalid CSV." }; }
    const db = firestore(); const now = new Date().toISOString();
    const result = await db.runTransaction(async (transaction) => {
      // Reimport never overwrites.
      const unique = new Map(leads.map((lead) => [leadId(lead.email), lead]));
      const entries = [...unique];
      const refs = entries.map(([id]) => db.collection("leads").doc(id));
      const existing = await transaction.getAll(...refs);
      let added = 0;
      entries.forEach(([, lead], index) => {
        if (existing[index].exists) return;
        transaction.create(refs[index], newLead(lead, admin.uid, now));
        added++;
      });
      return added;
    });
    revalidatePath("/admin/leads");
    return { success: `Imported ${result} new leads. Skipped ${leads.length - result} duplicates or previously suppressed contacts.` };
  } catch {
    return { error: "Unable to import. Check the CSV and Firestore access." };
  }
}

export async function updateLeadAction(_previous: LeadState, form: FormData): Promise<LeadState> {
  const admin = await requireAdmin();
  try {
    const id = form.get("id");
    if (typeof id !== "string" || !isLeadId(id)) return { error: "Invalid lead." };
    const operation = form.get("operation");
    const ref = firestore().collection("leads").doc(id);
    if (operation === "suppress") {
      await ref.update({ status: "Opted out", updatedAt: new Date().toISOString(), updatedBy: admin.uid });
    } else {
      const review = form.get("review"), scope = form.get("scope"), validUntil = form.get("validUntil");
      const amount = quoteAmount(form.get("amount")); const taxRate = Number(form.get("taxRate"));
      if (typeof review !== "string" || !review.trim() || review.length > 1500 || typeof scope !== "string" || !scope.trim() || scope.length > 3000 || typeof validUntil !== "string" || !validDate(validUntil) || !Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) return { error: "Complete the review, scope, valid-until date, amount and tax rate." };
      const approved = operation === "approve";
      const today = indiaDate();
      if (approved && validUntil < today) return { error: "Extend the quotation validity before approving it." };
      if (approved && form.get("approved") !== "on") return { error: "Confirm the recipient, terms and permission before preparing an email." };
      await firestore().runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists || snapshot.data()?.status === "Opted out") throw new Error("Suppressed contact");
        if (approved && !canContactLead(snapshot.data() as Lead)) throw new Error("Contact is not qualified");
        const now = new Date().toISOString();
        transaction.update(ref, { review: review.trim(), scope: scope.trim(), validUntil, quotePaise: amount, taxRate, status: approved ? "Prepared" : "Reviewed", updatedAt: now, updatedBy: admin.uid, ...(approved ? { approvedAt: now, approvedBy: admin.uid } : { approvedAt: null, approvedBy: null }) });
      });
    }
    revalidatePath("/admin/leads"); revalidatePath(`/admin/leads/${id}`);
    return { success: operation === "suppress" ? "Contact suppressed. Future imports will not reactivate it." : operation === "approve" ? "Approved. Review the email below and open it in your mail app." : "Draft saved. Any previous approval has been cleared." };
  } catch { return { error: "Unable to save. Check details, Firestore access, and whether the contact has opted out." }; }
}
