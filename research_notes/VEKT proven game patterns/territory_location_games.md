# Territory-control and location-based game mechanics, as a model for VEKT

Evidence quality note: most primary design postmortems for these games are not public. Niantic rarely publishes retention data. Numbers below are mostly mechanics (rates, caps, windows) from press, official help pages and fan wikis; measured engagement effects are mostly absent and are flagged as gaps. Anecdote is labelled.

## Ingress: what kept players engaged for years, and what drove burnout, spoofing and griefing

### Takeaway
Ingress ran on a decay-driven hold loop (portals decay, so holding requires repeated visits) plus a duration medal (Guardian) and a strong faction community. Documented problems are spoofing, multi-accounting and real-world harassment. I found no Ingress-specific burnout or retention data; the community-as-retention claim is anecdotal.

### Cited Findings
- Guardian medal counted consecutive days holding a portal, tiers from 3 days (Bronze) to 150 days (Onyx); the count ended when the portal was neutralised by attack or decay, or flipped. Retired 2 April 2018 (fan channel, secondhand). — [IUENG fan channel](https://t.me/s/IUENG/4331), [FevGames Guardian](https://fevgames.net/ingress/ingress-guide/concepts/medal/guardian/)
- Standard portal decay is reported as 15% per day, with a statement that it would return to 15% "to increase the Portal turnover rate" (fan-channel relay of an announcement; a 30%/day rate during one event is an unconfirmed rumour). — [IUENG fan channel](https://t.me/s/IUENG/4321)
- Frozen portals (unable to decay) were a reported bug class; they are only recoverable by neutralising and recapturing. Fan report, unconfirmed. — [IUENG_Extra](https://t.me/s/IUENG_Extra/396)
- Niantic states its proactive systems cannot catch all cheating (location spoofing, rooted devices, automation) and it relies on user reports. — [Niantic gameplay fairness](https://nianticlabs.com/news/gameplay-fairness) (page now redirects to Scopely; I could not re-fetch the body)
- Red Bull and Vice describe agents using spoofing, bots and multiple accounts, and report rivals being tailed in real life; a 2014 blog post claims physical assaults. All journalism or anecdote. — [Red Bull](https://www.redbull.com/gb-en/ingress-rpg-gaming), [Vice](https://www.vice.com/en/article/how-an-augmented-reality-game-escalated-into-real-world-spy-warfare), [Kill Ten Rats](https://www.killtenrats.com/2014/04/30/realization-retention)
- A 2014 blog post argues retention dropped around levels 5-6, linked to first PvP exposure; the author admits no data. — [Kill Ten Rats](https://www.killtenrats.com/2014/04/30/realization-retention)
- Academic interviews (13 seasoned Rotterdam players) show players reshape the city around play; community ties are repeatedly cited as why people stay. Not about territory loss. — [Sung 2018 via search summary; Windleharth and Lee 2020 AMCIS](https://www.vice.com/en/article/how-an-augmented-reality-game-escalated-into-real-world-spy-warfare)
- Territoriality research (CityConqueror) argues human territorial behaviour can be designed in to support motivation and engagement. — [Papangelis et al., "Get off my lawn!" CHI EA 2017](https://eprints.nottingham.ac.uk/44508)

### Inferences
- Decay of about 15% per day implies a portal needs attention within a few days to a week; a hold medal that resets on loss rewards persistence, but it also makes loss (even from bugs) feel unfair. For VEKT, a monthly hold has a built-in clock, so a duration medal is optional.
- Rewards tied to number or duration held invite spoofing and multi-accounting once there is a gap between reward and verification. Climbing sends are self-reported unless the gym verifies; this risk applies to VEKT.

### Gaps
- No official Ingress postmortem, retention curve or burnout data found.
- The Guardian retirement rationale is secondhand (fan channel).

## Pokémon GO gyms: 2016 prestige vs 2017 motivation and decay rework

### Takeaway
The 2016 prestige system let organised groups and spoofers hoard gyms and froze casual players out; the June 2017 rework made defenders lose motivation over time and by losing battles, so no gym could be held indefinitely, and paid out coins for time held with a daily cap. Launch reception was negative, the coin cap was cut within days, and no public data shows measured effects on gym turnover or the shift to raids.

### Cited Findings
- Prestige was the gym basis from launch (6 July 2016) until 22 June 2017: attacking lowered a gym's prestige, defeating all defenders triggered an extra drop, and levels set how many defenders it held. — [Bulbapedia](https://m.bulbapedia.bulbagarden.net/wiki/Prestige)
- Problems with the old system (iMore, Rene Ritchie): spoofing, "bubble-stratting" (low-CP defenders to raise gyms to level 10 fast), multiple accounts (10, 20 or more), account "shaving/cycling", GPS "sniping" for Blissey/Snorlax, hoarding (rewards capped at 10 gyms but some held 20-30, which "froze casual players out"), and griefing. Rewards were 10 coins and 500 Stardust per gym, up to 100 coins and 5,000 Stardust, claimable every 21 hours. — [iMore](https://www.imore.com/pokemon-go-new-gym-system)
- Niantic CEO John Hanke called the gym battle system part of a "rudimentary" version of the game. — [iMore](https://www.imore.com/pokemon-go-new-gym-system)
- 2017 rework: defenders ordered by assignment, six unique defenders; motivation drops when a defender loses battles or over time; stronger Pokémon lose motivation faster; berries restore motivation (and give Stardust); when motivation hits zero the Pokémon returns to its trainer. — [Game Informer](https://gameinformer.com/b/news/archive/2017/06/19/pok-233-mon-go-completely-reworking-gym-system-adding-co-op-raids-and-all-new-items), [Escapist](https://www.escapistmagazine.com/gyms-have-been-totally-revamped-in-pokemon-go-what-you-need-to-know/)
- Gym badges: taking a gym earns a badge; visiting and playing it more raises its level; higher levels give more XP and items per visit. — [Game Informer](https://gameinformer.com/b/news/archive/2017/06/19/pok-233-mon-go-completely-reworking-gym-system-adding-co-op-raids-and-all-new-items)
- Coins are paid only when a defender leaves the gym, scaled to time held. Early version reportedly 100 coins/day and 1 coin/hour, cut in half in following days; Niantic's help centre now says 50 coins/day cap, accrual 1 coin per 10 minutes, regardless of how many Pokémon return. — [Mic](https://www.mic.com/articles/180843/pokemon-go-gym-update-coins-per-day-awarded-faster-but-lower-daily-limit), [Niantic help](https://niantic.helpshift.com/hc/en/6-pokemon-go/faq/383-earning-the-defender-bonus), [Christian Post](https://www.christianpost.com/trends/pokemon-go-update-niantic-labs-introduces-lower-pokecoin-daily-limit.html)
- Conflict: Gameranx reported the day-one cap as 50, other sources 100. — [Gameranx](https://gameranx.com/features/id/110911/article/pokemon-go-gym-raid-update-overview-everything-we-know-so-far/), [Bulbanews](https://bulbanews.bulbagarden.net/wiki/Details_on_Pok%C3%A9mon_GO%27s_Gym_overhaul_revealed)
- Launch reaction: Kotaku reported players could not hold a gym long enough to earn coins; GamesRadar headline said players hated it. — [Kotaku](https://kotaku.com/pokemon-gos-new-gyms-are-off-to-a-rocky-start-1796369786), [GamesRadar](https://www.gamesradar.com/the-new-pokemon-go-gym-update-is-live-and-surprise-people-hate-it)
- Community opinion (players, not data): the 50-coin cap limits hoarding and spoofing. — [Mic](https://www.mic.com/articles/180843/pokemon-go-gym-update-coins-per-day-awarded-faster-but-lower-daily-limit)
- Reddit anecdote (2024): gyms stand longer and fill slowly, raids emptier; blame placed on remote-raid nerfs. Not measured. — [r/TheSilphRoad mirror](https://lr.sudovanilla.org/r/TheSilphRoad/comments/1cqbqt1/has_the_interest_in_the_game_dropped/l3r6oar/?context=3), [Sportskeeda](https://sportskeeda.com/pokemon/latest-stats-suggest-significant-drop-pokemon-go-remote-raids)
- NPR 2017: hard-core players stayed and made gyms more competitive. — [NPR](https://www.npr.org/sections/alltechconsidered/2017/07/01/534398812/a-year-later-pok-mon-go-has-leveled-out-and-left-fans-wanting-more)

### Inferences
- The rework's shape (forced decay, losing battles drains the holder, capped payout independent of how many you hold) is aimed at the hoarding and anti-newcomer failure modes named by iMore. Niantic's own rationale was not found, so this is inference.
- A hold reward that only pays out when you lose the hold (coins on eviction) ties loss to a payoff; reception suggests that holds too short to pay anything felt bad.

### Gaps
- No Niantic statement of why, no metrics on gym turnover, coin spend or the raid shift. Reconstructing the date and number of the coin cap changes relied on secondary articles.

## Turf, Strava segments (KOM/QOM vs Local Legends), Zombies Run, Orna, Run An Empire, INTVL, Paper.io-style

### Takeaway
Turf offers the best-documented numeric tuning: points per takeover vs points per hour inversely valued by zone traffic, with explicit design anti-gaming zones. Strava Local Legends (June 2020) deliberately rewards frequency (most efforts in a rolling 90 days) because speed boards are unreachable in many places; I found no measured effect, only complaints about commuter bias.

### Cited Findings
- Turf: two income streams, one-time takeover points (TP) and points per hour (PPH) paid every minute for held zones (sum of PPH divided by 60). Hard-to-reach zones give more TP and less PPH; busy zones give less TP and more PPH. A table runs from 250 TP/+0 PPH to 140 TP/+4 PPH. — [Turf wiki Zone](https://wiki.turfgame.com/en/wiki/Zone), [Turf wiki TP](https://wiki.turfgame.com/en/wiki/TP), [Strategy guide](https://wiki.turfgame.com/en/wiki/Strategy_guide)
- Turf introduced 0-PPH zones in 2013, reportedly to stop players from grabbing many zones in inactive countries for PPH. A GPS bonus shortens the next takeover time by 5 seconds; a neutral bonus gives 50 points. Fan wiki, not official. — [Turf wiki TP](https://wiki.turfgame.com/en/wiki/TP), [Bonus](https://wiki.turfgame.com/en/wiki/Bonus)
- Turf strategy: take zones in busy areas late at night to hold them longer and earn more PPH (guide, anecdotal). — [Strategy guide](https://wiki.turfgame.com/en/wiki/Strategy_guide)
- Strava Local Legend: the rider with the most efforts on a segment in a rolling 90-day window; separate men's and women's titles; only first gets a laurel, top 10 are notified; private activities do not count; multiple efforts on one day all count; free users can win it, premium users see progress graphs. — [DC Rainmaker](https://www.dcrainmaker.com/2020/06/strava-legends-feature.html), [BikeRadar](https://www.bikeradar.com/news/strava-local-legend/), [Strava community FAQ](https://communityhub.strava.com/t5/strava-insider-journal/your-guide-to-local-legends/ba-p/15854)
- Stated purpose: address concerns over how hard it is to get onto KOM/QOM boards in some areas (pro races, a few strong locals), and reward dedication to "encourage people to get out and ride even more". Calculation across more than 20 million segments was a staged-rollout reason. — [BikeRadar](https://www.bikeradar.com/news/strava-local-legend/)
- Observed thresholds (one author, DC Rainmaker): a Local Legend had 22 attempts in 90 days on one segment; women's board needed only 2 attempts on another; 6 and 23 on others. Anecdote from one writer's neighbourhood. — [DC Rainmaker](https://www.dcrainmaker.com/2020/06/strava-legends-feature.html)
- Criticisms: commuter bias, boards not seeded with 90 days of history at launch, perceived pointlessness; Runner's World called the gender split a consolation prize. — [DC Rainmaker](https://www.dcrainmaker.com/2020/06/strava-legends-feature.html), [Runner's World SA](https://www.runnersworld.co.za/race-news/strava-rewards-consistency-not-speed-so-why-divide-local-legends-by-gender/)
- Strava gamification research: fitness-app social features can sustain habits but some users develop obsessive tendencies. Direct study of losing a KOM not found. — [Cycling Weekly](https://cyclingweekly.com/news/latest-news/danger-that-strava-can-fuel-obsessive-tendencies-according-to-new-study-448096)
- Run An Empire: 2016 dev post added "Tile Decay", a one-hour run time cap with 24-hour cooldown, and coin raiding of enemy hexes you run through. — [Run An Empire](https://www.runanempire.com/?p=402)
- Orna: Conqueror's Guild uses Tier brackets so players match others at their level; the dev blog lists goals of keeping competitive integrity at high levels and letting players engage earlier in competitive areas; territories pay income over time. — [PocketGamer](https://www.pocketgamer.com/orna-a-fantasy-mmo-gps-rpg/conquerors-guild), [Orna blog](https://blog.ornarpg.com/of-giants-and-titans-conquerors-guild-monument-and-more/)
- Zombies Run: no territory, but story is the hook; 23 story missions in season one; over 200 missions by 2015; subscription revenue and high retention reported by the studio. — [Six to Start retrospective](https://blog.zombiesrungame.com/2022/03/30/ten-years-of-zombies-run/), [Adrian Hon](https://medium.com/@adrianhon/two-million-runners-five-cdb53cd793a1)
- INTVL: App Store describes routes marking territory and a live leaderboard; reviews (4.6 from ~3,100) say it gets repetitive and the map is hard to read when many run the same territory. — [Grand Screen](https://grand-screen.com/apps/intvl/)

### Inferences
- Turf's TP/PPH split is evidence that a designer can price a hold by how contested it is; a quiet wall in a gym is cheap to hold, a hot one is expensive, and reward can reflect that.
- Local Legend's low thresholds (2 to 23 efforts) show a frequency board is winnable by a determined mid-level user, in contrast with a speed board.

### Gaps
- Paper.io-style games: no design sources found. Zombies Run has no territory data. INTVL and Run An Empire decay rules not documented in reliable sources. No measured Local Legends effect on activity.

## Monthly and seasonal resets: when they re-engage, when they demoralise

### Takeaway
Supercell tuned its Clash Royale seasonal reset repeatedly based on player data and backlash, which shows the amount of reset is a delicate lever. A trophy-loss change was reverted after community reaction. I found no direct data on Clash of Clans, battle passes or Strava monthly challenges.

### Cited Findings
- Clash Royale 2019: season reset pulled players back to a share of trophies above 4000, with players below 4000 unaffected; first announced as keeping 75%, then developer data showed 50% served players better. — [Supercell](https://supercell.com/en/games/clashroyale/blog/news/upcoming-league-season-reset-new-rewards), [Devtrackers](https://devtrackers.gg/clash-royale/p/576d8956-league-season-reset-new-trophy-road-rewards)
- Season 18 change made players lose more trophies per defeat; reverted after poor reception, and the Season 20 reset for players at 4000-6000 trophies was cut to 25% to compensate. — [Clash Royale](https://clashroyale.com/blog/release-notes/trophy-change-revert.html), [Dot Esports](https://dotesports.com/mobile/news/clash-royale-trophy-loss-changes-reverted-for-some-players)
- 2023: reset made dynamic so higher climbers lose less; June 2025: reset lands between 10,000 and 12,000 trophies depending on previous finish. — [Supercell 2023](https://supercell.com/en/games/clashroyale/blog/release-notes/summer-update-is-here-2), [Supercell 2025](https://supercell.com/en/games/clashroyale/blog/release-notes/june-update-2025/)
- Duolingo leagues: weekly, 30 players per group, 10 tiers, matched by similar study habits and time zone; promotion and demotion zones (sources disagree on zone sizes). Duolingo published no engagement lift figure found here. — [Duolingo blog](https://blog.duolingo.com/duolingo-leagues-leaderboards/), [Deconstructor of Fun](https://duolingo.deconstructoroffun.com/mechanics/leagues)
- Commentary (secondary, not Duolingo) says demotion is what makes weekly activity feel necessary. — [Deconstructor of Fun](https://duolingo.deconstructoroffun.com/mechanics/leagues)
- Strava Local Legend windows are rolling (90 days), not calendar resets, so titles lapse unless defended. — [DC Rainmaker](https://www.dcrainmaker.com/2020/06/strava-legends-feature.html)

### Inferences
- Resets that return a fraction of progress (not zero) and shrink the loss for top players keep high performers from feeling punished; the lever is the percentage retained, which Supercell moved several times.
- A reset that is a fresh clean board (as VEKT's monthly) trades long-term accumulation for new-player access.

### Gaps
- No evidence on Clash of Clans seasons, battle pass re-engagement or Strava monthly challenges. No retention data for any reset.

## Keeping the race open to newcomers and casual players

### Takeaway
Documented tools: tier or bracket matching (Orna tiers, Duolingo league matching), frequency-based titles (Local Legends), time-scaled rewards that favour presence over power (Turf PPH), and hold caps (Pokémon GO coin cap, shortened holds). Hoarding by multi-account or high-resource players is the recurring failure mode.

### Cited Findings
- Orna Settlements have tier brackets so players are matched at their level. — [AppSpy](https://www.appspy.com/news/become-the-ultimate-ruler-of-your-neighbourhood-in-orna-the-gps-rpg/), [PocketGamer](https://www.pocketgamer.com/orna-a-fantasy-mmo-gps-rpg/conquerors-guild)
- Duolingo matches each week by study habit and time zone "to keep things as fair as possible". — [Duolingo blog](https://blog.duolingo.com/duolingo-leagues-leaderboards/)
- Pokémon GO 2016: nothing stopped players holding 20-30 gyms, which froze out casual players; 2017 caps coins at 50 per day and drains defender motivation. — [iMore](https://www.imore.com/pokemon-go-new-gym-system), [Niantic help](https://niantic.helpshift.com/hc/en/6-pokemon-go/faq/383-earning-the-defender-bonus)
- Strava: separate women's board reached with far fewer efforts (2 vs 20+) in one author's example, and a free tier can still win. — [DC Rainmaker](https://www.dcrainmaker.com/2020/06/strava-legends-feature.html)
- Run An Empire: one-hour run cap with 24-hour cooldown limits grinding. — [Run An Empire](https://www.runanempire.com/?p=402)
- Turf 0-PPH zones were introduced to blunt farming of inactive areas. — [Turf wiki TP](https://wiki.turfgame.com/en/wiki/TP)

### Inferences
- Per-player caps on what counts per day or per account are a common anti-grind tool; they fit a gym where one person can send dozens of problems in a session.

### Gaps
- No evidence found on rubber-banding or catch-up mechanics in territory games specifically.

## Losing territory: what makes loss feel motivating rather than punishing

### Takeaway
I found little direct evidence on notification wording, shields, revenge loops or grace periods. What exists: Strava notifies the top 10 of a Local Legend board; Pokémon GO pays out on eviction rather than punishing it; Run An Empire lets you raid coins from enemy tiles. The rest is inference.

### Cited Findings
- Strava Local Legend: only first place gets a laurel but riders in the top ten get a notification. — [BikeRadar](https://www.bikeradar.com/news/strava-local-legend/)
- Pokémon GO coin payout happens only when the defender leaves the gym, scaled to time held, so loss triggers a reward. — [Niantic help](https://niantic.helpshift.com/hc/en/6-pokemon-go/faq/383-earning-the-defender-bonus)
- Run An Empire: running through enemy hexes lets you "raid" coins. — [Run An Empire](https://www.runanempire.com/?p=402)
- Pokémon GO defenders return to their owner at zero motivation, so a loss does not destroy an asset. — [Game Informer](https://gameinformer.com/b/news/archive/2017/06/19/pok-233-mon-go-completely-reworking-gym-system-adding-co-op-raids-and-all-new-items)
- Supercell reverted a change that made defeats cost more trophies after community backlash. — [Clash Royale](https://clashroyale.com/blog/release-notes/trophy-change-revert.html)
- Strava-linked research: some users develop obsessive tendencies; no study of KOM-loss messages found. — [Cycling Weekly](https://cyclingweekly.com/news/latest-news/danger-that-strava-can-fuel-obsessive-tendencies-according-to-new-study-448096)

### Inferences
- Loss that comes with a payout, a visible gap to regain ("N more sends") and a recoverable asset reads as a nudge; loss that is silent or permanent reads as punishment.
- Premium progress graphs showing how many more repeats are needed (Strava) are a pattern for "gap to retake".

### Gaps
- No notification-copy test data, shield or grace-period data, or revenge-loop analysis found.

## Translation to VEKT

Assumptions: one gym, walls held per grade tier, most sends in a tier wins the wall for the month, crews add walls into areas and the gym, holds can be contested and fade. Each item below is an implication drawn from the evidence above, not a tested result.

1. Count sends, with a cap per day per wall (Strava counts every effort but Run An Empire and Pokémon GO cap volume). Evidence: Local Legend winners needed 2 to 23 efforts; a pure count rewards volume grinders. Implication: cap counted sends per wall per day (for example one or two) so a hold reflects visits across the month, not one big session.
2. Tier brackets are the newcomer protection (Orna tiers, Duolingo matching, Local Legend women's board). Implication: a beginner competes only against others in their grade tier on a wall; a V-grade tier switch should not let a strong climber farm a lower tier. Consider counting only sends at or above the tier's grade band, and decide whether a climber can hold in more than one tier.
3. Cap what one person can hold (Pokémon GO 20-30 gym hoarding, 10-gym reward cap that did not stop hoarding). Implication: set a hard per-person limit on walls held, or diminishing crew points beyond N walls, so crew totals depend on breadth of members.
4. Decay should be gradual and tied to visits, not a cliff (Ingress 15% per day; Pokémon GO motivation; Strava rolling 90-day lapse). Implication: a hold's margin shrinks over weeks without new sends; a challenger needs to beat the margin, so the fade ends in a contested hold, not an abrupt empty wall.
5. Pay out on loss and show the gap (Pokémon GO coins on eviction; Strava progress graph). Implication: when a wall is taken, tell the loser the exact number of sends to retake it, and credit what they held (a "held for N days" record) so loss does not erase history. A duration medal like Guardian (3 to 150 days) maps to "held for N weeks"; keep it as history, not a streak that resets to zero.
6. Do not reset to zero without a carry-over for the people who earned status (Clash Royale partial resets of 25-50% and dynamic resets). Implication: the monthly reset can clear walls but keep lifetime marks (months held, crew tenure) and give newcomers a clean start at the same time.
7. Price walls by traffic (Turf TP/PPH, 0-PPH zones). Implication: a quiet wall is cheap to hold and a busy wall is dear, so scoring in crews and areas can weight by contest level or by how many climbers attempt the wall, rather than treat all walls equal.
8. Match and expect cheating where self-report meets reward (Ingress spoofing, Pokémon GO multi-accounts, Local Legend commuter flooding). Implication: staff or gym-visible verification for contested holds, one account per member, and a rule on retroactive logging of sends to stop last-minute batch logging.
9. Mind the social cost of status (Pokémon GO "whiners/cheaters" ill-will; Strava obsessive tendencies; Ingress real-world harassment as anecdote). Implication: keep rivalries per wall and crew, not per named person; avoid naming a single "taker" in loss messages; avoid a global leaderboard for one tier that exposes individuals' weaknesses.
10. Make the first hold reachable early (Orna goal "engage earlier in competitive areas"; Local Legend 2 attempts on some boards). Implication: seed some low-traffic walls or tiers so a new climber can hold something in their first week; reset points in the first month of a new member.

Open questions the evidence does not settle: whether notification wording matters, how large the reset carry-over should be, and the right counted-sends cap. These need a pilot with the gym.
