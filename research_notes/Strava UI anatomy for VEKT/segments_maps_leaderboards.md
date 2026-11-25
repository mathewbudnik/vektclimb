# Strava UI anatomy: segments, leaderboards, Local Legends, Maps, in-activity results

Method note: Only text sources were reachable (support articles, press, one unofficial design page). No screenshot libraries (Mobbin etc.), App Store images or Reddit threads could be read, so pixel-level layout (sheet heights, fonts, row structure, colours) is largely NOT verified. Anything not cited is listed under Gaps rather than asserted.

## Segment detail page: header, block order, map/sheet split, actions

### Takeaway
No source I could reach documents the mobile segment page layout (header, block order, bottom-sheet behaviour). Verified fragments: the page has a Leaderboards section, is reached from an activity's Segment Details or from the Maps tab, and Garmin's segment view (a comparison point only) splits into Map, Elevation and Leaderboard views.

### Cited Findings
- Mobile route to the leaderboards: Maps tab, or from an activity choose Segment Details then All Leaderboards. A Leaderboards section appears on the segment page; the article does not describe its layout. — [Strava Community Hub](https://communityhub.strava.com/insider-journal-9/explore-and-compete-with-segment-leaderboards-1496)
- Filters on mobile are reached from a segment opened via one of your activities. — [Strava support: Segment Leaderboard Filters](https://support.strava.com/hc/en-us/articles/360030851772-Segment-Leaderboard-Filters)
- Flagging a segment as hazardous is under an Actions pulldown on the (web) segment page. — [Strava support via search summary](https://support.strava.com/hc/en-us/articles/216917137-Strava-Segments)
- Garmin's device segment view (not Strava's app) offers separate Map, Elevation and Leaderboard views; useful only as an analogy. — [Garmin manual](https://www8.garmin.com/manuals/webhelp/GUID-28E0106C-B05A-44E9-BF7C-9CB36A596B82/EN-US/GUID-BE36116B-0613-43D3-8EEB-3BFC19306772.html)
- Unofficial design write-up (author's own mockups, NOT verified against the app): segment cards show name, distance, elevation gain; a ranked list shows top three, a divider, then the viewer's own rank and time; a "PR: 6:18 (Jan 12)" line under the viewer's entry; actions Compare, View Efforts, Star; Strava orange #FC4C02; the base map is muted (saturate 0.6) with the route kept fully saturated, 3px stroke. — [Blake Crosley (unofficial)](https://blakecrosley.com/guides/design/strava)
- Climbing segments for cyclists are auto-categorised HC, 1, 2, 3, 4. Segments are activity-type specific. — [Strava support: Strava Segments](https://support.strava.com/hc/en-us/articles/216918167-Strava-Segments)

### Inferences
- The unofficial page's "top three, divider, your rank" pattern is a common leaderboard idiom but is unconfirmed as Strava's; treat as a design suggestion, not a fact about Strava.

### Gaps
- Header contents, title placement, star-segment control placement, block order, map/sheet proportions, drag behaviour: no source found. Needs direct screenshots from the app or Mobbin.

## Segment leaderboards: overall, filters, your position, row anatomy

### Takeaway
Filters are well documented; row anatomy and your-row highlighting are not. Free users see only the top 10; the full board and your position are subscriber features.

### Cited Findings
- Filters: overall, gender, age group, followers (people you follow), clubs, and your own efforts. — [Strava Community Hub](https://communityhub.strava.com/insider-journal-9/explore-and-compete-with-segment-leaderboards-1496)
- Time filters: on mobile "This Year" and "Today"; week and month are web-only per this article (conflicting search summary of a newer version says day/week/month/year on both; unresolved). — [Strava support](https://support.strava.com/hc/en-us/articles/360030851772-Segment-Leaderboard-Filters)
- Age and weight placement uses the profile values at the time the activity was recorded. — [Strava support](https://support.strava.com/hc/en-us/articles/360030851772-Segment-Leaderboard-Filters)
- Paywall (2020): free users can view a segment's top ten; full leaderboards, analysing results and checking your position are subscriber-only. Users objected ("A leaderboard is not a leaderboard unless everyone is on there"). — [Cycling Weekly summary via search](https://www.cyclingweekly.com/news/product-news/strava-overhaul-better-routes-more-training-analysis-leaderboard-for-paying-customers-only-455995); [DC Rainmaker](https://dcrainmaker.com/2020/05/strava-leaderboard-reduces.html)
- Top 10 on a segment puts a trophy icon on that activity; first place earns the crown. Overall top is CR; on cycling the top men's is KOM and top women's QOM. Profile has "KOMs / CRs / Top 10s" and "Local Legends" tabs. — [Strava Community Hub](https://communityhub.strava.com/insider-journal-9/explore-and-compete-with-segment-leaderboards-1496)
- On web, a subscriber hover panel on an activity shows a Top 10 leaderboard with a "View Full Leaderboard" link to the segment page. — [Strava support: Ride Activity Pages](https://support.strava.com/hc/en-us/articles/216919577-Ride-Activity-Pages)

### Inferences
- Strava gates "where you stand" behind a subscription, which is a monetisation choice VEKT may want to avoid for a territory game.

### Gaps
- Row columns, bold/grey hierarchy, number alignment, avatar size, own-row highlight, gap-to-KOM display: not documented in any reachable source.

## Crowns, trophies, medals, Local Legends

### Takeaway
Four achievement tiers with distinct icon metaphors: crown (1st), trophy (2nd to 10th), medal (personal top 3 / PR), laurel crown (Local Legend). Local Legend is a count of efforts over a rolling 90 days, shown with a histogram.

### Cited Findings
- Crown = fastest overall; trophy = 2nd to 10th all-time; medal = personal top 3 including a "PR" medal; laurel crown = Local Legend (most efforts in the past 90 days). Only public activities count for public achievements (KOM, Top 10, Local Legend); PRs stay private. — [Strava support: Strava Segments](https://support.strava.com/hc/en-us/articles/216917137-Strava-Segments)
- Local Legend appears at the top of the segment page's winner-circle list above the regular records; tapping shows current overall and women's holders. Lower on the page, a histogram compares your 90-day attempts with the top rider's, with your individual efforts listed below. Laurel has overall and women's versions and appears on your profile beside KOMs. — [DC Rainmaker, June 2020](https://dcrainmaker.com/2020/06/strava-legends-feature.html)
- Premium users get the histogram and how many more repeats are needed to take the title (example: five more); free users see only whether they hold it, and standing if in the top ten. Top-ten riders get a notification. — [BikeRadar](https://www.bikeradar.com/news/strava-local-legend/); [DC Rainmaker](https://dcrainmaker.com/2020/06/strava-legends-feature.html)
- Segment Explorer has a "View Local Legend Segments Only" toggle in search settings (2020). — [DC Rainmaker](https://dcrainmaker.com/2020/06/strava-legends-feature.html)
- A profile button links to Starred Segments, KOMs/QOMs/CRs and Local Legend rankings. — [BikeRadar](https://www.bikeradar.com/news/strava-local-legend/)
- Reaction: Local Legend was nicknamed a "participation trophy" in press and forums. — [BikeRumor](https://bikerumor.com/2020/06/10/new-strava-local-legends-feature-gives-you-a-trophy-just-for-showing-up/); [TrainerRoad forum](https://trainerroad.com/forum/t/strava-launches-participation-trophies/37581)
- Example thresholds: 80+ efforts in 90 days for Box Hill; top rider 97 on another segment. — [Cyclingnews](https://www.cyclingnews.com/news/how-local-legends-are-made-on-strava)

### Inferences
- The histogram plus "N more to take it" is the closest Strava gets to a "how close am I" display; it is effort-count based, not time-gap based.

### Gaps
- Icon colours (gold/silver/bronze mapping, orange use), badge placement in rows, and any celebration animation or notification wording on earning a crown, PR or Local Legend: no source found. The unofficial design page describes no confetti or PR animation (only kudos heart pulse).

## Maps tab: exploration, routes, heatmaps

### Takeaway
Maps tab (introduced May 2021 as second tab between Home and Record) combines segments and routes; segment suggestions are grouped into six personalised categories. 2025 to 2026 updates added a new map engine, route search and AI/heatmap-driven route suggestions.

### Cited Findings
- May 2021 nav: Home, Maps, Record, Groups, You (replaced Feed, Explore, Record, Profile, Training). — [Cycling Weekly](https://cyclingweekly.com/news/product-news/a-new-look-for-strava-app-with-updates-to-the-navigation-bar-498270)
- Segment categories: Visit popular spots, Discover new places, Break your record, Climb the leaderboard, Go for a workout, Become a legend. Free users get a Saved tab and Most Popular segments. — [Cycling Weekly](https://www.cyclingweekly.com/products/strava-unveils-huge-maps-revamp-and-new-group-challenges-feature); [the5krunner, 2021](https://the5krunner.com/2021/06/02/yay-strava-brand-new-segments-and-map-features/)
- Spring 2025: subscribers get saved-route search and filters (length, elevation, difficulty, creator) and FATMAP-derived 3D terrain/satellite. — [Advnture](https://www.advnture.com/news/strava-announces-updates-april-2025); [BikeRadar](https://www.bikeradar.com/news/strava-sticker-stats-spring-2025-updates)
- Summer 2025: routes rebuilt using AI and the Global Heatmap to suggest community-backed routes from your location. — [Running Magazine](https://runningmagazine.ca/the-scene/strava-announces-new-and-improved-routes-feature-for-subscribers/)
- Oct 2026 report: Maps search by route name or landmark with natural-language queries, redesigned route cards with photos and activity data, offline saved routes. — [9to5Mac](https://9to5mac.com/2026/10/22/strava-revamps-route-discovery-with-smarter-search-offline-improvements-more/)
- 2025 Record screen: key metrics overlay the map so no toggle between Map and Data view; new Map Rendering Engine. — [the5krunner](https://the5krunner.com/2025/07/16/strava-app-redesign/)
- Activity Details refresh (2025): map, route and media on one page with quick toggle between map and stats; best efforts and segment achievements shown along the route. — search summary of [the5krunner/T3 coverage](https://the5krunner.com/2025/07/16/strava-app-redesign/) (secondary, not verified on page)

### Inferences
- Maps is a discovery surface with category rails plus a map; the bottom-sheet pattern is likely but unverified.

### Gaps
- Bottom-sheet sizes/snap points/drag behaviour, filter control layout, heatmap layer UI, segment pin styling: no source found.

## Segments inside an activity

### Takeaway
Segments are listed beneath the map on the activity page; each row links to segment details and your effort, with a star control. Achievements (trophy, crown, medal) attach to the activity and rows.

### Cited Findings
- Every segment recorded on the ride is listed under the map; rows open segment/effort details; you can star from the list; "Show Hidden Efforts" reveals hidden ones; overview has "View All" for achievements. (Web wording.) — [Strava support: Ride Activity Pages](https://support.strava.com/hc/en-us/articles/216919577-Ride-Activity-Pages)
- Web hover highlights the segment on the map in blue and shows its elevation-profile portion in dark grey. — [same](https://support.strava.com/hc/en-us/articles/216919577-Ride-Activity-Pages)
- Top-10 finish adds a trophy to the activity; access via Segment Details then All Leaderboards on mobile. — [Strava Community Hub](https://communityhub.strava.com/insider-journal-9/explore-and-compete-with-segment-leaderboards-1496)
- Live Segments (subscribers, 2025 Apple Watch): banner with segment name and a circle progress indicator as you approach. — search summary of [9to5Mac](https://9to5mac.com/2025/09/04/strava-updates-apple-watch-app-introduces-live-segments/)

### Gaps
- Mobile row anatomy (icon placement, time vs PR delta, colours) not found.

## Notable redesigns and user reactions

### Cited Findings
- 2020: leaderboard paywall backlash (above). — [DC Rainmaker](https://dcrainmaker.com/2020/05/strava-leaderboard-reduces.html)
- 2020: Local Legend "participation trophy" jokes (above).
- 2021: nav overhaul to Home/Maps/Record/Groups/You. — [Cycling Weekly](https://cyclingweekly.com/news/product-news/a-new-look-for-strava-app-with-updates-to-the-navigation-bar-498270)
- 2025 record-screen redesign judged "an improvement, but low on the excitement scale" by one reviewer. — [the5krunner](https://the5krunner.com/2025/07/16/strava-app-redesign/)
- A Zwift Insider post asks Strava to fix how starred segments display (undated). — [Zwift Insider](https://zwiftinsider.com/strava-segment-display/)
- A 2023 Pratt critique notes orange top icon row vs larger labelled bottom bar and bottom-centre Record button (start-activity flow only). — [IXD@Pratt](https://ixd.prattsi.org/?p=33047)

### Gaps
- No 2025 to 2026 user-reaction sources specific to segment/leaderboard UI found; Reddit not reachable.

## Recommended next step for the report writer
Capture screenshots directly (Mobbin, App Store, or the live app) for the segment page, leaderboard rows, and Maps sheet; text sources cannot supply hierarchy, alignment, colour or motion details.
