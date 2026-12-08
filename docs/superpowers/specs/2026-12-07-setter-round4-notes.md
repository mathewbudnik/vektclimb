# Setter tool, round 4: owner's notes on the picking flow (2026-12-07)

A running list of what the owner says while picking the app apart. Problems and wishes, not a design. Round 3's tracks are already running; anything here that touches a track is passed to its session, the rest becomes the next round.

## The goal, in the owner's words

"Ultimately, the goal is to have clear communication. Every user should know what's going where. They should know who's next to them. They should know the colors that are next to them and the colors that they're eligible to pick for their boulders. They should know obviously grades... we're trying to almost spoon feed the setters... I'm not saying deny them and give them guardrails that they have to set around, but give them information."

"It still should look like a modern sleek app... I also don't want a ton of random text."

## 1. Tell people what's next to them, including grades

- "Hey, there's someone next to you that has a V5 as well. Or there's someone next to you that has the same colors as you."
- Today the app warns about a neighbour's colour and about a repeated grade inside one setter's own four. It does not mention a neighbour with the same grade.
- Show which colours work in a spot before the setter chooses, not only a warning after.

## 2. Pick your part of the wall on the wall

- "First thing that we do in a day is the setters pick a section of the wall to set in."
- "There needs to be a way that says, okay, I'm setting in this part of the zone... That way other people know what you're doing."
- The whole Comp Wall is "maybe 16 to 20 individual zones that people would set on. A little 4 boulder area."
- Some setters never place their dots on the map, so who is where can't depend on dots.
- The owner saw a sketch (parts of the wall drawn under the wall's line, initials on taken parts) and said "that looks okay... exactly how you have it."

## 3. No manual dot placing

- "I don't even think that people should be manually placing their dots... every single day someone is going in and dragging and dropping and selecting and making sure all the dots are equidistant from each other. That's all manual. It doesn't make sense."
- "You just pick your colors and it essentially auto places."
- The app should know where each dot is, its colour, grade and style, without a "drop-down menu" that is "extremely slow to open".

## 4. Photos were too slow

- "If we're taking a picture of the boulder, which is another thing that we did in the past, it took so long taking pictures of climbs."
- Photos must never be a step in the way of finishing a climb.

## 5. Nothing is set in stone in the morning

- "Sometimes you might grab grades and colors, but you won't necessarily know what makes the most sense right at the moment you're picking. You might be looking at the wall, but you don't have any holds... So you go to the hold room to decide what color you want to set."
- "If I grab an orange V5... but I end up going to the back of the hold room and I'm like, oh, I don't actually want to set an orange V5. I want to set an orange V2. And then my purple is going to be V5."
- "It has to be extremely flexible... if you decide to change your plan, it's very intuitive and easy for them to swap a color or swap something."

## 6. Each gym has its own hold colours

- "Just remember the colors for the respective gyms. Each of the gyms have specific colors. Everything that's up right now is what exists. There's no mint at Silver Street. Mint's exclusive to Memorial."
- What the app does today: when a gym is moved to VEKT, its colour list is built from the hold colours of that gym's own live climbs, so Silver Street never gets a colour only Memorial has. Checked against the snapshots in `data/snapshots/`:
  - Silver Street (2026-11-22): 8 colours: blue `#376bfb`, yellow `#fffd38`, purple `#7f0f7e`, black `#000000`, green `#389867`, pink `#fc28fc`, orange `#fd9827`, red `#fc0d1b`.
  - Memorial (2026-11-27): 10 colours, all different values from Silver Street's: `#35b0df`, `#ffe674`, `#42df35`, `#ff3ae8`, `#aaf0d1` (the mint), `#b020f4`, `#e60000`, `#9e9e9e`, `#262626`, `#e6e6e6`. No orange in that snapshot.
- **Gap found:** the names table in `apps/worker/src/setter/adopt.ts` only knows Silver Street's exact values. Memorial's ten would all come in as "Colour 1" to "Colour 10" and be treated as neutral, so none of the warm/cool or red/green checks would fire there until a head setter renamed them and set each family by hand. Katy hasn't been checked (no snapshot in the repo).
- Wanted: each gym's colours named and given a family correctly when the gym is moved over (mint is cool), from that gym's real values, with the head setter able to correct any of them.

## 7. The plan is pairs, and a duplicate depends on distance

- Asked whether the whiteboard is colour-and-grade pairs or two separate tallies: "I think pairs is better."
- "Generally speaking, we try to avoid same grade, same color in the same zone. If it's far enough apart, it's okay. Like if it's maybe 15 boulders apart or something like that or more, it's probably fine. But ultimately, we should try to avoid same grade, same color. Like if I have an orange V5 and someone else has an orange V5, that's something we should think about."
- Today the app flags the same colour and grade anywhere on one structure, however far apart. Wanted: a duplicate is flagged when the two are close (fewer than about 15 boulders apart), and is fine beyond that.
- With pairs as the plan, swapping grades between two of your own colours (orange V5 and purple V2 becoming orange V2 and purple V5) changes two pairs. It stays free: the plan follows the swap and the checks run again on the new pairs.

## 8. Look: colour icons like Plastic's, and what this whole thing is

- "We just have little icons displaying the color of the boulders, just like how plastic has it."
- "We're ultimately trying to rebuild plastic and then fix all of the faults that it has and cater it specifically to our setting workflow."
- On Memorial's colours coming in unnamed: "we can fix what's broken."

## 9. Statuses: three steps, not seven

- "Most of the statuses nobody even uses... the statuses don't make sense. It's really not set, complete, like finish the set, and then publishing to Kaya. And when you hit checked off, that's when you publish to Kaya."
- "There's a series of checks, as in you have to make sure that the grade is selected, it's put on the map, that type of thing. So a setter can't just push something that's ungraded or that doesn't have a tag or anything on it."
- "It should say not set, complete, and then a button to publish. Checked off, cut short, those aren't really things that we do."
- "We're not going through updating every single thing. Users will go through and pick boulders, pick colors, set their climbs, and someone usually goes through and corrects to see if anything changed, or try to iron everything out by lunch."
- Wanted: Not set → Complete → Publish, where Publish runs the checks and says what is missing. A view for the person doing the pass before lunch that shows only what still needs fixing.

## 10. Swaps between setters

- "Sometimes my V5 is too hard for V5, and it swaps with someone's 6 that's easy. So my V5 becomes 6, their V6 becomes V5."
- "Right now in Plastic, you have to manually change both of the grades, or change the color, change the person who set it. So it's kind of tedious. It should just be a swap button or something."
- Wanted: pick two climbs, swap their grades (or their colours, or who set them) in one action, for climbs held by different setters as well as your own.

## 11. Each setter publishes their own climbs

- "Each setter presses publish, then there's usually a couple hours before they go live on Kaya. Doesn't let you publish without being on the wall, having a grade selected or a color."
- So in Plastic: publishing is per setter, for their own climbs. The checks are three: the climb is placed on the wall, it has a grade, it has a colour. A style is not required.
- Today in VEKT: Publish is one button for a whole wall's set, pressed by anyone, and the climbs are on the climber map at once.
- Wanted: each setter publishes their own finished climbs; the same three checks, with placing done by the app.

## 12. One "publish assignment" button for the day

- "At the end of the day... usually the senior setter or someone will go through and check, make sure everything's graded, everything's complete, and pushed to Kaya."
- "It shouldn't set an individual timer on each boulder. Once all of the boulders that have been worked on are all set, you could just hit publish set... instead of manually going into each boulder and hitting complete set, or manually selecting all of the boulders and hit complete set. There's just a publish assignment button."
- This replaces the reading in 11: setters mark their climbs Complete; they don't each publish. One person publishes the whole day's assignment (every wall set that day) in one action, after the check. Climbers see it all at once.
- Today in VEKT: Publish is per wall, from the wall screen. There is no publish for the whole day.

## Open questions put to the owner

- ~~Pairs or two tallies?~~ Pairs (see 7).
- ~~Are the 4-boulder areas fixed places on each wall, or divided fresh each reset?~~ "Divided fresh each reset" (owner, 2026-12-07). The app divides each wall evenly from the plan and places dots evenly inside each area.
- ~~Front and back of one structure?~~ "Yes, front and back is still a problem, just less of a priority." So two levels: the same colour and grade close together (fewer than about 15 boulders apart) is the main warning; the same pair elsewhere on one structure, front and back included, is a quieter note.
- ~~Which statuses does the crew use?~~ Not set, Complete, then publish (see 9).
- ~~Who presses Publish?~~ Each setter, for their own climbs; checks are placed, grade, colour (see 11).
- ~~When do climbers see new climbs?~~ All at once, when someone publishes the day's assignment (see 12).
- ~~When the senior setter goes to publish and a climb or two isn't finished?~~ "Generally speaking, there shouldn't ever be a climb or two that isn't finished. We don't leave climbs that are unfinished. Everything gets pushed. If something accidentally gets forgotten, we should get like a notification saying, hey, this climb isn't published. Then you're able to actually react to that notification." So: one press publishes everything; a forgotten climb raises a notice that leads to it.

## 13. Plastic's colour icons, read from Plastic (2026-12-07)

Owner: "We can open in Chrome... anytime we have questions that we don't know, you should be going into Plastic, opening in Chrome, playing with the software, finding out how it works." Looked at Momentum Katy, Zone 1 (read only; pictures in `docs/screenshots/setter-r4/reference/`):

- On the wall map each climb is a filled circle in the hold colour with the grade inside ("v5"), white text, dark on yellow.
- In the climb list each card has a thick colour bar down its left edge, the grade as the title, the set date above it, the setter's picture, and small tag, photo and map-pin marks.
- Each card shows its status ("Checked Off") and under it "Published to KAYA". The list has "Filter not set", a sort, and "Hide Completed".
