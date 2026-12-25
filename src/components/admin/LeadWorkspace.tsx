"use client";

import Link from "next/link";
import { submitKeepingValues, useResetOnSuccess } from "@/hooks/formActions";
import { useActionState, useState } from "react";
import { addLeadAction, qualifyLeadAction, updateLeadAction } from "@/app/admin/leads/actions";
import type { Lead } from "@/lib/leads";
import { canContactLead, introEmail, leadScore, leadStages } from "@/lib/lead-qualification";
const field = "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-base outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const button = "rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50";

export function AddProspect() {
  const [state, action, pending] = useActionState(addLeadAction, {});
  const formRef = useResetOnSuccess(state);
  return <details className="mt-6 rounded-2xl border border-blue-100 bg-white p-5 sm:p-7"><summary className="cursor-pointer text-lg font-semibold text-blue-800">Add a qualified prospect</summary><p className="mt-2 text-sm leading-6 text-slate-600">Start with a business you researched. Add its business email, source and contact basis, then open its card to qualify it. No messages are sent.</p><form ref={formRef} action={action} onSubmit={submitKeepingValues(action)} className="mt-4 grid gap-4 sm:grid-cols-2">
    {[["company", "Business name", true], ["email", "Business email", true], ["website", "Website (https://...)", false], ["source", "Source (referral, enquiry, public business page)", true]].map(([name, label, required]) => <label key={String(name)} className="text-sm font-medium">{label}<input name={String(name)} type={name === "email" ? "email" : name === "website" ? "url" : "text"} required={Boolean(required)} maxLength={name === "company" ? 160 : name === "email" ? 254 : 500} className={field} /></label>)}
    <label className="text-sm font-medium sm:col-span-2">Contact permission / basis<textarea name="permission" required maxLength={1000} rows={2} className={field} placeholder="Record the source and why this contact is appropriate. Public availability alone is not consent." /></label>
    <button disabled={pending} className={`${button} sm:col-span-2`}>{pending ? "Adding..." : "Add prospect"}</button>
    {(state.error || state.success) && <p role={state.error ? "alert" : "status"} className={`text-sm sm:col-span-2 ${state.error ? "text-red-700" : "text-blue-800"}`}>{state.error || state.success}</p>}
  </form></details>;
}

export function ProspectList({ leads, today }: { leads: Lead[]; today: string }) {
  const [query, setQuery] = useState(""), [filter, setFilter] = useState("Active"), [order, setOrder] = useState("Priority");
  const active = leads.filter((l) => l.status !== "Opted out" && !["Won", "Lost"].includes(l.stage || ""));
  const due = (l: Lead) => Boolean(l.followUp && l.followUp <= today && active.includes(l));
  const matchesFilter = (lead: Lead) => {
    if (filter === "All") return true;
    if (filter === "Active") return active.includes(lead);
    if (filter === "Due") return due(lead);
    if (filter === "Opted out") return lead.status === "Opted out";
    return lead.status !== "Opted out" && (lead.stage || "Researching") === filter;
  };
  const visible = leads.filter((l) => [l.company, l.email, l.niche, l.location, l.need].join(" ").toLowerCase().includes(query.toLowerCase()) && matchesFilter(l)).sort((a, b) => order === "Follow-up" ? (a.followUp || "9999").localeCompare(b.followUp || "9999") : order === "Recent" ? b.updatedAt.localeCompare(a.updatedAt) : leadScore(b) - leadScore(a));
  return <section className="mt-6"><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Active prospects", active.length], ["Ready for review", active.filter((l) => canContactLead(l)).length], ["Follow-ups due", active.filter(due).length], ["Won", leads.filter((l) => l.stage === "Won" && l.status !== "Opted out").length]].map(([label, count]) => <div key={label} className="rounded-2xl bg-white p-5"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-2xl font-semibold text-blue-700">{count}</p></div>)}</div>
    <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto_auto]"><label><span className="sr-only">Search prospects</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search business, niche, city or need" className={field} /></label><label><span className="sr-only">Pipeline filter</span><select value={filter} onChange={(e) => setFilter(e.target.value)} className={field}>{["Active", "Due", "All", ...leadStages, "Opted out"].map((s) => <option key={s}>{s}</option>)}</select></label><label><span className="sr-only">Sort prospects</span><select value={order} onChange={(e) => setOrder(e.target.value)} className={field}>{["Priority", "Follow-up", "Recent"].map((s) => <option key={s}>{s}</option>)}</select></label></div>
    <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{visible.map((lead) => <Link key={lead.id} href={`/admin/leads/${lead.id}`} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-blue-400"><div className="flex flex-wrap justify-between gap-2 text-xs font-semibold"><span className={lead.status === "Opted out" ? "text-red-700" : "text-blue-700"}>{lead.status === "Opted out" ? "Do not contact" : lead.stage || "Researching"}</span><span className="text-slate-500">Fit checklist {leadScore(lead)}/100</span></div><h2 className="mt-3 break-words text-xl font-semibold">{lead.company}</h2><p className="mt-1 text-xs text-slate-500">{[lead.niche, lead.location].filter(Boolean).join(" · ") || "Niche and location not recorded"}</p><p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-700">{lead.need || "Record a verified business problem before outreach."}</p><p className="mt-3 break-all text-xs text-slate-500">{lead.email}</p><div className="mt-4 border-t border-slate-100 pt-3 text-xs"><p className={due(lead) ? "font-semibold text-amber-700" : "text-slate-500"}>Follow-up: {lead.followUp || "Not scheduled"}{due(lead) ? " - due" : ""}</p><p className="mt-1 break-words text-slate-600">{lead.nextAction || "Next step not set"}</p></div></Link>)}</div>
    {!visible.length && <p className="mt-5 rounded-2xl bg-white p-8 text-center text-sm text-slate-500">No prospects match. Add a researched business or change the filters.</p>}<p className="mt-4 text-xs leading-5 text-slate-500">Up to 200 recently updated records. Checklist: service fit, evidenced need, current timing, verified business contact, and budget fit - 20 points each. This is your assessment, not a conversion prediction.</p>
  </section>;
}

export function QualificationForm({ lead }: { lead: Lead }) {
  const [state, action, pending] = useActionState(qualifyLeadAction, {});
  const [suppression, suppressAction, suppressPending] = useActionState(updateLeadAction, {});
  const email = introEmail(lead);
  return <section className="mt-6 rounded-2xl border border-blue-100 bg-white p-5 sm:p-7"><h2 className="text-xl font-semibold">Qualify the opportunity</h2><p className="mt-2 text-sm leading-6 text-slate-600">Prioritise real business problems. Confirm facts and contact details yourself. A registration date alone does not make a prospect qualified.</p><form key={lead.updatedAt} action={action} onSubmit={submitKeepingValues(action)} className="mt-5"><input type="hidden" name="id" value={lead.id} /><fieldset disabled={pending || lead.status === "Opted out"} className="grid gap-4 sm:grid-cols-2">
    {[["niche", "Business niche", 120], ["location", "City / area", 160]].map(([key, label, max]) => <label key={key} className="text-sm font-medium">{label}<input name={String(key)} maxLength={Number(max)} defaultValue={lead[key as "niche" | "location"] || ""} className={field} /></label>)}
    <label className="text-sm font-medium sm:col-span-2">Verified problem / opportunity (included in introduction)<textarea name="need" rows={3} maxLength={1500} defaultValue={lead.need || ""} className={field} placeholder="Specific, respectful observation and how HTTPier could help" /></label>
    <label className="text-sm font-medium sm:col-span-2">Evidence / source and date checked (internal only)<textarea name="evidence" rows={2} maxLength={1500} defaultValue={lead.evidence || ""} className={field} placeholder="Official business URL, page tested, issue observed, date verified" /></label>
    <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">{[["fit", "Matches an HTTPier service"], ["verifiedNeed", "Need verified with evidence above"], ["timing", "Current buying/expansion signal confirmed"], ["verifiedContact", "Business email ownership/source checked"], ["budgetFit", "Budget fit confirmed through conversation"]].map(([key, label]) => <label key={key} className="flex items-start gap-2 text-sm leading-5"><input type="checkbox" name={key} defaultChecked={Boolean(lead[key as "fit"])} className="mt-0.5 size-4 shrink-0 accent-blue-600" />{label}</label>)}</div>
    <label className="text-sm font-medium">Pipeline stage<select name="stage" defaultValue={lead.stage || "Researching"} className={field}>{leadStages.map((s) => <option key={s}>{s}</option>)}</select></label>
    <label className="text-sm font-medium">Next action<input name="nextAction" maxLength={500} defaultValue={lead.nextAction || ""} className={field} placeholder="Send relevant case study, arrange discovery call..." /></label>
    <label className="text-sm font-medium">Follow-up date<input type="date" name="followUp" defaultValue={lead.followUp || ""} className={field} /></label>
    <label className="text-sm font-medium">Last contacted (manual)<input type="date" name="lastContact" defaultValue={lead.lastContact || ""} className={field} /></label>
    <label className="flex items-start gap-2 text-sm leading-6 sm:col-span-2"><input type="checkbox" name="approved" className="mt-1 size-4 shrink-0 accent-blue-600" />I reviewed the saved introduction, recipient and contact basis, and approve preparing this individual message.</label>
    <div className="flex flex-wrap gap-2 sm:col-span-2"><button name="operation" value="save" className={button}>Save qualification</button><button name="operation" value="approve-intro" className={button}>Approve introduction</button></div>
  </fieldset>{(state.error || state.success) && <p role={state.error ? "alert" : "status"} className={`mt-4 text-sm ${state.error ? "text-red-700" : "text-blue-800"}`}>{state.error || state.success}</p>}</form>
    <details className="mt-5 rounded-xl bg-slate-50 p-4" open={Boolean(lead.introApprovedAt)}><summary className="cursor-pointer text-sm font-semibold">Introduction preview - no quotation required</summary><p className="mt-3 text-sm font-medium">{email.subject}</p><pre className="mt-3 whitespace-pre-wrap break-words font-sans text-sm leading-6 text-slate-600">{email.body}</pre>{lead.introApprovedAt && canContactLead(lead) && <a href={`mailto:${lead.email}?subject=${encodeURIComponent(email.subject)}&body=${encodeURIComponent(email.body)}`} className={`${button} mt-4 inline-block`}>Open approved introduction</a>}<p className="mt-3 text-xs leading-5 text-slate-500">Opens only the saved approved version. Nothing is sent or tracked automatically. Record contacts and unsubscribe replies manually. Saving qualification clears introduction approval.</p></details>
    {lead.status !== "Opted out" && <form action={suppressAction} className="mt-5 border-t border-slate-100 pt-4"><input type="hidden" name="id" value={lead.id} /><input type="hidden" name="operation" value="suppress" /><button disabled={suppressPending} className="min-h-11 text-sm font-medium text-red-700 underline underline-offset-4">Mark opted out / Do not contact</button>{suppression.error && <p role="alert" className="mt-2 text-sm text-red-700">{suppression.error}</p>}</form>}
  </section>;
}
