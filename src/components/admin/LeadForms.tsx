"use client";

import { useActionState } from "react";
import { importLeadsAction, updateLeadAction } from "@/app/admin/leads/actions";
import { submitKeepingValues, useResetOnSuccess } from "@/hooks/formActions";
import { canContactLead, quoteEmail, type Lead, type LeadState } from "@/lib/leads";
const field = "mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-base focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100";
const button = "rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50";
function Notice({ state }: { state: LeadState }) { return state.error ? <p role="alert" className="mt-4 text-sm text-red-700">{state.error}</p> : state.success ? <p role="status" className="mt-4 text-sm text-blue-800">{state.success}</p> : null; }

export function LeadImport() {
  const [state, action, pending] = useActionState(importLeadsAction, {});
  const formRef = useResetOnSuccess(state);
  return <form ref={formRef} action={action} onSubmit={submitKeepingValues(action)} className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
    <h2 className="text-xl font-semibold">Import permitted business leads</h2>
    <p className="mt-2 text-sm leading-6 text-slate-600">CSV only, up to 100 rows and 100 KB. Email addresses are deduplicated; existing records and opt-outs are preserved.</p>
    <p className="mt-3 break-words rounded-lg bg-slate-50 p-3 font-mono text-xs">company,email,cin,website,source,permission</p>
    <a href="/lead-import-template.csv" download className="mt-2 inline-block text-sm font-medium text-blue-700 underline underline-offset-4">Download sample CSV (fictional data)</a>
    <p className="mt-2 text-xs leading-5 text-slate-500">Use full http/https website addresses, or leave the website blank. CIN is optional. Source and permission/basis must describe where the data came from and why contact is permitted; public availability alone is not consent.</p>
    <label className="mt-4 block text-sm font-medium">Lead CSV<input name="file" type="file" accept=".csv,text/csv" required className={field} /></label>
    <label className="my-4 flex items-start gap-2 text-sm leading-6"><input name="permitted" type="checkbox" required className="mt-1 size-4 shrink-0 accent-blue-600" />I have permission to use this data and have reviewed the applicable outreach requirements.</label>
    <button disabled={pending} className={button}>{pending ? "Importing..." : "Import leads"}</button><Notice state={state} />
  </form>;
}

export function LeadEditor({ lead }: { lead: Lead }) {
  const [state, action, pending] = useActionState(updateLeadAction, {});
  const email = quoteEmail(lead);
  const mailto = `mailto:${lead.email}?subject=${encodeURIComponent(email.subject)}&body=${encodeURIComponent(email.body)}`;
  return <div className="mt-6 grid min-w-0 gap-5 lg:grid-cols-2">
    <form key={lead.updatedAt} action={action} onSubmit={submitKeepingValues(action)} className="min-w-0 rounded-2xl bg-white p-5 sm:p-7">
      <input type="hidden" name="id" value={lead.id} />
      <fieldset disabled={pending || lead.status === "Opted out"} className="space-y-4">
        <label className="block text-sm font-medium">Website/business review<textarea name="review" rows={3} maxLength={1500} defaultValue={lead.review} className={field} placeholder="Record verified observations. Do not claim the company has no website unless you checked." /></label>
        <label className="block text-sm font-medium">Proposed scope<textarea name="scope" rows={5} maxLength={3000} defaultValue={lead.scope} className={field} placeholder="Pages, deliverables, exclusions, timeline and support terms" /></label>
        <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">Quote amount before tax (INR)<input type="number" name="amount" min="0.01" step="0.01" defaultValue={lead.quotePaise / 100 || ""} className={field} /></label><label className="text-sm font-medium">Tax %<input type="number" name="taxRate" min="0" max="100" step="0.01" defaultValue={lead.taxRate} className={field} /></label></div>
        <label className="block text-sm font-medium">Valid until<input type="date" name="validUntil" defaultValue={lead.validUntil} className={field} /></label>
        <label className="flex items-start gap-2 text-sm leading-6"><input type="checkbox" name="approved" className="mt-1 size-4 shrink-0 accent-blue-600" />I reviewed the business email, permission/basis, observations, scope and pricing, and approve preparing this quotation for outreach.</label>
        <div className="flex flex-wrap gap-2"><button name="operation" value="save" className={button}>Save draft</button><button name="operation" value="approve" className={button}>Approve email draft</button></div>
      </fieldset>
      <Notice state={state} />
    </form>
    <section className="min-w-0 rounded-2xl border border-blue-100 bg-white p-5 sm:p-7"><h2 className="text-xl font-semibold">Quotation email preview</h2><p className="mt-3 break-words text-sm font-medium">{email.subject}</p><pre className="mt-4 whitespace-pre-wrap break-words font-sans text-sm leading-6 text-slate-600">{email.body}</pre>
      {lead.status === "Prepared" && canContactLead(lead) && <a href={mailto} className={`${button} mt-5 inline-block`}>Open approved draft in mail app</a>}
      <p className="mt-4 text-xs leading-5 text-slate-500">Only the saved, approved version can be opened. Save and approve again after any edits. HTTPier does not send this email or track delivery. Register unsubscribe replies here before further contact. Long drafts may exceed your mail app’s link limits.</p>
    </section>
  </div>;
}
