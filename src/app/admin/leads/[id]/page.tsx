import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { firestore } from "@/lib/firebase-admin";
import { LeadEditor } from "@/components/admin/LeadForms";
import { QualificationForm } from "@/components/admin/LeadWorkspace";
import { isLeadId, type Lead } from "@/lib/leads";
export const metadata = { title: "Lead review & quotation", robots: { index: false, follow: false } };
export default async function LeadPage({ params }: PageProps<"/admin/leads/[id]">) {
  await requireAdmin(); const { id } = await params;
  if (!isLeadId(id)) notFound();
  const doc = await firestore().collection("leads").doc(id).get(); if (!doc.exists) notFound();
  const lead = { ...doc.data(), id: doc.id } as Lead;
  return <main><Link href="/admin/leads" className="text-sm text-blue-700">Back to leads</Link><header className="mt-4 rounded-3xl bg-slate-950 p-6 text-white"><p className="text-xs font-semibold text-cyan-300">{lead.status === "Opted out" ? "Do not contact" : lead.stage || "Researching"}</p><h1 className="mt-3 break-words text-3xl font-semibold">{lead.company}</h1><p className="mt-2 break-all text-sm">{lead.email}</p><dl className="mt-5 grid gap-3 text-xs leading-5 sm:grid-cols-2"><div><dt className="text-slate-400">Source</dt><dd className="break-words">{lead.source}</dd></div><div><dt className="text-slate-400">Contact permission / basis</dt><dd className="break-words">{lead.permission}</dd></div><div><dt className="text-slate-400">Website (manual review only)</dt><dd className="break-all">{lead.website || "Not supplied - not verified"}</dd></div><div><dt className="text-slate-400">CIN</dt><dd>{lead.cin || "Not supplied"}</dd></div></dl></header><QualificationForm lead={lead} /><details className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"><summary className="cursor-pointer text-lg font-semibold">Quotation - when the prospect is interested</summary><LeadEditor lead={lead} /></details></main>;
}
