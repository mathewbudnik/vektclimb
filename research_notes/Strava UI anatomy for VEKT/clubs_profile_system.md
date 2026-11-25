# Strava mobile UI anatomy: Clubs, You tab, Challenges/Trophies, tab bar, design system, Year in Sport

Overall source quality: web research only (no direct app screenshots). Official Strava support pages and press coverage give structure; visual specifics (type scale, spacing, exact icon style, dark mode, 2024-26 redesign reaction) are mostly NOT verifiable from the sources found. Gaps are flagged.

## Clubs (club page, leaderboard, feed)

### Takeaway
On mobile a club page is a title header with a settings icon, a horizontally scrolling tab carousel (Overview / Activities / Stats / Share), and a Join button for non-members. The leaderboard is a weekly top-10 list that also shows your own rank with the athletes directly above and below you.

### Cited Findings
- Header: club name at top, settings icon top-right (admins edit settings); small icons below the name give info/actions. Tab carousel near top: Overview, Activities, Stats, Share (admins also get an edit-details action). — [Strava Support: Clubs on the Mobile App](https://support.strava.com/hc/en-us/articles/221622188-Clubs-on-the-Mobile-App)
- Primary action: "Join Club" for public clubs; invite-only clubs show "Pending" until an admin approves. Main view previews upcoming events and recent posts. — [Strava Support](https://support.strava.com/hc/en-us/articles/221622188-Clubs-on-the-Mobile-App)
- Overview tab lists members (admins manage roles). Activities tab = club feed. Share tab = share via social/email/text. Members can post in the club feed if settings allow. — [Strava Support](https://support.strava.com/hc/en-us/articles/221622188-Clubs-on-the-Mobile-App)
- Stats tab (clubs of 500 or fewer members) includes a scatterplot of member efforts, weekly club totals, and a leaderboard. Leaderboard shows top 10 for the week; if you are outside it, scroll to see your standing and the athletes directly above and below you. Web shows top 100. — [Strava Support](https://support.strava.com/hc/en-us/articles/221622188-Clubs-on-the-Mobile-App); [Strava Support: Clubs on Strava](https://support.strava.com/hc/en-us/articles/216918347-Clubs-on-Strava)
- Leaderboard has current and previous week and sport categories matching the club's sport type. Clubs over 50,000 members have no Recent Activity feed. — [Strava Support: Clubs on Strava](https://support.strava.com/hc/en-us/articles/216918347-Clubs-on-Strava)
- Events: admins/owners create ride or run events; RSVP'd members notified 24 hours before. — [Strava Support](https://support.strava.com/hc/en-us/articles/221622188-Clubs-on-the-Mobile-App)
- 2016 mobile club launch introduced the scatter-plot comparison and discussion boards (old info). — [BikeRumor 2016](https://bikerumor.com/2016/10/26/strava-wants-social-takes-club-functionality-mobile/)
- Clubs are reached via the Groups tab (since the May 2021 tab change), not from Home. — [Cycling Weekly](https://www.cyclingweekly.com/news/product-news/a-new-look-for-strava-app-with-updates-to-the-navigation-bar-498270)

### Inferences
- Skeleton for a Crew page: name + settings gear, tab carousel, one primary Join/Pending button, then events/posts preview. Leaderboard design worth copying: short list (10) plus "you, one above, one below" window so every member sees their own context.
- Strava hides the club feed at large sizes; for small gyms this is not a concern.

### Gaps
- Exact visual order/size of header blocks (banner image, avatar, member count) not documented in text; needs screenshots (Mobbin etc.). Not retrieved.

## You tab: progress, stats, trophy case, calendar/streaks

### Takeaway
You tab merges the old Profile and Training tabs. Documented sections are Progress (recent activity summary, subscriber progress summary with sport and date-range picker, Training Log preview) and Activities (full list, filter/sort). Trophy Case is reached by tapping the profile picture at the top, not a top-level section.

### Cited Findings
- You tab consolidates activities and stats; sub-sections Progress ("details of recent activities") and Activities (all uploads, filter/sort by sport, distance, time, elevation, date range, exercise type). — [BikeRadar](https://www.bikeradar.com/news/strava-beta-test-layout/)
- Subscribers get a progress summary at top of Progress with sport type and custom date-range selection; Training Log reached via You > Progress by tapping the Training Log preview; filters for sport and for time/distance/elevation. — [Strava Support: Training Log](https://support.strava.com/hc/en-us/articles/206535704-Training-Log)
- Trophy Case on mobile: You > tap profile picture at top > scroll to "All trophies". Single page of finisher badges ordered by completion date; four most recent also show on the profile; tapping a badge shows challenge details. Only completed challenges appear. — [Strava Support: Trophy Case](https://support.strava.com/hc/en-us/articles/216918557-The-Strava-Trophy-Case)
- Profile page tabs include Trophy Case, Followers, KOMs/CRs (description of profile page). — [Strava Support: Profile Page](https://support.strava.com/hc/en-us/articles/216917697-Your-Strava-Profile-Page)
- Pratt critique (Jan 2023): top utility row of small unlabeled orange icons (bell, settings cog, add friends, +); bell disappears on You tab while others persist. — [IXD@Pratt](https://ixd.prattsi.org/?p=33047)

### Inferences
- Pattern: summary-first (progress), long list second, trophies tucked behind the avatar. Achievements are a destination, not a hero block.

### Gaps
- Calendar/streak visuals, weekly bar chart, "consistency" streak UI: no source found describing them. Not verified.
- Current block order on the You tab for 2025-26 not verified; sources are 2021-2023.

## Challenges and trophies/badges

### Takeaway
Challenge badges were redesigned by studio Illo (announced Jan 2023) from abstract geometric to character illustrations, with a different colour palette each month. In-app badges are static.

### Cited Findings
- 20 badges, each in 12 colour variations (one per month); 12 backgrounds plus an in-app layout. Replaced previous abstract geometric look with ungendered characters in exaggerated, tilted, dynamic poses to imply motion since badges are static. Aim: positive, fun, low pressure/guilt. — [It's Nice That](https://itsnicethat.com/news/illo-strava-graphic-design-illustration-200123); [Illo](https://illo.tv/strava)
- Palette stays anchored to Strava orange; white used for balance. Featured palette: orange #fc5200, blue #3fa3eb, pink #fc6ddb, yellow #ebd944, green #9bb628. — [Illo](https://illo.tv/strava)
- Preview GIF shows subtle movement but in-app badges are static (no earn animation documented). — [It's Nice That](https://itsnicethat.com/news/illo-strava-graphic-design-illustration-200123)
- Challenges live under Groups tab. — [Cycling Weekly](https://www.cyclingweekly.com/news/product-news/a-new-look-for-strava-app-with-updates-to-the-navigation-bar-498270)
- Community complaint (listed in search as Aug 2026) that group challenges don't appear in Trophy Case. — [Strava Community Hub](https://communityhub.strava.com/developers-api-7/group-challenges-we-need-to-talk-13796)

### Inferences
- Badge shape is not a fixed medal: character-in-scene on a coloured field. Monthly recolour is a cheap way to keep a trophy shelf feeling alive.

### Gaps
- Earn animation/celebration screen on completion: not found. Badge outer shape (circle vs. square) not confirmed in text.

## Bottom tab bar

### Takeaway
Five tabs since May 2021: Home, Maps, Record (centre), Groups, You. Record is large and central.

### Cited Findings
- Old: Feed, Explore, Record, Profile, Training. New: Home, Maps, Record, Groups, You. Record keeps the middle position. — [Cycling Weekly, 5 May 2021](https://www.cyclingweekly.com/news/product-news/a-new-look-for-strava-app-with-updates-to-the-navigation-bar-498270)
- Home = friends' activities; Maps = segments/routes/saved; Groups = challenges and clubs; You = merged Profile+Training. — [Bikerumor](https://bikerumor.com/2021/05/05/strava-redesigns-their-app-navigation-to-make-it-easier-to-track-rides-find-friends/)
- Bottom bar uses larger labeled icons with Record centred; top row uses small unlabeled orange icons. — [IXD@Pratt](https://ixd.prattsi.org/?p=33047)
- Reaction (2021): mixed; outage/launch issues blamed on rollout load; one reviewer says tabs may have reduced visibility of segments and profile. — [Road.cc](https://road.cc/content/news/strava-down-morning-many-users-after-major-update-283109); [Bikerumor](https://bikerumor.com/2021/05/05/strava-redesigns-their-app-navigation-to-make-it-easier-to-track-rides-find-friends/)
- A later Record redesign added real-time map tracking and streamlined sport selection (secondary report, GB News, date unconfirmed; page paywalled). — [GB News](https://www.gbnews.com/tech/strava-major-update-record-android-ios)

### Gaps
- Outline vs filled active icons, active colour (likely orange), Record button shape: not confirmed by any source. Newer 2024-26 nav changes not found.

## Design system (typeface, colour, icons, spacing, motion, dark mode)

### Takeaway
Orange is reliably documented; typeface is NOT verified.

### Cited Findings
- Orange: #FC4C02 cited on a third-party design write-up; #fc5200 cited by Illo for the badge palette. Not from an official brand page. — [Illo](https://illo.tv/strava); [webdesignhot (third party)](https://www.webdesignhot.com/design.md/strava/diff/cohere/)
- Typeface: one third-party write-up claims custom "Boathouse"; another says system sans stack. Contradictory and unofficial; treat as unverified. — [dinhdanh.com](https://dinhdanh.com/ai-prompt-studio/strava.md); [oppadu](https://www.oppadu.com/tools/design-systems-site/brand/strava.html)
- Feed cards separated by negative space and slight shadows (2023 critique). Orange appears on utility icons and route icon. — [IXD@Pratt](https://ixd.prattsi.org/?p=33047)
- Subscription rebrand visual system underpins the 2024 Year in Sport; motion language described as "fluid, energetic, and grounded in natural movement". — [Rive](https://rive.app/blog/strava-year-in-sport-built-with-rive)

### Gaps
- Type scale, weights, icon library, spacing grid, dark mode, motion tokens: no authoritative source found. Check brand.strava.com or inspect screenshots.

## Year in Sport

### Takeaway
Full-screen animated story sequence, Instagram-Stories-style, data as hero, built for sharing; since 2025 subscriber-only.

### Cited Findings
- 2020 system by studio Manual: sequence of narrative "chapters"; about 3 minutes; skip between animations like Stories; built from lines, dots, colour strips, circles and type; uppercase stat labels; palette moved beyond orange/grey/black to muted navy and olive drawn from apparel and race bibs; motion in After Effects via Lottie. Social tiles pair an athlete photo with icons and a headline stat. — [It's Nice That](https://www.itsnicethat.com/articles/manual-strava-year-in-sport-graphic-design-150321) (2021, older)
- 2024: rebuilt in-house in Rive; state machines and data binding personalise across 14 languages; route flyover of favourite route; combines activity photos, kudos, comments, stats; 5.87M viewers, 2.6M shares. 2025: subscribers only, 3.2M viewers, 30,200 new subscriptions, 110,000 trial starts. — [Rive](https://rive.app/blog/strava-year-in-sport-built-with-rive)
- 2025 window 8 Dec 2025 to 23 Jan 2026, in-app only, subscription required. — [Strava Support](https://support.strava.com/hc/en-us/articles/22067973274509-Your-Year-in-Sport); [Gadgets & Wearables](https://gadgetsandwearables.com/2025/12/20/strava-year-in-sport/)
- Paywall drew press criticism. — [T3](https://t3.com/tech/dear-strava-we-have-a-paywall-problem-thats-gone-a-step-too-far)

### Inferences
- Shareability levers: personal photo + one headline number per card, comparison to peers, route flyover, and entry points timed to high motivation.

### Gaps
- Exact 2025 card order and layout not found (Rive page lacks it).
