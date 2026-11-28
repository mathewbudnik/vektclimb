# C2: push notifications, design (27 Nov 2026)

## Intent

The inbox only works while VEKT is open. Push is the habit loop that brings a climber back: someone took your wall, a new set is up, your league week ended, a crewmate sent something. (Roadmap 1.4 and 1.5; parity table C2.)

The owner's brief for climber-side basics: follow the standard (Strava, Duolingo, Instagram), do it well and smoothly, and **never interrupt the game**. The owner approved this design in chat on 27 Nov.

## Goals

- Four pushes, each of which can be switched off:
  - **Wall taken:** someone took a wall you held.
  - **New set:** a new set went up at your gym.
  - **League week:** your week's result (up, stay or down).
  - **Crew send:** a crewmate sent something.
- Quiet hours.
- A one-time permission ask at a moment that makes sense.
- On iPhone, a clear "add VEKT to your Home Screen" step, because iOS only delivers web push to installed web apps (iOS 16.4+).
- Tapping a push opens the right screen.

## Non-goals

- A native app or app-store wrapper.
- Email or SMS.
- Push for comments, follows or likes. Those arrive with C3 and C4 and plug into the same pipe.
- Rich media in pushes (images, actions). Title and body only.
- Instant delivery for wall-taken in this cut (see the approach section).

## Anti-goals

- Any prompt during logging or the tick moment itself. The ask comes after **Continue**, never before.
- Asking for permission on first open, before the climber has done anything.
- Buzzing all evening on a contested wall.
- A push that names someone the reader shouldn't see by name. Pushes use the same names as the inbox (`namesSeenBy`), so private, held and blocked people read the same in a push as on screen.
- Waking people at night.

## Approaches considered

1. **A push sweep in the existing cron (chosen).** Every 10 minutes the cron checks each subscribed player for inbox items newer than their last sweep and sends them. It reuses the inbox's own queries, so a push and the inbox never disagree.
   - Costs: up to 10 minutes of delay. It also touches none of the send path, the tick moment or the Monday league close, which the territory-bounties work is changing at the same time.
2. **Hooks at each event** (the log route, the set import, the Monday close). This is instant, but it puts code in four places that bounties is rewriting, and the set import runs as a script outside the Worker. Rejected for now. A small "sweep this player now" nudge from the log route can make wall-taken instant once bounties has merged.
3. **A native wrapper** (Capacitor or similar). It means app-store review and a separate build. It's far bigger than the job, so rejected.

## The design

### The pushes

| Kind | Default | Rule | Opens |
|---|---|---|---|
| Wall taken | on | At most one per wall per hour. Several walls taken in one sweep become one push ("Ana took the Cave and 2 more"). | The map at that gym (the wall's sheet in half 2) |
| New set | on | At most one per gym per day, home gym only ("New set on the Cave", or "3 new sets at Silver Street"). | The map at that gym |
| League week | on | One per closed week ("You moved up to Silver"). | Divisions |
| Crew send | **off** | One per sweep, grouped ("Sam sent V4 Black and 2 more"). | The inbox |

The copy reuses the inbox's sentences (`apps/web/src/inbox/copy.ts` and the inbox route's titles), so the same event reads the same in both places.

### Quiet hours

- On by default, from 22:00 to 08:00 in the time zone of the player's home gym. All three Houston gyms are America/Chicago.
- Anything that comes due during quiet hours is skipped, not saved for the morning. It stays in the inbox.
- Exception (owner, 2026-11-27): the weekly league result is held through quiet hours and pushed at 08:00, because weeks close at Monday 00:00 and would otherwise never be pushed.
- One switch turns quiet hours off. The hours themselves are fixed in this cut.

### Asking for permission

- Ask **once**, after the climber taps **Continue** on their first "Climb logged!". A small sheet reads "Get told when someone takes your wall", with **Turn on** and **Not now**.
- **Not now** hides the ask until the climber logs again 7 days later. After a second Not now, it doesn't ask again. Settings can still turn push on at any time.
- **iPhone not installed** (Safari, not standalone): the same sheet shows how to add VEKT to the Home Screen (Share, then Add to Home Screen) and does not call the permission prompt, because iOS would refuse it.
- **Denied in the browser:** Settings explains how to allow it in the phone's settings. VEKT never re-prompts.

### Settings → Notifications

- A master switch, "Push notifications", which subscribes or unsubscribes this device.
- One switch for each of the four kinds, with the defaults above.
- A "Quiet hours (10pm to 8am)" switch.
- The switches are stored per player, so they apply to every device the player has subscribed.

### Plumbing

- **Service worker** (`/sw.js`): handles `push` (shows the notification) and `notificationclick` (focuses or opens VEKT at the target URL). It does nothing else: no offline caching, no fetch handler, so it can't change how the app loads.
- **Subscriptions:** one row per device, stored with the endpoint and keys. A send that returns 404 or 410 deletes the row. Deleting an account removes its subscriptions (purge).
- **Sending:** standard Web Push with VAPID. The keys are a server secret. A local pair goes in `.dev.vars` for testing, and the owner sets the live one on Cloudflare at deploy. Payloads are encrypted (aes128gcm) with WebCrypto in the Worker, using no Node-only library.
- **Sweep state:** each player has a push high-water mark. The sweep reads items newer than the mark and moves the mark forward even when quiet hours or a switch drops them, so nothing piles up and floods later.
- **Throttles** live in a small table of per-player, per-key last-sent times (wall id, gym and day).

## Build in two halves (owner, 27 Nov)

The territory-bounties work is being built at the same time from the same `multi-gym` commit.

- **Half 1, now:**
  - the service worker
  - subscriptions
  - Settings → Notifications
  - the sender
  - the sweep in the cron
  - quiet hours and throttles
  - the iPhone install sheet as a component
  
  It uses migration **0019** and leaves 0018 to bounties. It does not touch the log route, the tick moment or the league close.
- **Half 2, after bounties merges into `multi-gym`:**
  - the permission ask after the tick moment's Continue
  - optionally, the instant nudge for wall-taken

## Constraints

- The CLAUDE.md hard rules apply:
  - no secrets in the repo
  - no deploy, push or remote migration without the owner's yes
  - local migrations only
- 18+ audience. Pushes carry no content beyond the inbox's.
- Every screen gets the verification rule: clicked through at 390 px and desktop, with screenshots in `docs/screenshots/c2/`. A real push can be checked in desktop Chrome. iPhone delivery can't be checked from here and is reported as not verified.

## Calls settled after the builder check (Claude's calls, owner can veto)

1. **The sweep tracks the ids it has sent, not a timestamp.** Some items show up later than their `at`: a crew send that was held for a check, a set imported late, or a league result written at the close but dated `week_start + 7d`. A timestamp mark would skip those silently.
   - The sweep looks at items from the last 48 hours and pushes the ones it hasn't sent yet. It records every id it handles, whether pushed or dropped, in a sent table.
   - On a player's first sweep after subscribing, every current item is recorded as sent without a push, so turning push on never floods.
   - Rows older than 14 days are pruned.
2. **The inbox queries move into one shared function** that the inbox route and the sweep both call. The bounties plan doesn't touch `routes/inbox.ts`. Bounties also adds a call to the cron in `apps/worker/src/index.ts`. C2 adds one line there too, which merges trivially.
3. **No deep links in half 1.** The bounties plan changes `Map.tsx` and `WallSheet.tsx`.
   - In half 1, wall-taken and new-set pushes open the map at the right gym (`?gym=`). League pushes open Divisions (`/stack`), and crew sends open the inbox.
   - Opening the exact wall sheet moves to half 2.
4. **League week:** one push per gym where the player's week closed. Several gyms closing in one sweep become one push. The copy reuses the inbox's title and detail ("Week ended: you finished 3rd · Promoted to Silver").
5. **New set:** only for the player's **home gym**, and a player with no home gym gets none. Visiting a gym once shouldn't sign you up for its pushes. Other gyms' sets still show in the inbox.
6. **"You lost X" with no taker** (a wall that faded) gets **no push**. It stays in the inbox. The spec's push is about someone taking your wall.

## Left to the builder

- The table shapes for subscriptions, preferences and throttles.
- How the inbox queries are shared with the sweep, for example by extracting a function the route and the sweep both call.
- The exact wording of the ask sheet and the install steps, in VEKT's voice (`DESIGN.md`).
- How the service worker is registered, as long as it is registered only on secure origins and never interferes with the dev server's hot reload.
