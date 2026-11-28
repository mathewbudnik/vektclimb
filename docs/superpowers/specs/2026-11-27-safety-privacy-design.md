# C1: safety and privacy, design (27 Nov 2026)

## Intent

VEKT is opening up to comments, a feed and video (C3–C6), for an 18+ audience. Before people can talk to each other, they need the standard controls every social app has: leave, go private, block someone, report something.

The owner's brief: this isn't a creative part of the app. Follow what Instagram, Strava and the like do, do it well and smoothly, and **never interrupt the game**. Every control lives one tap away where you'd expect it (Settings, or a "…" menu on a person or a post), and none of them adds a step to logging, the tick moment or the map.

## Goals

- **Delete account:** gone for good, with a short grace period, the way Instagram and Strava do it.
- **Private mode:** play without your name showing to strangers.
- **Block:** someone you block disappears from your social side, and you from theirs.
- **Report:** flag a person, a name or (from C3) a comment. Bad content gets hidden fast without the owner watching all day.
- **Filter all text:** names keep the strict filter. Comments get a lighter one.

## Non-goals

- Moderator teams, appeals, or a trust-and-safety dashboard beyond one owner page.
- Machine-learning moderation.
- Muting (Instagram's softer block). It's an easy add later if people ask.
- Hiding sends from the game. Territory and the league are scores, and a send counts whatever your privacy setting.

## Anti-goals

- A safety step anywhere in the log or tick flow.
- A block or report that tells the other person.
- Deleting an account and leaving the person's name on walls or boards.

## The approach (owner: "follow the standard")

There's one sensible way: copy the standard patterns, adapted to a territory game. The only VEKT-specific question is how a player who's hidden or deleted appears on a wall they hold. **My call:** show them as "A climber", with a neutral mark. The wall still reads as held, so the game stays fair and readable, and no name leaks.

## The design

### 1. Delete account (Settings → Your data)

- **Delete account** sits under Export. Tapping it opens one screen that says what goes, offers **Export first**, and has a red **Delete my account** button. No typing to confirm; one clear screen is Instagram's pattern.
- **The account deactivates at once:** signed out, and shown as "A climber" everywhere. **It's hard-deleted after 30 days.** Signing back in within the 30 days asks "Restore your account?" (Instagram's grace period).
- **The hard delete** removes:
  - the player row
  - sign-in records
  - sends
  - reactions
  - comments, reports filed and blocks (once they exist)
  - crew membership (a crew the person founded passes to its longest-standing member, or closes if they were alone)
  - Kaya link and recap cards
  - inbox markers
- Then each affected gym's territory rebuilds from the remaining sends, using the existing gym-room rebuild. Finished league weeks keep their results, with the name shown as "A climber".
- A daily job (the existing cron) does the hard deletes that are due.

### 2. Private mode (Settings → Privacy)

- One switch: **"Show my name to everyone"**. It's on by default, like Strava's public default.
- **Off means:**
  - Strangers see "A climber" on walls, boards, podiums, the TV and the feed.
  - Your crew and the people who follow you (from C4) still see your name.
  - You see yourself normally, and your sends count exactly the same.
- No other privacy settings for now. One switch is enough until C4 adds followers; then Strava's "who can follow you" (anyone / approve) joins it.

### 3. Block (the "…" menu on a person)

- Wherever a person appears with a tap target (climber card, crew member, comment author, wall holder), a **"…" → Block** item opens a one-line confirm: "They won't be able to see your posts or reach you. They won't be told."
- **While blocked, both ways:**
  - Neither sees the other's comments, reactions or feed posts, or can comment on or react to the other's content.
  - Neither can follow the other (existing follows are removed).
  - Neither can join the other's crew. If they already share a crew, both stay in it, but crew notifications about each other are muted.
- **Scores still show.** Walls, boards and podiums keep showing both players, because they're public game facts, as on Strava's leaderboards.
- **Settings → Privacy → Blocked climbers** lists the people you've blocked, with **Unblock**.

### 4. Report (the "…" menu on a person, a name, or, from C3, a comment)

- **"…" → Report** opens a short sheet of reasons: Spam · Harassment or bullying · Hate · Sexual content · Violence or threats · Impersonation · Something else (optional note, up to 200 characters).
- After sending: "Thanks. We'll take a look." You stop seeing the reported item at once, and Block is offered as a next step (Instagram's flow).
- **Automatic step:** once **3 different players** report the same item, it's hidden for everyone until the owner reviews it. A reported display name or crew name is replaced by "A climber" or "A crew". A comment shows "Hidden while we review it."
- **Owner review:** a plain page at `/admin/reports`, only for accounts on an owner list (a server setting, not in the repo). It lists each open item with its reports and three actions:
  - **Keep:** clears the reports and unhides it.
  - **Remove:** deletes a comment, or resets a name to a generated one and asks the player to pick a new one.
  - **Suspend:** a 7-day ban from comments and names, or permanent.
- The owner gets a daily email if anything is waiting. This waits for the sending address in roadmap 1.1; until then the page shows the count.
- **Limits:** 20 reports a day per player, and reports can't target yourself.

### 5. Word filter on all text

- **Names** (display, crew, first-ascent) keep today's strict filter. They show on walls and the gym TV.
- **Comments (C3)** get a lighter filter, since VEKT is 18+: slurs, hate and threats are blocked, and ordinary swearing is allowed. This splits today's root list into a "never" set and a "names only" set.
- A blocked comment says why in plain words, as names do today, and can be edited.
- Links in comments are shown as text, not clickable, until spam is a known quantity.

## Build order

- **Now (C1):**
  - delete account
  - private mode
  - block (covers crew and reactions today)
  - report on people and names
  - the admin page
  - the filter split
- **With C3:** report and filter on comments, and block hiding comments.
- **With C4:** block covering follows and the feed, and follow permissions.

## Constraints

- No secrets in the repo: the owner list and email settings are server settings.
- The existing local and remote D1 split. New tables come via migrations, and remote migrations need the owner's yes (CLAUDE.md).
- Every new screen gets the verification rule: clicked through at 390 px and desktop, with screenshots.

## Left to the builder

- Table shapes for blocks, reports and the deletion schedule.
- How the "A climber" substitution is applied: in one place on the server, so no screen can leak a name.
- The exact copy, in VEKT's voice (`DESIGN.md`).
- How "…" menus look, following the existing sheet and menu components.
