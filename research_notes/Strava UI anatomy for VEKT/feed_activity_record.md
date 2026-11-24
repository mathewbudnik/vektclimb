# Strava mobile UI anatomy: Home feed, activity detail, Record/Save, kudos

Method note: web text sources only (no screenshots could be inspected). Pixel-level layout, type sizes and alignment are mostly NOT documented in text; where I add recollection of the app it is marked "unverified (from memory)" under Inferences. Sources of the "blakecrosley.com" guide are third-party and partly illustrative CSS, not Strava production values.

## 1. Home feed (activity cards): top bar, block order, hierarchy, accent usage

### Takeaway
Only block order and a few 2025-26 additions are sourced. Card order is header (avatar, name, time, place), title, map hero, three stats, kudos/comment footer. Tab bar was reorganised in 2021 to Home / Maps / Record / Groups / You. Fine typography and alignment details are a gap.

### Cited Findings
- Bottom nav was changed (published 5 May 2021) from Feed, Explore, Record, Profile, Training to Home, Maps, Record, Groups, You; Record stays in the middle of five tabs. (Older, but it is the current five-tab structure reported.) — [Cycling Weekly](https://cyclingweekly.com/news/product-news/a-new-look-for-strava-app-with-updates-to-the-navigation-bar-498270)
- Home feed shows activities from people you follow, with kudos and comments directly on the feed; the "You" tab holds your own activities, progress and profile; Saved holds achievements, routes, Local Legend crowns. — [BikeRadar beta layout](https://www.bikeradar.com/news/strava-beta-test-layout/)
- Card anatomy per a third-party design guide: header (avatar, name, timestamp, location e.g. "Today at 6:42 AM, Sarasota"), title (e.g. "Morning Run"), map as the largest element (hero), a stats row of three values in order distance, pace, time, then footer with kudos count and comment count. The guide's stated hierarchy: who, where, the route, then numbers. — [Blake Crosley design guide (third-party)](https://blakecrosley.com/guides/design/strava)
- Same guide: map is desaturated (saturate 0.6) so the orange route (#FC4C02, 3px stroke, rounded caps) stands out; start marker green, end marker red, 12px circles with 2px white border. Treat as illustrative. — [Blake Crosley](https://blakecrosley.com/guides/design/strava)
- Feed ordering is algorithmic by default; a chronological option exists in settings; "favourite" athletes appear at the top of the feed. — [BikeRadar](https://bikeradar.com/news/strava-updates) (dates unconfirmed); [search summary of 2025 changes](https://bikeradar.com/news/strava-updates)
- Strength workouts (May 2026): feed card now shows total volume and an auto-generated muscle map; synced from 14 partners. — [Strava Stories, May 2026](https://stories.strava.com/articles/whats-new-on-strava-may-2026)
- Hikes can show as a 3D landscape in feed; subscribers can set activities to auto-animate as route replays in feed (June 2026 per search summary). — [TechRadar/Strava coverage via search](https://www.techradar.com/health-fitness/fitness-apps/stravas-latest-update-adds-improved-route-discovery-and-planning-to-help-you-get-going-in-the-great-outdoors)
- Jan 2026 "Instant Workouts": carousel of interactive cards at the TOP of the feed (Premium), each with estimated duration, difficulty and a one-line reason; four intents Maintain, Build, Explore, Recover. — [T3, 8 Jan 2026](https://www.t3.com/active/strava-instant-workouts-premium-feature-launch)
- Older redesign reaction: Oct 2017 redesign drew complaints chiefly that the feed was no longer chronological. (Older.) — [Cycling Weekly 2017](https://cyclingweekly.com/news/latest-news/strava-has-just-launched-a-new-update-and-some-users-really-really-dont-like-it-355540)

### Inferences
- Skeleton for a clone: avatar-led header row, one-line title, one dominant visual (map -> for VEKT, wall/route image), 3 stats in a single row, light footer with reaction + comment counts.
- Unverified (from memory): athlete name is bold and the title is bolder/larger than the stats label text; stats are value-over-label, left-aligned in equal columns, units attached or in label; icons are thin grey outline, orange appears only on active/given states and the route line; the Record tab is a plain tab, not a floating button.

### Gaps
- Exact header contents on Home (top bar icons such as search, notifications, messages), font sizes/weights, stat label position, and left/centre alignment: no reliable text source found.
- Reddit/user reaction to 2025-26 feed card changes: not found.

## 2. Activity detail page

### Takeaway
Spring 2025 redesign (announced about April 2025, all users) put route map, photos and video into one full-screen view with an easy toggle between map and stats, plus medal-style icons pinned on the map.

### Cited Findings
- Redesigned Activity Details: route, stats, photos and videos together in one full-screen view; easier toggle between map and route stats; segment icons pinned on the map showing where PRs/KOMs occurred; subscribers can generate 3D flyovers. Applies to all users. — [T3, 11 Apr 2025](https://www.t3.com/active/strava-drops-major-refresh-with-new-map-engine-searchable-routes-and-tappable-stickers); [BikeRadar](https://www.bikeradar.com/news/strava-sticker-stats-spring-2025-updates)
- Stickers: swipe through templates of activity stats to share to Instagram Stories/WhatsApp. — [T3](https://www.t3.com/active/strava-drops-major-refresh-with-new-map-engine-searchable-routes-and-tappable-stickers)
- Achievements system: PR medal for a new personal record on a segment (2nd and 3rd fastest also get medals); trophies for 2nd-10th all-time overall; crowns for fastest overall. On mobile, scroll down to an "Achievements" section; a PR shows a medal next to the effort. Best Efforts section lists best performances per benchmark distance/power interval. — [Strava Community Hub, Mar 2024](https://communityhub.strava.com/insider-journal-9/getting-started-with-strava-achievements-1534); [Strava support Segments/Achievements](https://support.strava.com/hc/en-us/articles/216917137-Strava-Segments); [BikeRadar best efforts](https://www.bikeradar.com/news/strava-best-efforts)
- Elevation and heart-rate graphs narrate the activity, with a scrub tooltip showing exact values (third-party guide, web-flavoured). — [Blake Crosley](https://blakecrosley.com/guides/design/strava)

### Inferences
- Block order (unverified from memory and partly inferred): header with back arrow and overflow, athlete + title, hero map/media carousel, headline stats, achievements/best-efforts list, splits/graphs, kudos/comments bar. Treat order as plausible, not confirmed.

### Gaps
- Exact top bar contents, stat typography, orange usage rules on this page, and any specific user backlash to the 2025 redesign: not found.

## 3. Record screen and Save flow

### Takeaway
Record screen is a map-and-stats view with a bottom Start button, sport selector beside Start, down-arrow to exit; July 2025 redesign overlays key stats on the map. Finish leads to a Save screen with title, photos, description and privacy; Save posts to feed immediately; Discard is permanent after confirmation.

### Cited Findings
- Record opens with last-used activity type; sport icon beside Start button changes it; down arrow top-left exits; Start near bottom; minimize icon top-right or swipe-down on stats toggles map/stats; Add Route icon bottom-right; swipe-up bottom sheet holds Beacon, heart rate sensor, More (display, audio cues, auto-pause); halo around location indicates GPS accuracy; pause button, Finish button. — [Strava Support: Recording an Activity](https://support.strava.com/en-us/articles/15402137-recording-an-activity)
- Save screen: title, photos, description, privacy and more; Save Activity uploads and posts to feed right away; Discard Activity permanent after confirmation. — [Strava Support](https://support.strava.com/en-us/articles/15402137-recording-an-activity)
- Redesign (rolled out from 16 July 2025 on Android, iOS "in coming weeks"): stats and map visible at the same time with stats overlaying the map; data page reorganised with more pace prominence for runs; sport type and route selection more prominent on start screen; real-time splits; Live Segments for subscribers; live laps promised later. Editor verdict: improvement but low excitement. — [The5KRunner](https://the5krunner.com/2025/07/16/strava-app-redesign/); [BikeRadar](https://www.bikeradar.com/news/strava-redesigned-record-feature)
- 2026: route deviation alert (haptic buzz) on mobile Record, Apple Watch, Live Activity. — [Strava Stories May 2026](https://stories.strava.com/articles/whats-new-on-strava-may-2026)

### Inferences
- Unverified (from memory): the primary Start control is a large circular orange-filled button centre-bottom; Finish is a long-press or tap-and-hold on a stop control; the save screen is a form list with an orange Save at top-right/bottom. No source confirmed button size/shape/colour here.
- No evidence of a celebratory end-of-activity summary screen in the sources; the Save screen is described as a form.

### Gaps
- Button size/shape/colour, whether stats are centred, and any post-save celebration/summary animation: not found.

## 4. Kudos (giving, receiving, animation)

### Takeaway
Kudos is a thumbs-up (not a heart) that turns orange once given; one tap from the feed or activity page; permanent (no undo); tap the count to see givers. No official animation spec found.

### Cited Findings
- Kudos = thumbs-up icon; icon turns orange after giving; can be given from feed or activity page, for activities, achievements, posts, badges, challenge milestones; cannot be undone; tapping the number lists who gave kudos; notification preferences in settings. — [Strava Support: What is Kudos](https://support.strava.com/hc/en-us/articles/216918397-What-is-Kudos-)
- A third-party guide describes a press scale to about 1.2x returning in ~200ms, light haptic, and count bump of 4px with 0.3s timing, but calls the CSS illustrative and it describes a HEART icon, which conflicts with Strava's own thumbs-up description. Not authoritative. — [Blake Crosley](https://blakecrosley.com/guides/design/strava) vs [Strava Support](https://support.strava.com/hc/en-us/articles/216918397-What-is-Kudos-)
- Strava's Year in Sport animated experiences (laurels, crowns, kudos) are built with Rive/Lottie-style motion; this is the annual recap, not the everyday kudos button. — [Rive](https://rive.app/blog/strava-year-in-sport-built-with-rive); [Manual](https://www.itsnicethat.com/articles/manual-strava-year-in-sport-graphic-design-150321)

### Inferences
- Safe VEKT takeaway: a single-tap, irreversible, orange-on-given reaction with tappable count is the documented pattern; any animation spec would be your own design.

### Gaps
- Official kudos animation duration/size, receiving-kudos notification UI, PR/medal reveal animation, "Best effort" medal motion, end-of-activity celebration: no reliable source found. Recommend screen-recording the real app for these.
