# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

Node 24 (`.nvmrc`, `engines`).

```bash
npm run dev      # http://localhost:3000
npm run build
npm run start
npm run lint
npx tsc --noEmit

npm test                                                       # all tests (node --test)
node --test tests/leads.test.mjs                               # one file
node --test --test-name-pattern="CSV" tests/leads.test.mjs     # one test
npm run version:bump patch                                     # or minor/major; package.json + lockfile, no commit or tag
```

`node scripts/check-contact-email.mjs` checks Gmail SMTP login from the local env without sending mail. The optional invoice PDF layout check (Windows Chrome, run after `build`) is described in `docs/invoice-support.md`.

## Architecture

HTTPier's marketing site plus a private admin portal, in one Next.js App Router app. There is no client-side Firebase SDK: all data access goes through the Admin SDK on the server.

**Public site.** Most copy and structured content (services, projects, process, form options, `siteConfig`) lives in `src/lib/data.ts`. The `projects` array drives `work/[slug]`. `src/lib/site-chrome.ts` decides which routes (`/login`, `/admin/*`, `/invoice/*`) hide the marketing header, footer and other chrome.

**Admin auth** is layered, and only the server-side layer is a real check:
- `src/proxy.ts` (Next 16's replacement for middleware) only tests that the session cookie exists.
- `requireAdmin()` in `src/lib/admin-auth.ts` verifies the Firebase session cookie and the allowlist (`FIREBASE_ADMIN_UID` if set, otherwise `FIREBASE_ADMIN_EMAIL`). Call it in every server action and every data-reading function; the admin layout calling it is not enough.
- `src/app/login/actions.ts` signs in through the Identity Toolkit REST API and then mints the session cookie.

**Data.** Firestore holds `clients/{id}/payments`, `leads` and `_rateLimits`. `firestore.rules` denies all browser access, and a new collection should stay covered by that. Conventions in the actions (`src/app/admin/*/actions.ts`):
- Money is integer paise (`parseInr`); date checks against "today" use Asia/Kolkata.
- Balance and state changes run in transactions. Payments use a client-supplied `paymentId` so a retry is not counted twice.
- A lead's document ID is the SHA-256 of its lowercased email. This is both deduplication and do-not-contact suppression, so imports must never overwrite, and opted-out leads stay opted out.
- Saving qualification clears introduction approval; saving a quote clears quote approval. Both approved drafts also require `canContactLead`. Nothing sends mail to leads: approved drafts open in the admin's mail app.
- Actions return `{ error }` / `{ success }` state with generic messages rather than raw provider errors.

**Invoices are not stored.** `/invoice/[token]` decrypts an AES-256-GCM snapshot carried in the URL (`src/lib/invoice-token.ts`, keyed by `INVOICE_SIGNING_SECRET`). Old links must keep working: changing the secret or token format breaks them, and a new invoice field has to survive `sanitizeInvoiceDraft`, which runs again on read. Invoices are not synced with client payment records. Support terms are a versioned optional block (`src/lib/invoice-support.ts`): change copy through a new version, not by rewriting version 1.

**Abuse protection.** `consumeRateLimits` (`src/lib/rate-limit.ts`) is in-memory outside production and a Firestore transaction in production, where it fails closed. Login, password reset and the contact API (`src/app/api/contact/route.ts`, Gmail SMTP through nodemailer) use it.

**Config.** Security headers and the CSP are in `next.config.ts`; the CSP allows only same-origin connections, media and fonts, so a new external resource needs a change there. Files read at runtime from `public/` must be listed in `outputFileTracingIncludes`. Environment variables are listed in `.env.example`, all server-side (no `NEXT_PUBLIC_`); setup is in `docs/firebase-admin-setup.md`.

The `jwks-rsa` → `jose` override in `package.json` keeps `firebase-admin/auth` loadable without `require(ESM)`; `tests/firebase-runtime.test.mjs` guards it.

## Shared helpers and forms

- Business phone and email come from `siteConfig`; also `isEmail`, `adminEmail`, `indiaDate` (in `client-records.ts`), `readCapped` and `emailSignature`.
- React 19 resets a form after its action, even on an error. Forms use `submitKeepingValues` from `src/hooks/formActions.ts` (with `action` kept for before hydration), and `useResetOnSuccess` where success should clear the fields. Put a remount `key` on the inner `<form>`, not the component holding the action state, or the success message is lost.
- Error boundaries use `retry` (re-fetches), not `reset`.
- `/invoice/[token]` still reads links, but no UI or action currently creates them.

## Tests

Tests use `node:test` with no framework or bundler. Each file has its own small loader that transpiles the TypeScript source with `ts.transpileModule` and injects mocks through a fake `require`. Some loaders throw on any dependency they were not given, so adding an import to a tested module can require updating that test's mocks. Loaders also differ in how they resolve the `@/` alias.
