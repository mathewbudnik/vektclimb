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

## Open questions put to the owner

- Is the whiteboard a list of colour-and-grade pairs, or two separate tallies (so many of each grade, so many of each colour)? This decides whether swapping a grade between two of your own colours is free.
- Are the 4-boulder areas fixed places on each wall, or divided fresh each reset? (Working assumption until answered: the app divides each wall evenly from the plan, and places dots evenly inside each area.)
