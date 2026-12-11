# SST 3D sources

2026-12-09. Research only, no app code changed. Question: where did the 3D renderings of Momentum Silver Street (SST) in the Climbing Business Journal article come from, and what are the ways to get a real 3D model of the gym for VEKT's map?

## Short answer

- The two renderings in the CBJ article are **frames from Momentum's own 2016 fly-through video**, "Momentum Silver Street Walk Through" on Momentum's Vimeo account. It was uploaded Oct 13, 2016 and is tagged `Render` and `Brendan Nicholson`. Brendan Nicholson is Momentum's creative director, who also designs the gyms' walls. The 3D model behind the video belongs to Momentum and was most likely made in-house.
- **Walltopia** built SST's walls. Walltopia is also Momentum's main shareholder. Walltopia also made its own, later and more detailed render: the [Momentum Silver Street Walk-Through Video](https://www.youtube.com/watch?v=Ruw5_xEkoHA) on Walltopia's YouTube channel (posted 2017-05-15, 2:09, Walltopia and Momentum logos on screen, described as "the future Momentum Climbing facility"; the owner found it). That points to a Walltopia design model of the walls as planned shortly before the build, which is the best file to ask for.
- No public 3D model of SST turned up: nothing on Sketchfab, SketchUp 3D Warehouse or Matterport, and no downloadable files. Momentum's "virtual tour" is an ordinary filmed video.
- **Recommendation:** for the map now, add a height (and later a rough shape) to each Plastic wall outline; that builds straight on `@vekt/geometry`. At the same time, ask Brendan Nicholson what 3D files Momentum still has (draft below). A phone LiDAR scan of one wall is the test to run if the owner wants real wall shapes rather than extrusions.

## 1. The CBJ article

[Massive Bouldering Gym Slated for Houston](https://climbingbusinessjournal.com/massive-bouldering-gym-slated-for-houston/), Climbing Business Journal, published 2016-10-02 (`article:published_time` 2016-10-02T20:04:06Z). Owner: Climbing Business Journal.

| # | Caption on the page | Credit | Image (link only) | WordPress media id |
|---|---|---|---|---|
| 1 | "A rendering of the new Momentum bouldering gym in Houston." | "Photo: Momentum." | [momentum_silverstreet.jpg](https://climbingbusinessjournal.com/wp-content/uploads/momentum_silverstreet.jpg) (shown at 650×366, original 1280×720) | 8731, uploaded 2016-10-02 13:01 |
| 2 | "Momentum – Silver Street" | none | [SilverStreetWindowWall.jpg](https://climbingbusinessjournal.com/wp-content/uploads/SilverStreetWindowWall.jpg) (650×366 shown, original 1280×720) | 8733, uploaded 2016-10-02 13:03 |

What the files show:

- **No embedded metadata.** The WordPress media API (`/wp-json/wp/v2/media/8731` and `8733`) reports blank IPTC/EXIF: no credit, copyright, camera or creation time.
- **They are video frames, not stills.** Both are 1280×720 (720p) with black letterbox bars top and bottom, and a mouse cursor sits in the middle of each frame. Someone paused a video player and took a screen capture.
- **What they show:** a concept render. Faceted grey and teal boulders on raised mat islands, a mezzanine lounge with stairs, a sawtooth roof with skylights, and generic people figures. Image 2's file name, "WindowWall", is probably the render's name for a wall.

## 2. Where they came from

### Momentum's 2016 fly-through (the source)

- **[Momentum Silver Street Walk Through](https://vimeo.com/187262437)** on Vimeo. Owner: Momentum Indoor Climbing ([vimeo.com/user17568891](https://vimeo.com/user17568891)). Uploaded Oct 13, 2016; about 1 minute long; about 5,100 views. Tags: Brendan Nicholson, Texas, Render, Silver Street, bouldering, climbing, tour, Walk Through, Virtual.
- I scrubbed to about 40% of the video. The frame there has the same teal and grey faceted walls, roof trusses and skylight strips as the CBJ images. The CBJ article went up 11 days before this upload, so Momentum most likely sent CBJ frames from the same render before posting the video.
- **Brendan Nicholson** is Momentum's creative director. A [Small Lake City podcast episode (2026-03-02)](https://smalllakecity.buzzsprout.com/2253231/episodes/18772480-s2-e7-brendan-nicholson-momentum-climbing-gyms) describes his path from medical illustration to route setting and "full-scale wall architecture". He is the person most likely to have the render's source scene.
- **Limits:** this is a 2016 concept. The walls that were built in 2017 probably differ, and I have not checked it wall by wall against today's gym; the owner can tell at a glance. Even if the scene file still exists, it is presentation geometry: good for looks, but not surveyed.
- **Use for VEKT:** as a style reference for how Momentum pictured the space, linked only. The copyright is Momentum's, so the frames don't go in the repo or the app without permission.

### Other Momentum videos of SST (same Vimeo account)

All owned by Momentum, all filmed in the real gym. Useful as visual reference for the real layout, not as 3D data:

- [Momentum Silver Street Tour](https://vimeo.com/251369454): uploaded 2018-01-16, embedded on [momentumclimbing.com/silver-street/tour](https://momentumclimbing.com/silver-street/tour/) as the "virtual tour". It is a filmed tour, not a 3D or 360° tour.
- [Momentum Silver Street Opening Set](https://vimeo.com/247008013)
- [Momentum Silver Street – Bouldering Orientation](https://vimeo.com/310158551)

### Walltopia (wall builder, and Momentum's main shareholder)

- [Walltopia project page: Momentum Silver Street](https://walltopia.com/projects/momentum-silver-street/). Year 2018, 1,703 m² (18,340 ft²) of climbing surface, boulder walls and Climbmat safety mats. The page has a photo gallery of the built gym and no renders, models or videos.
- [CBJ, Largest Bouldering Gyms in America](https://climbingbusinessjournal.com/largest-bouldering-gyms-in-america/) (updated 2026-02-27) lists SST at #4: 18,340 ft² of wall surface in a 43,000 ft² building, walls by Walltopia "reaching 15 feet", flooring by Climbmat and Strati.
- CBJ and Walltopia's own news both describe Walltopia as Momentum's primary shareholder ([Walltopia investment post](https://walltopia.com/?p=14015), [CBJ](https://climbingbusinessjournal.com/houston-and-san-antonio-to-gain-new-climbing-gyms-this-winter/)). So asking Walltopia for files is an internal Momentum matter, not a cold request to an outside company.
- Walltopia fabricates panels from a design, so it should hold the as-built wall geometry (and possibly any later rebuilds). I have not seen those files and don't know what format they are in.
- **[Momentum Silver Street Walk-Through Video](https://www.youtube.com/watch?v=Ruw5_xEkoHA)**, Walltopia YouTube channel, posted 2017-05-15, 129 s, about 2,250 views. Description: "Take a virtual walk in the future Momentum Climbing facility in Houston, Texas!" Owner: Walltopia. The frame at about 1:00 shows the walls with holds, volumes and panel facets in a teal and grey scheme, with Walltopia and Momentum logos in the corners. This is a different, later render than Momentum's 2016 one. Being Walltopia's, made about six months before opening, it is likely close to the design that was built, but I have not checked it wall by wall.

### Searched for, not found

- Sketchfab, SketchUp 3D Warehouse, CGTrader: only generic climbing-wall models, nothing of SST.
- Matterport or another 360° tour of SST: none linked from Momentum's site; none found.
- Texas TDLR (TABS) building filings: nothing for 1401 Silver St. The Silver Street filing that does exist is for "Pickle and Padel HTX" at 1501 A Silver St, a different tenant. TABS filings name the architect but don't include drawings anyway.
- No architect is named in any 2016–17 coverage. The renovation designer of the warehouse remains unknown, and so do any building drawings.

## 3. Ways to get a 3D map, rated for VEKT

Today the map (`@vekt/geometry`: `iso.ts`, `view.ts`; drawn by `GymFloorMap`) takes Plastic's 2D wall outlines and raises every wall to **one shared `height`**, with a rib shape for some walls. So any source is only as useful as how easily it turns into "outline plus height (plus shape) per wall".

| Route | Who owns it | Accuracy | Effort | Fits the current map? | Notes |
|---|---|---|---|---|---|
| **A. Plastic outlines + per-wall height** | VEKT (outlines are read from Plastic, read-only) | Plan-accurate; heights as good as the measurement | Low: a field per wall, the owner fills it in from the floor | Yes: replace the one `height` with a per-wall value | Can grow into a per-wall profile (slab / vertical / overhang angle, roof lip) without new tools. Doesn't capture faceted shapes. |
| **B. Ask Momentum (Brendan Nicholson) for the 2016 render scene or newer wall design files** | Momentum | Concept, not as-built (2016) | One message, and maybe some conversion | Partly: take outlines and heights per wall from it, or show it as a separate 3D view | Free if they say yes. The format is unknown (SketchUp, Rhino, 3ds Max, Blender?). The owner works at Momentum, which helps, and it ties in with the setter-tool pitch. |
| **C. Ask Walltopia (through Momentum) for as-built wall models** | Walltopia / Momentum | Best: the geometry the panels were built from | Slower, needs Momentum to ask | Partly: as B | Most likely in heavy CAD; would need simplifying to wall outlines and heights before the map could use it. |
| **D. Phone LiDAR scan** (iPhone Pro with Scaniverse, Polycam, 3d Scanner App, or Apple's RoomPlan) | Whoever scans (the owner) | Roughly centimetre-level close up, worse at the 15 ft wall tops. Overhang undersides are easy to miss | Medium: several hours after closing for 18,000 ft² of wall, done in sections | Only after processing: the mesh has to be cut down to outlines, heights and profiles | Captures the real faceted shapes. Needs Momentum's OK to scan. Some apps cap exports on free tiers: check before relying on one (no paid services yet). |
| **D2. 3D reconstruction from a walk-through video** (Gaussian splatting or photogrammetry; e.g. Scaniverse, Polycam, Luma, Postshot, or open source COLMAP + nerfstudio) | Footage: whoever filmed or rendered it (the 2016/2017 renders belong to Momentum/Walltopia) | Looks real but has no true scale; plain panels and motion blur leave holes | Medium: one video per gym, then hours of processing | A viewer, not map data: wall outlines and heights would still be taken off it by hand | Works best on fresh footage the owner films slowly at each gym. Running it on the YouTube render would mean downloading Walltopia's video (ask first) and would give a 2017 concept, not today's walls. There is no Claude skill that does this; it needs one of these tools plus a GPU or a cloud service. |
| **E. Photogrammetry** from photos or video (including Momentum's tour videos) | Photos: whoever takes them; videos: Momentum | Poor on large plain white or grey wall panels (too little texture); holds confuse it | Medium to high | As D, but worse | Not worth it here while LiDAR is an option. |
| **F. Building drawings** (architect or city permit set) | Building owner / architect | Good for the building shell, not for climbing walls | Unknown, needs a records request | Shell only | Architect unknown. Low value: the map is about the walls. |

## 4. Recommendation

1. **Now: route A.** Give each wall its own height, then an optional rough profile (vertical / slab / overhang angle). The owner sets for Momentum and can fill this in on the floor at SST in one visit. It is a small change to `@vekt/geometry`, keeps Plastic as the outline source, and gets most of the "real 3D" look. (That's app work for its own session, not this one.)
2. **In parallel: route B.** Ask Brendan Nicholson what exists: the 2016 render scene, and any newer SST wall design files or Walltopia drawings (route C through him). The draft is below. If files arrive, use them to check or fill in the heights and profiles from step 1, not as a new map source.
3. **If the owner wants true wall shapes later: route D**, starting with a test scan of one wall to see the accuracy and the processing work before committing to the whole gym.
4. Don't build anything on the 2016 render frames themselves: they show a concept, and they are Momentum's copyright.

## 5. Draft message for the owner to send

To Brendan Nicholson (Momentum creative director), from the owner. Not sent; edit as you like.

> Hi Brendan, I set for Momentum in Houston. I'm building a map of SST that shows the walls in 3D, and I found the 2016 Silver Street walk-through render on Momentum's Vimeo. Do you still have the 3D files behind it, or the Walltopia model used for their 2017 SST walk-through video, or any newer model or drawings of the SST walls? Even rough wall outlines and heights would help. It would stay internal unless you say otherwise. Happy to show you what I have so far.

## Sources

- Climbing Business Journal: [Massive Bouldering Gym Slated for Houston](https://climbingbusinessjournal.com/massive-bouldering-gym-slated-for-houston/) (2016-10-02); [Largest Bouldering Gyms in America](https://climbingbusinessjournal.com/largest-bouldering-gyms-in-america/); [Houston and San Antonio to gain new climbing gyms](https://climbingbusinessjournal.com/houston-and-san-antonio-to-gain-new-climbing-gyms-this-winter/)
- Momentum on Vimeo: [Walk Through (2016 render)](https://vimeo.com/187262437), [Tour](https://vimeo.com/251369454), [Opening Set](https://vimeo.com/247008013), [Bouldering Orientation](https://vimeo.com/310158551)
- Momentum: [Silver Street](https://momentumclimbing.com/silver-street/), [Silver Street tour page](https://momentumclimbing.com/silver-street/tour/)
- Walltopia on YouTube: [Momentum Silver Street Walk-Through Video (2017 render)](https://www.youtube.com/watch?v=Ruw5_xEkoHA)
- Walltopia: [Momentum Silver Street project](https://walltopia.com/projects/momentum-silver-street/), [investment in Momentum](https://walltopia.com/?p=14015)
- Small Lake City podcast: [S2 E7, Brendan Nicholson](https://smalllakecity.buzzsprout.com/2253231/episodes/18772480-s2-e7-brendan-nicholson-momentum-climbing-gyms)
- Texas TDLR TABS: [TABS2025025807 (1501 A Silver St, not Momentum)](https://www.tdlr.texas.gov/TABS/Projects/TABS2025025807)
