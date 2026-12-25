import { requireAdmin } from "@/lib/admin-auth";
import { firestore } from "@/lib/firebase-admin";
import { LeadImport } from "@/components/admin/LeadForms";
import { AddProspect, ProspectList } from "@/components/admin/LeadWorkspace";
import type { Lead } from "@/lib/leads";
import { indiaDate } from "@/lib/client-records";
export const metadata = { title: "Business leads", robots: { index: false, follow: false } };

export default async function LeadsPage() {
  await requireAdmin();
  let leads: Lead[];
  try {
    const result = await firestore().collection("leads").orderBy("updatedAt", "desc").limit(200).get();
    leads = result.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as Lead);
  } catch { return <div className="rounded-2xl bg-white p-8"><h1 className="text-2xl font-semibold">Lead workspace unavailable</h1><p className="mt-3 text-sm">Check Firestore configuration and service-account access.</p></div>; }
  const today = indiaDate();
  return <main><header className="rounded-3xl bg-slate-950 p-6 text-white sm:p-9"><p className="text-xs uppercase tracking-widest text-cyan-300">HTTPier opportunity workspace</p><h1 className="mt-3 text-3xl font-semibold">Better-fit prospects. Clear next steps.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">Focus on a niche and area. Verify a real website or workflow need, start a relevant conversation, and quote when there is interest.</p></header><AddProspect /><ProspectList leads={leads} today={today} />
    <details className="mt-8 rounded-2xl border border-slate-200 bg-white p-5"><summary className="cursor-pointer text-sm font-semibold text-slate-700">Additional sourcing tools - CSV import</summary><LeadImport /></details>
  </main>;
}
