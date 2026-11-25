# Core loop and the "logging moment" reward in activity-tracking and habit apps (model for VEKT)

## Strava: post-upload sequence and retention evidence

### Takeaway
Strava's post-upload reward is mostly social (kudos) and competitive-by-presence (Local Legend counts efforts over a rolling 90 days, not speed). Controlled evidence that kudos raise activity exists but comes from a corporate wellness app, shows about 5% more weekly activity, and fades after ~10 months. I found no peer-reviewed study linking kudos or achievements to Strava account retention.

### Cited Findings
- Local Legend goes to the athlete with the most completions of a segment in a rolling 90-day window, regardless of pace; older efforts drop out and private activities do not count. — [Strava support](https://support.strava.com/hc/articles/360043099552-Local-Legends)
- Local Legend progress is surfaced via the segment results of your most recent ride or run; some graphs were subscriber-gated (2020-21 articles, may be outdated). — [Cycling Weekly](https://cyclingweekly.com/news/latest-news/strava-unveil-new-segment-feature-that-lets-you-a-top-leaderboards-without-being-fastest-457564)
- Controlled-ish study (Babar, Curley, Ke, Liu, Sheffler; corporate wellness program, ~4 years of data, self-reported exercise, cash incentives ran throughout): viewing a kudos raised weekly activity frequency about 5%; the effect waned, tapping out after ~10 months. Personalized motivational messages worked most for low-activity users and their impact grew over time. — [Well+Good summary](https://www.wellandgood.com/?p=938901); [UMN experts page](https://experts.umn.edu/en/publications/the-effects-of-digitally-delivered-nudges-in-a-corporate-wellness/)
- Radboud University study of 329 members across five Dutch Strava clubs over one year: those receiving more kudos ran more; athletes with kudos turned off ran less; in four of five clubs, peer behaviour mattered more than kudos. — [Running Magazine (secondary report)](https://runningmagazine.ca/?p=91520)
- Fitness app benchmark of 31% 90-day and 19% annual retention (Alchemer, 2021, cited second-hand); Strava-specific 30-day retention figures (16% iOS, 8% Android) are third-party estimates I could not verify. Treat as weak. — [Alchemer via search summary](https://www.alchemer.com/resources/blog/tough-love-tuesday-stravas-missed-opportunity-to-drive-mobile-app-retention-and-gain-actionable-product-feedback/)

### Inferences
- The strongest measured mechanism is peer visibility and peer behaviour, which fits VEKT crews. Reaction-type rewards decay, so they should not be the only hook.
- Local Legend is a presence-over-performance territory mechanic (count of repeats in a window), which is structurally the closest existing analogue to "hold a wall by logging".

### Gaps
- No Strava-authored data on kudos, achievements or the summary screen versus retention. No authoritative description of the current post-upload screen sequence was found.

## Duolingo: lesson-complete sequence, streaks, leagues, what backfired

### Takeaway
Duolingo's published A/B results are about making the streak easier to start and harder to lose: decoupling streak from the daily goal (+3.3% D14 retention), Streak Wager (+14% D7), Weekend Amulet (+4% return in a week). Leagues are reported only as increasing lessons started and completed, without numbers. Duolingo reports 600+ streak experiments but few numbers are public.

### Cited Findings
- Separating the daily goal from the streak (one lesson extends the streak): +3.3% Day-14 retention, +1% daily active learners, +10.5% learners on a streak, +19% for new learners; trade-off: fewer learners reached their daily goal. Later non-experimental: learners on a 7+ day streak up over 40%. All company-reported relative changes. — [Duolingo blog](https://blog.duolingo.com/improving-the-streak)
- Streak Wager: significant gains at D1, D7, D14, with D7 largest at +14%. Weekend Amulet: 4% more likely to return a week later, 5% less likely to lose the streak. — [Duolingo blog](https://blog.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals)
- Duolingo PM interview: 600+ streak experiments; copy change "continue" to "commit to my goal" significantly raised retention; letting users choose streak length raised retention; tying streaks to XP confused users, one completed lesson a day worked better; first 7 days are the most fragile. No percentages given. — [Lenny's Newsletter](https://www.lennysnewsletter.com/p/duolingo-streaks)
- Leaderboards on iOS increased lessons started and completed and were launched to all users; no numbers published. — [Duolingo blog](https://blog.duolingo.com/improving-duolingo-one-experiment-at-a-time)
- Backfire example: an offline "Plus" upsell raised purchases but slightly lowered retention and DAU, so the experiment was shut down. — [Duolingo blog](https://blog.duolingo.com/improving-duolingo-one-experiment-at-a-time)

### Inferences
- The biggest lever documented is lowering the bar for "counted today" and offering loss-protection, not richer celebration.
- A lone loss-protection mechanic should be paired with a trade-off check (fewer people hit the bigger goal).

### Gaps
- No published numbers for Streak Freeze, Streak Society, milestone animations, or the lesson-complete screen sequence. A "17% time spent from leaderboards" figure I recalled could not be verified and is excluded.

## Apple Fitness rings, goal-gradient and endowed progress

### Takeaway
I found no controlled study of Apple rings specifically. The general goal-gradient and endowed-progress literature is solid: customers accelerate near the reward, and pre-credited progress speeds completion; but effort resets after the reward.

### Cited Findings
- Kivetz, Urminsky and Zheng (2006, J. Marketing Research), café card: interpurchase times fell about 20% (0.7 days) from first to last purchase; mean card completion 24.6 days versus 29.4 days at the initial rate (16%). — [Paper PDF](https://business.columbia.edu/sites/default/files-efs/pubfiles/1200/goalgradient.pdf)
- Same paper, illusory progress: 12-stamp card with two bonus stamps completed the ten required purchases in 12.7 days versus 15.6 days for a 10-stamp card (about 20% faster). — [Paper PDF](https://business.columbia.edu/sites/default/files-efs/pubfiles/1200/goalgradient.pdf)
- Same paper, post-reward resetting: after redeeming a first card, members' early purchases on the second card were slower than the last ones on the first, i.e. effort resets after reward. — [Paper PDF](https://business.columbia.edu/sites/default/files-efs/pubfiles/1200/goalgradient.pdf)
- Nunes and Drèze (2006, J. Consumer Research) car wash: 300 cards, both groups needed 8 paid washes, one card pre-stamped with 2 of 10; endowed group completed more often and faster. Specific completion rates (34% vs 19%) are from my memory and were not verified here. — [Search summary](https://siliconcanals.com/t-car-wash-loyalty-cards-endowed-progress/)
- Apple markets rings as three goals closed daily with a weekly tailored Move goal; Apple cites no trial data. A first-person account says goals must be challenging but not too hard and that users lowered goals to protect streaks (anecdote). — [Apple](https://www.apple.com/au/watch/close-your-rings/); [Macworld](https://www.macworld.com/article/3179972/i-closed-my-rings-for-500-days-by-cracking-the-apple-watch-code.html)

### Inferences
- Reset-after-reward implies a territory "capture" moment may be followed by a lull; the next goal should be visible at the moment of capture.
- Pre-credited progress (endowed) suggests a new player or new wall should start partly filled.

### Gaps
- No Apple-published or independent study quantifying ring-closing effects or ring-closure animation; no goal-gradient study in gamified fitness trackers retrieved.

## Peloton: leaderboards, milestones, high fives

### Takeaway
Peloton's social features (live leaderboard, tap-an-avatar high fives, streak and milestone badges feeding Club Peloton points) are well documented as design, but I found no independent or company retention data for any of them.

### Cited Findings
- High fives: tap a rider's avatar next to their leaderboard name; a pop-up notification appears on the recipient's screen during class. — [Peloton blog](https://www.onepeloton.com/blog/peloton-community-features)
- Club Peloton: 2 points per workout day plus streak and milestone bonuses; points are not based on output or leaderboard rank. Streak badges extended to 10 years; milestone badges to 10,000 (fan site report). — [Peloton](https://onepeloton.com/club-peloton); [Pelobuddy](https://www.pelobuddy.com/?p=44291)
- Peloton-cited survey of 1,036 members on loneliness (2024) reported social-need benefits; only available via Peloton's own blog. A 104-user exploratory essay lists high fives, social media and meet-ups as engagement categories (not peer reviewed). — [Peloton blog](https://www.onepeloton.com/en-GB/blog/online-fitness-community); [Thrive Global](https://community.thriveglobal.com/applying-the-magic-of-peloton/)
- Churn anecdote: a long-time member cancelled over price and habit fatigue. — [RevenueCat](https://www.revenuecat.com/blog/growth/peloton-retention-takeaways.md)

### Inferences
- Points tied to presence rather than performance parallels VEKT's logging-as-only-input and avoids rewarding only the strongest climbers.

### Gaps
- No measured effect of high fives, leaderboards or milestones on retention; no evidence on after-activity social presence.

## Climbing-specific logging apps

### Takeaway
I found very little primary evidence. The searchable record shows data-loss and repeat-logging pain points, not reward-moment design.

### Cited Findings
- Kilter app App Store reviews mention a non-functional release and a v1.1 fix for ascents disappearing from logs. — [App Store listing via search](https://apps.apple.com/au/app/toplogger/id1289479862) (listing surfaced in search; Kilter-specific page not individually fetched)
- A Mountain Project thread on another app: a major complaint was logging repeats, with repeats showing as zero-star sends; a Moonboard user reported logbook entries vanishing. — [Mountain Project](https://www.mountainproject.com/forum/message/118579097)
- TopLogger reviews: one user said an update was slower and did not fit the screen; the aggregator's sentiment score rests on 11 reviews (weak). — [JustUseApp](https://justuseapp.com/en/app/1289479862/toplogger/reviews)

### Inferences
- Trust in the log (never lose a send, handle repeats) is a prerequisite; a reward moment on top of an unreliable log would be undermined.

### Gaps
- No Reddit threads, Crimpd, Griptonite, Vertical-Life, 8a.nu or Moon moment-of-reward descriptions retrieved. Taps-to-log versus completion rates: no authoritative study found.

## General literature: variable vs fixed rewards, logging friction

### Takeaway
Not researched in depth within the tool budget. The only evidence gathered is above (goal-gradient, endowed progress, Duolingo friction reduction).

### Cited Findings
- Reducing the requirement for counting a day (one lesson) increased streaks and D14 retention. — [Duolingo blog](https://blog.duolingo.com/improving-the-streak)

### Inferences
- Duolingo's result is the best available proxy for "lower logging friction raises retention", though the cost was fewer people hitting the larger goal.

### Gaps
- No sourced numbers on variable-ratio rewards or taps-to-log versus completion.

## Translation to VEKT

1. Make the smallest log count. Duolingo's one-lesson-counts change gave +3.3% D14 retention and +19% streak share for new users ([source](https://blog.duolingo.com/improving-the-streak)). For VEKT, one logged send should be enough to touch territory; keep it a one or two tap action with grade pre-selected from the wall.
2. Show the next threshold at the moment of logging. Goal-gradient: purchase intervals fell ~20% near the reward ([Kivetz](https://business.columbia.edu/sites/default/files-efs/pubfiles/1200/goalgradient.pdf)). After a log, show progress toward holding or gaining the wall in that tier ("2 more V4s to hold").
3. Pre-credit progress. Endowed progress (12-stamp card done 20% faster) suggests new players, or newly opened walls, begin with some progress filled, framed honestly.
4. Expect post-reward reset. Kivetz found slowdown right after redemption. When a wall is captured, immediately present the next, nearer target so the log after capture is not a lull.
5. Count presence, not just peak performance. Strava Local Legend (most efforts in rolling 90 days, pace irrelevant) and Club Peloton (points for showing up) both reward repeat attendance. This fits wall-holding by volume per tier.
6. Put the social reward on the crew. Peer behaviour beat kudos in 4 of 5 Strava clubs; kudos gains were ~5% and faded by ~10 months ([Well+Good](https://www.wellandgood.com/?p=938901)). Make crew impact visible ("your send moved the crew up a wall") rather than relying on like-style reactions.
7. Add loss protection, with a trade-off check. Streak Wager (+14% D7) and Weekend Amulet (+4% return, -5% streak loss) show protection helps. For climbers, rest days and trips matter; a hold-grace window on territory is the analogue. Monitor whether it lowers ambition (Duolingo saw fewer daily-goal completions).
8. Protect trust in the log. Climbing-app complaints centre on vanished logs and awkward repeat logging; make repeats and edits first-class, and confirm saves immediately.
9. Do not over-index on celebration. No published number isolates celebration animation as a retention driver; invest first in the count-rule, progress, and crew effects, and test any fanfare.
10. Test everything. Duolingo's own offline-upsell test lowered retention while raising revenue. Gate each new mechanic behind a retention metric (D7/D14) and a guardrail.
