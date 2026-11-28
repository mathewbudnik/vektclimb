# Privacy policy, terms and the agree step: design (28 Nov 2026)

Approved by the owner on 28 Nov 2026. This is a small change, so the design is short.

## Intent

VEKT's long-term goal is the App Store and Google Play; for now it stays in the browser. Both the public launch and the stores need three things:
- a privacy policy;
- terms of use;
- every player's agreement to both.

Apple's user-content rule (1.2) also needs a zero-tolerance line on abusive content that every user agrees to.

## Goals

- Public pages at `/privacy` and `/terms`, readable signed out, in plain VEKT language, each with a version date.
- A required agree checkbox on the onboarding profile step.
- The server records which terms version each player agreed to and when.
- Players who joined before this (or before a later terms change) see a one-time **Agree to continue** screen.
- Links to both pages on the sign-in screen and in Settings → Your data.

## Non-goals

- Cookie banners. VEKT sets only its own sign-in cookie and has no analytics or ads.
- Store privacy forms (later, with the store work).
- Legal review. This is a careful draft, and the owner should have a lawyer read it before the public launch.

## Approach

There's one sensible way, the standard pattern:
- static pages in the app;
- a checkbox where the account is created;
- a stored version, so a later change can ask again.

A separate legal site was ruled out: it's one more thing to host, and the store listings can link to the in-app URLs once the domain exists.

## Content

**The privacy policy says what VEKT actually stores:**
- email and sign-in records, including IP address and browser on each session;
- display name and birth year (only the year, for the 18+ check);
- sends and sessions, grade votes, reactions, crews and the league;
- reports and blocks;
- push subscriptions and notification settings;
- a Kaya link, if one is ever made.

**Who handles it:**
- Cloudflare (hosting and database);
- Google (sign-in, when used);
- the email sender.

**What it promises:**
- No ads, no selling data, no tracking across other sites.
- Export at any time.
- Deletion: right away from view, gone for good after 30 days.
- Private mode.
- 18+ only.

**The terms cover:**
- 18+ only;
- one account per person;
- log honestly;
- zero tolerance for abusive, hateful or sexual names and content;
- report and block;
- VEKT can remove content and suspend or close accounts;
- reports are reviewed within 24 hours;
- the game data is provided as is;
- Texas law.

**Placeholders the owner fills in:** the contact email and the operator's name are marked `[owner: …]`.

## How it works

- **Database:** migration `0022_terms.sql` adds `terms_version text` and `terms_accepted_at integer` to `players`. It's a local migration only; no remote migration without the owner's yes.
- **Shared constant:** `TERMS_VERSION` (a date string) lives in `packages/shared`, used by both the web app and the worker.
- **`POST /api/me/profile`:** takes an optional `acceptTerms: true` and, when it's set, saves the version and the time. (My call while building: the web gate enforces agreement, not the server, so existing clients and tests keep working. Anyone without a current agreement is stopped by the gate.)
- **New route `POST /api/me/terms`:** records agreement to the current version, for the one-time screen.
- **`GET /api/me`:** returns `termsAccepted: boolean` (the stored version matches the current one).
- **Web:**
  - `TermsGate` sends a signed-in player whose profile is complete and who hasn't agreed to `/agree`. It works like `NameResetGate`, and leaves out `/privacy`, `/terms`, `/agree`, `/restore` and `/onboarding`.
  - `/agree` is one panel with links and an **Agree and continue** button.
  - The policy text lives in `apps/web/src/legal/`.

## Left to the builder

The page layout follows the existing `Frame`, type sizes and link styles. The copy follows the voice doc (plain, short sentences).
