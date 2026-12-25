import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const require = createRequire(import.meta.url);
function load(file, mocks = {}) {
  const mod = { exports: {} };
  const compiled = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  new Function("require", "module", "exports", compiled)((id) => {
    if (id in mocks) return mocks[id];
    if (id.startsWith("@/")) return load(`src/${id.slice(2)}.ts`, mocks);
    return require(id);
  }, mod, mod.exports);
  return mod.exports;
}
const leads = load("src/lib/leads.ts");
const header = "company,email,cin,website,source,permission\r\n";
test("CSV import validates provenance, quoting, bounds, email and website protocols", () => {
  const rows = leads.parseLeadCsv(header + '"Example, Ltd",OWNER@EXAMPLE.COM,,https://example.com,Referral,Requested proposal');
  assert.equal(rows[0].company, "Example, Ltd");
  assert.equal(rows[0].email, "owner@example.com");
  assert.throws(() => leads.parseLeadCsv(header + 'Company,owner@example.com,,,,'), /source|permission/);
  assert.throws(() => leads.parseLeadCsv(header + 'Company,owner@example.com,,javascript:alert(1),Referral,Requested'), /http/);
  assert.throws(() => leads.parseLeadCsv(header + 'Company,bad-email,,,Referral,Requested'), /email/);
  assert.throws(() => leads.parseLeadCsv(header + '"Unclosed'), /Unclosed/);
  assert.throws(() => leads.parseLeadCsv(header + 'Company,owner@example.com,,,Referral,Requested\n'.repeat(101)), /100/);
  assert.throws(() => leads.quoteAmount("-1"));
});
test("quotation draft personalizes scope and includes transparent tax and opt-out language", () => {
  const email = leads.quoteEmail({ company: "Example", review: "Requested a new website.", scope: "Five-page website", quotePaise: 1000000, taxRate: 18, validUntil: "2026-12-20" });
  assert.match(email.subject, /Example/);
  assert.match(email.body, /11,800/);
  assert.match(email.body, /unsubscribe/);
  assert.match(email.body, /not an invoice or payment demand/);
});

test("qualification checklist is transparent, evidence-backed, and blocks opted-out contacts", () => {
  const lead = { company: "Example", email: "owner@example.com", permission: "Requested information", status: "New", fit: true, verifiedNeed: true, timing: true, verifiedContact: true, budgetFit: true };
  assert.equal(leads.leadScore(lead), 80);
  assert.equal(leads.canContactLead(lead), false);
  const qualified = { ...lead, need: "The booking enquiry form failed during testing.", evidence: "Official website contact page, checked today" };
  assert.equal(leads.leadScore(qualified), 100);
  assert.equal(leads.canContactLead(qualified), true);
  assert.equal(leads.canContactLead({ ...qualified, status: "Opted out" }), false);
  assert.equal(leads.leadScore({ ...qualified, status: "Opted out" }), 0);
  assert.match(leads.introEmail(qualified).body, /booking enquiry form failed/);
  assert.doesNotMatch(leads.introEmail(qualified).body, /Quotation:|Total:/);
});

test("prospect list renders iterable shared stage options with empty and legacy records", () => {
  const qualification = load("src/lib/lead-qualification.ts");
  assert.ok(Array.isArray(qualification.leadStages));
  assert.equal([...qualification.leadStages].length, 7);
  const { ProspectList } = load("src/components/admin/LeadWorkspace.tsx", {
    "@/app/admin/leads/actions": {},
    "@/lib/lead-qualification": qualification,
    "next/link": { default: ({ children, ...props }) => React.createElement("a", props, children) },
  });
  for (const records of [[], [{ id: "legacy", company: "Legacy prospect", email: "test@example.com", status: "New", updatedAt: "2026-11-30" }]]) {
    const html = renderToStaticMarkup(React.createElement(ProspectList, { leads: records, today: "2026-11-30" }));
    for (const stage of qualification.leadStages) assert.ok(html.includes(stage));
    assert.ok(html.includes("Pipeline filter"));
  }
});
test("imports skip existing emails and preserve opt-outs; actions enforce admin access", async () => {
  const docs = new Map(); let allowed = true;
  const store = {
    collection: () => ({ doc: (id) => ({ id }) }),
    runTransaction: async (callback) => callback({
      getAll: async (...refs) => refs.map((r) => ({ exists: docs.has(r.id) })),
      create: (r, data) => docs.set(r.id, data),
      get: async (r) => ({ exists: docs.has(r.id), data: () => docs.get(r.id) }),
      update: (r, data) => docs.set(r.id, { ...docs.get(r.id), ...data }),
    }),
  };
  const actions = load("src/app/admin/leads/actions.ts", {
    "next/cache": { revalidatePath() {} },
    "@/lib/admin-auth": { requireAdmin: async () => { if (!allowed) throw new Error("Unauthorized"); return { uid: "test-admin" }; } },
    "@/lib/firebase-admin": { firestore: () => store },
  });
  const form = new FormData(); form.set("permitted", "on");
  form.set("file", new File([header + 'Company,owner@example.com,,,Referral,Requested proposal'], "leads.csv"));
  assert.match((await actions.importLeadsAction({}, form)).success, /Imported 1/);
  const [id, record] = [...docs][0]; record.status = "Opted out";
  assert.match((await actions.importLeadsAction({}, form)).success, /Imported 0/);
  assert.equal(docs.get(id).status, "Opted out");
  const qualification = new FormData();
  for (const [key, value] of Object.entries({ id, niche: "Wellness", location: "Coimbatore", need: "Booking form broken", evidence: "Website check", nextAction: "Send introduction", stage: "Ready to contact", followUp: "2099-01-02", lastContact: "", fit: "on", verifiedNeed: "on", verifiedContact: "on", approved: "on", operation: "approve-intro" })) qualification.set(key, value);
  assert.ok((await actions.qualifyLeadAction({}, qualification)).error);
  record.status = "New";
  assert.ok((await actions.qualifyLeadAction({}, qualification)).success);
  assert.ok(docs.get(id).introApprovedAt);
  qualification.set("operation", "save");
  assert.ok((await actions.qualifyLeadAction({}, qualification)).success);
  assert.equal(docs.get(id).introApprovedAt, null);
  qualification.set("operation", "approve-intro"); qualification.delete("verifiedContact");
  assert.ok((await actions.qualifyLeadAction({}, qualification)).error);
  docs.get(id).status = "Opted out";
  const edit = new FormData();
  for (const [key, value] of Object.entries({ id, operation: "approve", review: "Verified", scope: "Website", amount: "10000", taxRate: "18", validUntil: "2099-01-01", approved: "on" })) edit.set(key, value);
  assert.ok((await actions.updateLeadAction({}, edit)).error);
  assert.equal(docs.get(id).status, "Opted out");
  allowed = false;
  await assert.rejects(actions.importLeadsAction({}, form), /Unauthorized/);
  await assert.rejects(actions.updateLeadAction({}, edit), /Unauthorized/);
});
