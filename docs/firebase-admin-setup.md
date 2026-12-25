# Firebase admin portal

## Console setup

1. In your existing Firebase project, create a **Cloud Firestore** database in
   production mode, using the default database ID `(default)`.
2. In Authentication > Users, add `ahamedrinash@gmail.com` with an email/password
   account. Enabling the sign-in provider does not create a user automatically.
   Choose the password in Firebase; never put it in source code or share it here.
3. In Project settings > General, register a web app if needed. Copy its API key
   to `FIREBASE_WEB_API_KEY` and project ID to `FIREBASE_PROJECT_ID`.
4. In Project settings > Service accounts, generate a private key. Put the JSON
   `client_email` in `FIREBASE_CLIENT_EMAIL` and `private_key` in
   `FIREBASE_PRIVATE_KEY`. Keep the key in environment secrets, never `public/`
   or Git. Escaped `\n` sequences and real newlines are supported.
5. Set `FIREBASE_ADMIN_EMAIL=ahamedrinash@gmail.com`. Prefer also setting
   `FIREBASE_ADMIN_UID` to that user's Authentication UID. When present, only
   that UID is accepted, regardless of the email setting.
6. Apply `firestore.rules` in Firestore > Rules for a dedicated HTTPier project.
   If this project already serves another application, merge the `/clients`
   restrictions carefully with its existing rules instead of replacing them.
   Existing broad allow rules must not grant access to `/clients`.
7. Add these variables to `.env.local` and Vercel (Production and any intended
   Preview environment). Restart development and redeploy Vercel after changes.

The service account needs Firebase Authentication access to verify and create
sessions, and Firestore data access. The Admin SDK bypasses Firestore rules;
the server checks the Firebase session and admin allowlist before every read
and write. No Firebase SDK, tokens, or private keys are sent to public pages.

## Usage

- `/login`: sign in with your Firebase account. Old shared-password sessions no
  longer grant access. There is no public account-registration flow.
  Use the eye icon to show/hide the password. **Forgot password?** requests a
  Firebase reset email only for `FIREBASE_ADMIN_EMAIL` (default:
  `ahamedrinash@gmail.com`). No alternate recovery recipient is accepted. The
  account must match `FIREBASE_ADMIN_UID` when configured and must not be disabled.
  Firebase Authentication > Templates controls the reset email and hosted action
  page. Production reset requests use shared Firestore limits: one per minute,
  five per hour globally, and three per IP per 15 minutes. The password changes
  only after completing the emailed link.

### Shared abuse protection

Production login, reset and contact requests use atomic counters in `_rateLimits`.
Login allows ten attempts per IP per 15 minutes; contact allows five per IP per
five minutes and 100 globally per hour. Counters store hashed identifiers, counts,
expiry timestamps, and no passwords or raw IPs. Only Vercel's platform-provided
`x-vercel-forwarded-for` is trusted in production on Vercel. Unknown identities
share one bucket. Local development uses in-memory limits only.

Firestore must be available with read/write service-account access; production
requests fail closed if the limiter cannot be checked. Ensure the deployed rules
deny browser access to `_rateLimits` (the supplied catch-all rule already does).
Enable a Firestore TTL policy for the `_rateLimits` collection group's `expiresAt`
field to clean expired counters automatically. Expiry is checked independently
of TTL cleanup, so delayed deletion does not extend rate-limit windows.
Counters incur Firestore reads/writes. Add Vercel firewall limits as perimeter
protection against high-volume traffic before it reaches Firestore.

Redeploy after the dependency updates. Next.js and Sharp are patched while the
scoped `jwks-rsa` / `jose` compatibility override and Node 24 setting are retained.
MFA enrollment and migration of existing invoice links remain separate work;
do not enable Firebase MFA without adding the corresponding sign-in challenge UI.
- `/admin/clients`: searchable client list, status filters and INR summaries for
  the most recently updated 200 records.
- `/admin/clients/new`: client/company/contact/address details, project status,
  agreed total including applicable taxes, due date and internal notes.
- `/admin/clients/[id]`: edit the client and record dated payments with a method,
  transaction reference and notes. The latest 200 payments are shown.

Money is stored as integer paise. Received totals update in the same transaction
as the payment entry. A payment request ID prevents retries from counting twice.
Amounts above the balance and fees below payments already received are rejected.
Payment status is calculated as Not quoted, Unpaid, Part-paid, Paid or Overdue.
Recording a payment is manual bookkeeping, not a bank or UPI confirmation.
Records are retained; there is no destructive delete action in this version.

The existing invoice generator remains available. Its public links still contain
invoice snapshots; they are not live views of client balances or automatically
synced with these manually recorded payments.

## Lead review workspace

The primary workspace now focuses on qualified prospects, not new registrations.
Add a researched business directly with its email, source and contact basis, then
record niche, location, verified need, evidence, next action, follow-up date and
last-contact date. Pipeline stages are Researching, Ready to contact, Contacted,
Replied, Proposal, Won and Lost. These are manually maintained; opening a mail
draft never marks a message sent or a reply received. Existing records are kept
and appear as Researching until classified. Opted-out records stay suppressed.

The 0-100 checklist awards 20 points each for service fit, evidenced verified need,
current timing, verified contact and confirmed budget fit. It is an admin-entered
prioritization aid, not a prediction or independent verification. Ready-to-contact
and introduction approval require an email, contact basis, verified contact,
verified need, problem text and evidence. Saving qualification clears introduction
approval. Saved approved introductions open in the mail app without a quotation.
Quotations remain available in a collapsed section for interested prospects and
approval also requires qualification. Opt-out controls remain readily available
under qualification, without entering quote details.

The main list supports search, stage/due filters, priority/recent/follow-up sorting,
and summary counts over the latest 200 records. CSV import
remains a secondary sourcing tool. This does not add automatic web scraping,
contact enrichment, paid subscriptions, email sending or scheduled follow-ups.

`/admin/leads` imports up to 100 CSV records (100 KB) per transaction. Required
columns, in order: `company,email,cin,website,source,permission`. Source and contact
permission/basis are mandatory. The CSV sample uses fictional data. Obtain data
through permitted sources; this workspace does not scrape MCA pages, buy leads,
check websites automatically, or determine legal permission for you.

Duplicate detection is by normalized email. Existing records, including opted-out
contacts, are never overwritten by imports. Multiple emails for the same company
are separate contacts and need manual review. Review notes must be verified by
the administrator. Save scope, INR pricing, tax and validity, then explicitly
approve before opening the saved quotation in your mail application. A saved edit
clears approval. No background email sending or delivery tracking is implemented.
The quotation is an email draft, not a hosted public quotation page or invoice.
Register unsubscribe replies as **Opted out / Do not contact**; there is no
automatic inbound-email processing. Approval and update actor/timestamps are
stored. No client or invoice balances are modified by this workspace.

Deploy `firestore.rules` (or verify equivalent deny rules) to protect `/leads`.
No cloud configuration is changed automatically by local builds or tests.

## Verification limits

The application can build without Firebase credentials. Live login, database
reads and writes require the console setup and valid credentials. Use a test
client to verify save, edit, payment history, recalculated balance, unauthorized
sign-in denial and sign-out before adding actual client records.
