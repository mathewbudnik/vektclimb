# Privacy, terms and agree step: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the `/privacy` and `/terms` pages, record each player's agreement to a terms version, and make every player agree.

**Architecture:**
- A shared `TERMS_VERSION` constant.
- Two new `players` columns.
- The server records agreement via the profile save or `POST /api/me/terms`, and reports `termsAccepted` on `/api/me`.
- The web shows a checkbox on the profile step, plus a `TermsGate` that redirects to `/agree` until the current version is agreed to.

**Tech Stack:** Hono on Workers + D1, Zod, React 19 + TanStack Router, Vitest, Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-11-28-privacy-terms-design.md`

## Global Constraints

- `TERMS_VERSION = '2026-11-28'`.
- The migration is `apps/worker/migrations/0022_terms.sql`, local only. No remote migration.
- **Enforcement lives in the UI** (the gate), not in `requirePlayer`. This is a change from the spec: requiring `acceptTerms` on the server would break about 40 existing test call sites, and it adds nothing the gate doesn't already give.
- Copy is plain and in short sentences. The owner's gaps are marked `[owner: …]`.
- Check at 390 px and desktop with a screenshot. No commit unless asked.

## Review Focus

- A player who agreed to an older version → `termsAccepted: false`, so the gate shows again.
- A deleted account → the Restore gate wins, and the terms gate doesn't fight it.
- A player whose name was reset → the onboarding name step still wins (the gate skips `/onboarding`).
- Signed out on `/privacy` or `/terms` → the page renders, with no redirect to sign-in.
- `POST /api/me/terms` with a missing or false `accept` → 400; a deleted player → 403.

---

### Task 1: Server records terms agreement

**Files:**
- Create: `apps/worker/migrations/0022_terms.sql`
- Modify: `apps/worker/src/db/schema.ts` (players)
- Modify: `packages/shared/src/api.ts` (add `TERMS_VERSION`, and `termsAccepted` on `MeSchema`, defaulting to `false`)
- Modify: `apps/worker/src/routes/me.ts`
- Modify: `apps/worker/src/routes/privacy.ts`
- Test: `apps/worker/test/terms-route.test.ts`

**Interfaces:**
- Produces:
  - `TERMS_VERSION: string`;
  - `Me.termsAccepted: boolean`;
  - `POST /api/me/terms {accept: true}` → `{ok: true}`;
  - `POST /api/me/profile` accepts optional `acceptTerms: boolean`.

- [ ] Tests:
  - a new player has `termsAccepted` false;
  - a profile save with `acceptTerms: true` makes it true;
  - `POST /api/me/terms` makes it true, and sets `terms_version` and `terms_accepted_at` to `NOW`;
  - an old `terms_version` row → false;
  - `{accept: false}` → 400 `{error:'invalid', field:'accept'}`;
  - signed out → 401.
- [ ] Run them, and see them fail.
- [ ] Implement it:
  - **Migration:** `ALTER TABLE players ADD terms_version text; ALTER TABLE players ADD terms_accepted_at integer;`
  - **`me.ts`:** `GET /` selects `terms_version`; the profile route writes the version and time when `acceptTerms === true`.
  - **`privacy.ts`:** the `/terms` route uses `requirePlayer`.
- [ ] Run the worker tests and the typecheck: all pass.

### Task 2: Legal pages, agree screen, gate and links

**Files:**
- Create:
  - `apps/web/src/legal/Legal.tsx` (`PrivacyScreen`, `TermsScreen`, `AgreeScreen`);
  - `apps/web/src/legal/copy.ts` (the policy text as structured sections).
- Modify:
  - `apps/web/src/router.tsx` (routes `/privacy`, `/terms` and `/agree`, plus `TermsGate`);
  - `apps/web/src/session.ts` (`saveProfile(name, year, acceptTerms?)` and `acceptTerms()`);
  - `apps/web/src/screens/Onboarding.tsx` (the checkbox, required when `!me.termsAccepted`, and links under sign-in);
  - `apps/web/src/screens/Settings.tsx` (Your data gets Privacy policy and Terms links);
  - the e2e fixtures that post a profile (add `acceptTerms: true`).

**Interfaces:**
- Consumes `Me.termsAccepted`, `POST /api/me/terms` and `acceptTerms` on the profile route from Task 1.

**The gate:** `TermsGate` redirects to `/agree` when all of these hold:
- `me.data` is set;
- `profileComplete`;
- `!termsAccepted`;
- `deletedAt == null`;
- `!nameReset`;
- the path isn't one of `/agree`, `/privacy`, `/terms`, `/onboarding` or `/restore`.

**The onboarding checkbox:** the Save button stays enabled. Submitting while unchecked shows "Agree to the Terms and Privacy Policy to continue." under the box.

- [ ] Build it.
- [ ] Run the web typecheck and unit tests: they pass.
- [ ] Check it in the browser, at 390 px and desktop, with screenshots:
  - `/privacy` and `/terms` signed out;
  - a new player sees the checkbox, and is refused, then saves;
  - an older player sees the gate, agrees, then reaches the map;
  - the Settings links work;
  - the console is clean.
