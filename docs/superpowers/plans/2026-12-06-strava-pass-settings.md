# Strava pass, step 4d: Settings

Spec: `docs/superpowers/specs/2026-12-06-strava-pass-design.md`. Settings already has the 8 px band sections and 15 px section headers; this brings its controls into the pass. `docs/STATUS.md` asks for the shared `Switch` label to come down to 15 px in this step. An "Apple Health" row may be added later by another session; keep `Section` and the switch row generic so it can drop in.

## Global constraints

- Classes only; no behaviour change. Keep every `data-*`, `aria-*`, role, accessible name and visible text (`e2e/settings.spec.ts`, `e2e/notifications.spec.ts`, `e2e/theme.spec.ts`, `e2e/privacy.spec.ts` read them; the Save button must stay at least 44 px tall).
- Chivo 400/500/600; sizes 22 / 15 / 13. Accent (`indigo` fill, `text-yours`) only on selected/active/on states and the primary button.
- Run `npm run typecheck -w apps/web` and `npx vitest run` in `apps/web`. Commit with a message ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Task 1: switches, appearance, actions, text sizes

Files: `apps/web/src/push/NotificationSettings.tsx`, `apps/web/src/screens/Settings.tsx`.

1. The switch (shared `Switch` in NotificationSettings, and the inline privacy switch in Settings.tsx; make both identical):
   - Label `text-[17px] font-medium` becomes `text-[15px]` (regular weight).
   - Track: drop `border border-fg`. On: `bg-indigo`. Off and unknown: `bg-hair-strong`.
   - Knob: always `bg-white shadow-[0_1px_2px_rgb(0_0_0/0.2)]`; positions unchanged (`translate-x-5` on, `translate-x-2.5` unknown, none off).
   - Keep the focus ring, `after:` hit area, `aria-*` and `role="switch"`.
2. Appearance (System / Light / Dark radios in Settings.tsx): each radio button's classes become `vekt-chip flex-1 text-[15px]` plus the existing focus-visible outline classes, with `data-active={mode === m || undefined}` added (`.vekt-chip[data-active='true']` draws the accent tint, accent text and indigo hairline). Remove the indigo-fill / tile ternary. Keep `role="radio"`, `aria-checked`, `tabIndex` and the key handling.
3. `action` (exported; also used by DeleteAccount, AdminReports, Restore): becomes plain accent text with no underline: `'vekt-press inline-flex min-h-11 items-center self-start text-[15px] font-medium text-yours disabled:opacity-50'`.
4. Blurbs at `text-[17px] leading-[1.4]` (Your data) become `text-[15px] leading-[1.4]`. "Could not load settings." `text-[17px] leading-[1.2] font-semibold` becomes `text-[15px] leading-[1.3] font-semibold`.
5. The name input: `border-fg` becomes `border-hair-strong`, focus outline unchanged; text size stays 17 (iOS zooms inputs under 16).
6. `rowLink` rows (Delete account, Privacy Policy, Terms, Contact): add a trailing chevron? No: leave them as they are.
