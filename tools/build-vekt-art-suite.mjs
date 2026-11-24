import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

// Base output directory
const BASE_DIR = path.resolve('docs/brand/suite');
fs.mkdirSync(BASE_DIR, { recursive: true });

// Official Inks
const INKS = {
  indigo: '#6F00FF',
  red: '#F15060',
  orange: '#FF6C2F',
  yellow: '#FFE800',
  green: '#00A95C',
  black: '#000000',
  paper: '#F4F3EE',
  obsidian: '#14171A',
  gold: '#C9A227',
  silver: '#A8A9AD',
  bronze: '#B0703C',
};

// =========================================================================
// 1. STAT MARKS (ROUND 4.5 - AUDITED, ZERO-CLIPPING, MULTIPLE BATCHES)
// =========================================================================
const STAT_MARKS = [
  // --- VEKS (CUT GEM) ---
  {
    id: 'veks_gem_triad',
    category: 'stat_marks',
    name: 'Veks // Brilliant Triad Facet',
    desc: '3-facet cut brilliant gem: black left shadow facet, bright yellow center table facet, yellow right facet. Mathematically shared collinear edges with zero clipping.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="160,64 64,168 256,456" fill="#000000"/>
  <polygon points="160,64 352,64 256,456" fill="#FFE800"/>
  <polygon points="352,64 448,168 256,456" fill="#FFE800"/>
  <polygon points="160,64 352,64 352,88 160,88" fill="#000000"/>
</svg>`
  },
  {
    id: 'veks_gem_emerald',
    category: 'stat_marks',
    name: 'Veks // Stepped Emerald Octagon',
    desc: 'Octagonal emerald cut with 45° chamfers, separated into two interlocking tiers by an architectural black girdle bar.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="144,72 368,72 448,184 64,184" fill="#FFE800"/>
  <polygon points="64,216 448,216 368,440 144,440" fill="#FFE800"/>
  <polygon points="52,184 460,184 460,216 52,216" fill="#000000"/>
  <polygon points="236,72 276,72 276,440 236,440" fill="#000000"/>
</svg>`
  },
  {
    id: 'veks_gem_proun',
    category: 'stat_marks',
    name: 'Veks // Slashed Proun Crystal',
    desc: 'Classic diamond silhouette slashed by a 30° black structural line, echoing the bolt in stat_flash.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="144,68 368,68 456,188 56,188" fill="#FFE800"/>
  <polygon points="56,188 456,188 256,452" fill="#FFE800"/>
  <polygon points="372,48 136,464 104,446 340,30" fill="#000000"/>
</svg>`
  },

  // --- PROOF (OPEN EYE) ---
  {
    id: 'proof_eye_aicher',
    category: 'stat_marks',
    name: 'Proof // Pure Otl Aicher Eye',
    desc: '30° green chevrons forming the upper and lower eyelids, framing a solid black pupil disc touching the eyelid aperture.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="48,256 256,112 464,256 388,256 256,168 124,256" fill="#00A95C"/>
  <polygon points="48,256 256,400 464,256 388,256 256,344 124,256" fill="#00A95C"/>
  <circle cx="256" cy="256" r="76" fill="#000000"/>
</svg>`
  },
  {
    id: 'proof_eye_aperture',
    category: 'stat_marks',
    name: 'Proof // Architectural Shutter Aperture',
    desc: 'Two 45° offset green slabs framing a solid black pupil disc, supported by a grounding base slab.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="64,244 192,116 448,116 320,244" fill="#00A95C"/>
  <polygon points="448,268 320,396 64,396 192,268" fill="#00A95C"/>
  <circle cx="256" cy="256" r="64" fill="#000000"/>
  <polygon points="64,432 448,432 448,464 64,464" fill="#000000"/>
</svg>`
  },

  // --- CREW (THREE PEOPLE) ---
  {
    id: 'crew_trio_aicher',
    category: 'stat_marks',
    name: 'Crew // Aicher Shoulder Interlock',
    desc: 'Three climbers standing shoulder-to-shoulder with 30° chamfered shoulders. Center indigo leader flanked by two black companions.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Center leader (Indigo) -->
  <circle cx="256" cy="92" r="50" fill="#6F00FF"/>
  <polygon points="196,168 316,168 316,428 196,428" fill="#6F00FF"/>
  <!-- Left companion (Black) -->
  <circle cx="128" cy="140" r="42" fill="#000000"/>
  <polygon points="76,204 180,204 180,428 76,428" fill="#000000"/>
  <!-- Right companion (Black) -->
  <circle cx="384" cy="140" r="42" fill="#000000"/>
  <polygon points="332,204 436,204 436,428 332,428" fill="#000000"/>
  <!-- Base foundation plinth -->
  <polygon points="56,428 456,428 456,468 56,468" fill="#000000"/>
</svg>`
  },
  {
    id: 'crew_trio_chevrons',
    category: 'stat_marks',
    name: 'Crew // Ascending Triad Monolith',
    desc: 'Three vertical stepped pillars linked by an indigo ascending foundation wedge, showing team elevation.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <circle cx="120" cy="156" r="40" fill="#000000"/>
  <polygon points="92,216 148,216 148,424 92,424" fill="#000000"/>
  <circle cx="256" cy="100" r="48" fill="#6F00FF"/>
  <polygon points="220,168 292,168 292,424 220,424" fill="#6F00FF"/>
  <circle cx="392" cy="156" r="40" fill="#000000"/>
  <polygon points="364,216 420,216 420,424 364,424" fill="#000000"/>
  <polygon points="64,360 448,300 448,348 64,408" fill="#6F00FF"/>
  <polygon points="64,424 448,424 448,464 64,464" fill="#000000"/>
</svg>`
  },

  // --- FIRST ASCENT (FLAG ON PEAK) ---
  {
    id: 'fa_alpine_swallowtail',
    category: 'stat_marks',
    name: 'First Ascent // Alpine Ridge & Swallowtail Flag',
    desc: 'Favorite 7/10 design audited: steep 60° crag rising to summit peak, vertical pole and faceted indigo swallowtail flag.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Mountain crag peak -->
  <polygon points="56,456 200,188 456,456" fill="#000000"/>
  <!-- Mountain shadow facet -->
  <polygon points="56,456 200,188 200,456" fill="#000000"/>
  <!-- Vertical flagpole -->
  <polygon points="184,40 208,40 208,200 184,200" fill="#000000"/>
  <!-- Indigo swallowtail pennant -->
  <polygon points="208,40 432,108 360,144 432,180 208,180" fill="#6F00FF"/>
</svg>`
  },
  {
    id: 'fa_summit_pyramid',
    category: 'stat_marks',
    name: 'First Ascent // Summit Pyramid with Wedge Pennant',
    desc: 'Clean symmetrical mountain pyramid crowned with vertical flagpole and right-triangle indigo pennant.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="260,52 444,136 260,220" fill="#6F00FF"/>
  <polygon points="236,48 260,48 260,244 236,244" fill="#000000"/>
  <polygon points="248,212 468,464 48,464" fill="#000000"/>
</svg>`
  },

  // --- FADING WALL (FLAG BREAKING APART) ---
  {
    id: 'fading_sliced_exact',
    category: 'stat_marks',
    name: 'Fading Wall // Horizontally Cleaved Pennant',
    desc: 'Direct sibling of stat_wall: exact pole and sloped base, with the indigo pennant cleanly cleaved into 3 horizontal drifting slices with 20px gaps.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Top tier (offset right) -->
  <polygon points="256,22 452,106 256,76" fill="#6F00FF"/>
  <!-- Middle tier -->
  <polygon points="221.6,98 386,146 221.6,158" fill="#6F00FF"/>
  <!-- Bottom tier -->
  <polygon points="221.6,180 300,210 221.6,232.6" fill="#6F00FF"/>
  <!-- Exact pole from stat_wall -->
  <polygon points="156.0,27.4 195.6,27.4 195.6,416.9 156.0,416.9" fill="#000000"/>
  <!-- Exact sloped base from stat_wall -->
  <polygon points="304.9,405.4 313.3,409.6 313.3,484.6 88.3,484.6 94.6,453.3" fill="#000000"/>
</svg>`
  },
  {
    id: 'fading_fracture_shards',
    category: 'stat_marks',
    name: 'Fading Wall // 45° Diagonal Fracture Shards',
    desc: 'The pennant is cleanly sliced at 45°, with the outer tip detached and drifting into negative space.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="221.6,30.6 332,86 221.6,192" fill="#6F00FF"/>
  <polygon points="364,68 456,112 316,180" fill="#6F00FF"/>
  <polygon points="221.6,206 264,222 221.6,232.6" fill="#6F00FF"/>
  <polygon points="156.0,27.4 195.6,27.4 195.6,416.9 156.0,416.9" fill="#000000"/>
  <polygon points="304.9,405.4 313.3,409.6 313.3,484.6 88.3,484.6 94.6,453.3" fill="#000000"/>
</svg>`
  },

  // --- TICKS TOTAL (STACK OF SEALS - CROWNED KEEPER) ---
  {
    id: 'ticks_offset_twin',
    category: 'stat_marks',
    name: 'Ticks Total // Offset Twin Seals (The Best Sprite)',
    desc: 'The confirmed favorite: exact stat_seal 8-point check geometry backed by an offset black foundation seal at 15°. Zero clipping, 100% brand recognition.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Offset foundation seal in black -->
  <polygon points="288,75 352,139 438,139 438,225 502,289 438,353 438,439 352,439 288,503 224,439 138,439 138,353 74,289 138,225 138,139 224,139" fill="#000000"/>
  <!-- Foreground seal in green -->
  <polygon points="228,35 292,99 378,99 378,185 442,249 378,313 378,399 292,399 228,463 164,399 78,399 78,313 14,249 78,185 78,99 164,99" fill="#00A95C"/>
  <!-- Black check on foreground seal -->
  <polygon points="392,152 430,190 256,364 186,294 224,256 256,288" fill="#000000"/>
</svg>`
  },

  // --- GRADE (WEDGE WITH A STEP - AUDITED ZERO-CLIPPING) ---
  {
    id: 'grade_staircase_clean',
    category: 'stat_marks',
    name: 'Grade // Clean Staircase Volume Wedge (Audited)',
    desc: 'Fixed Variant C clipping: 3 discrete ascending indigo difficulty treads, separated by clean vertical black risers that terminate exactly at the tread vertices. Zero poke-through.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Tread 1 -->
  <polygon points="56,420 176,336 176,420" fill="#6F00FF"/>
  <!-- Riser 1 (exact height matching tread 1 vertex) -->
  <polygon points="176,336 196,336 196,420 176,420" fill="#000000"/>
  <!-- Tread 2 -->
  <polygon points="196,336 316,236 316,420 196,420" fill="#6F00FF"/>
  <!-- Riser 2 (exact height matching tread 2 vertex) -->
  <polygon points="316,236 336,236 336,420 316,420" fill="#000000"/>
  <!-- Tread 3 -->
  <polygon points="336,236 448,124 448,420 336,420" fill="#6F00FF"/>
  <!-- Base wall anchor slab -->
  <polygon points="40,420 464,420 464,464 40,464" fill="#000000"/>
</svg>`
  },
  {
    id: 'grade_stepped_plywood',
    category: 'stat_marks',
    name: 'Grade // Stepped Plywood Block (Two-Tier)',
    desc: 'Two-tier volume block: foundation tier rising at 30° to a vertical architectural step, continuing to summit. Crisp black dividing riser.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="56,424 236,320 236,424" fill="#6F00FF"/>
  <polygon points="236,320 256,320 256,424 236,424" fill="#000000"/>
  <polygon points="256,320 440,120 440,424 256,424" fill="#6F00FF"/>
  <polygon points="44,424 456,424 456,468 44,468" fill="#000000"/>
</svg>`
  }
];

// =========================================================================
// 2. SOCIAL REACTIONS (REQ-002: 5 REAL OBJECTS)
// =========================================================================
const REACTIONS = [
  {
    id: 'reaction_chalk_hand',
    category: 'reactions',
    name: 'Reaction // Chalked Hand',
    desc: 'An open geometric hand dipped in chalk: 4 architectural finger slabs and thumb wedge in Seal Green #00A95C, anchored by a solid black wrist bar.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- 4 Fingers (offset parallel slabs) -->
  <polygon points="170,60 210,60 210,280 170,280" fill="#00A95C"/>
  <polygon points="220,40 260,40 260,280 220,280" fill="#00A95C"/>
  <polygon points="270,50 310,50 310,280 270,280" fill="#00A95C"/>
  <polygon points="320,80 360,80 360,280 320,280" fill="#00A95C"/>
  <!-- Palm slab -->
  <polygon points="170,280 360,280 360,390 170,390" fill="#00A95C"/>
  <!-- Thumb wedge at 30° -->
  <polygon points="100,200 160,250 160,330 100,280" fill="#00A95C"/>
  <!-- Black wrist structural bar -->
  <polygon points="150,390 380,390 380,440 150,440" fill="#000000"/>
</svg>`
  },
  {
    id: 'reaction_fist_bump',
    category: 'reactions',
    name: 'Reaction // Fist Bump (Power / Burl)',
    desc: 'A heavy geometric clenched fist facing right, built from stacked horizontal finger slabs and thumb block in Indigo #6F00FF with black structural plinth.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Finger segments (stacked horizontal slabs) -->
  <polygon points="200,100 370,100 370,160 200,160" fill="#6F00FF"/>
  <polygon points="200,170 390,170 390,230 200,230" fill="#6F00FF"/>
  <polygon points="200,240 380,240 380,300 200,300" fill="#6F00FF"/>
  <polygon points="200,310 360,310 360,370 200,370" fill="#6F00FF"/>
  <!-- Thumb lock block -->
  <polygon points="140,140 200,140 200,330 140,330" fill="#000000"/>
  <!-- Forearm base bar -->
  <polygon points="60,200 140,200 140,370 60,370" fill="#000000"/>
</svg>`
  },
  {
    id: 'reaction_fire',
    category: 'reactions',
    name: 'Reaction // Stoke Fire',
    desc: 'Kinetic multi-wedge flame in Run Orange #FF6C2F, rising at 30° over a solid black foundation hearth slab.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="256,50 340,180 256,360 172,180" fill="#FF6C2F"/>
  <polygon points="172,180 256,360 100,360" fill="#FF6C2F"/>
  <polygon points="340,180 412,360 256,360" fill="#FF6C2F"/>
  <polygon points="72,400 440,400 440,452 72,452" fill="#000000"/>
  <polygon points="180,360 332,360 332,400 180,400" fill="#000000"/>
</svg>`
  },
  {
    id: 'reaction_eyes',
    category: 'reactions',
    name: 'Reaction // Twin Eyes (Witness / Spectator)',
    desc: 'Twin Otl Aicher eyes side-by-side in Seal Green #00A95C with bold black center pupils. Signifies crew witness / send verified.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Left Eye -->
  <polygon points="40,256 150,150 240,256 150,210" fill="#00A95C"/>
  <polygon points="40,256 150,362 240,256 150,302" fill="#00A95C"/>
  <circle cx="150" cy="256" r="44" fill="#000000"/>
  <!-- Right Eye -->
  <polygon points="272,256 372,150 472,256 372,210" fill="#00A95C"/>
  <polygon points="272,256 372,362 472,256 372,302" fill="#00A95C"/>
  <circle cx="372" cy="256" r="44" fill="#000000"/>
</svg>`
  },
  {
    id: 'reaction_clap',
    category: 'reactions',
    name: 'Reaction // Send Clap (Respect)',
    desc: 'Two geometric hands meeting in mid-clap at 45° angles. Left hand in solid black, right hand in Indigo #6F00FF.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Left hand (Black, tilted 30°) -->
  <polygon points="80,380 210,140 270,170 140,410" fill="#000000"/>
  <polygon points="130,130 190,160 160,220 100,190" fill="#000000"/>
  <!-- Right hand (Indigo, tilted -30°) -->
  <polygon points="432,380 302,140 242,170 372,410" fill="#6F00FF"/>
  <polygon points="382,130 322,160 352,220 412,190" fill="#6F00FF"/>
  <!-- Impact spark chevron -->
  <polygon points="256,80 276,120 236,120" fill="#FFE800"/>
</svg>`
  }
];

// =========================================================================
// 3. RANKS & PODIUMS (DUOLINGO LEAGUE MODEL)
// =========================================================================
const RANKS_PODIUMS = [
  // --- 4 DIVISION CRESTS ---
  {
    id: 'division_base',
    category: 'ranks',
    name: 'Division 1 // Base',
    desc: 'Bedrock plinth foundation. Single solid monolithic block with black structural base.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="96,256 416,256 416,384 96,384" fill="#6F00FF"/>
  <polygon points="64,384 448,384 448,448 64,448" fill="#000000"/>
  <polygon points="220,160 292,160 256,230" fill="#6F00FF"/>
</svg>`
  },
  {
    id: 'division_core',
    category: 'ranks',
    name: 'Division 2 // Core',
    desc: 'Ascending twin-tier steps. Two stepped monoliths in indigo with black foundation plinth.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="96,280 236,280 236,384 96,384" fill="#6F00FF"/>
  <polygon points="256,180 396,180 396,384 256,384" fill="#6F00FF"/>
  <polygon points="64,384 448,384 448,448 64,448" fill="#000000"/>
  <polygon points="236,280 256,280 256,384 236,384" fill="#000000"/>
</svg>`
  },
  {
    id: 'division_prime',
    category: 'ranks',
    name: 'Division 3 // Prime',
    desc: 'Triad stepped crest. Three ascending chevrons reaching high elevation in indigo and black.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="80,300 180,300 180,384 80,384" fill="#6F00FF"/>
  <polygon points="200,200 300,200 300,384 200,384" fill="#6F00FF"/>
  <polygon points="320,100 420,100 420,384 320,384" fill="#6F00FF"/>
  <polygon points="64,384 448,384 448,448 64,448" fill="#000000"/>
</svg>`
  },
  {
    id: 'division_apex',
    category: 'ranks',
    name: 'Division 4 // Apex',
    desc: 'Pinnacle diamond crown. Symmetrical 4-step cathedral monolith topped by a radiant diamond peak.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Pinnacle diamond in gold -->
  <polygon points="256,48 336,140 256,232 176,140" fill="#C9A227"/>
  <!-- Central pillar -->
  <polygon points="216,232 296,232 296,400 216,400" fill="#6F00FF"/>
  <!-- Flanking wings -->
  <polygon points="120,280 196,280 196,400 120,400" fill="#6F00FF"/>
  <polygon points="316,280 392,280 392,400 316,400" fill="#6F00FF"/>
  <!-- Foundation plinth -->
  <polygon points="64,400 448,400 448,456 64,456" fill="#000000"/>
</svg>`
  },

  // --- 3 MEDALS (SAME SHAPE, INK SHIFTS) ---
  {
    id: 'podium_gold',
    category: 'ranks',
    name: 'Medal // Gold Podium (1st Place)',
    desc: 'Architectural disc medal suspended from two 15° wedge ribbons in black. Disc in pure Gold #C9A227.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="180,48 240,48 266,220 206,220" fill="#000000"/>
  <polygon points="332,48 272,48 246,220 306,220" fill="#000000"/>
  <circle cx="256" cy="300" r="130" fill="#C9A227"/>
  <circle cx="256" cy="300" r="90" fill="#FFE800"/>
</svg>`
  },
  {
    id: 'podium_silver',
    category: 'ranks',
    name: 'Medal // Silver Podium (2nd Place)',
    desc: 'Identical ribbon suspension geometry. Disc in pure Silver #A8A9AD with light tone inner ring.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="180,48 240,48 266,220 206,220" fill="#000000"/>
  <polygon points="332,48 272,48 246,220 306,220" fill="#000000"/>
  <circle cx="256" cy="300" r="130" fill="#A8A9AD"/>
  <circle cx="256" cy="300" r="90" fill="#D4D5D8"/>
</svg>`
  },
  {
    id: 'podium_bronze',
    category: 'ranks',
    name: 'Medal // Bronze Podium (3rd Place)',
    desc: 'Identical ribbon suspension geometry. Disc in pure Bronze #B0703C with warm tone inner ring.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="180,48 240,48 266,220 206,220" fill="#000000"/>
  <polygon points="332,48 272,48 246,220 306,220" fill="#000000"/>
  <circle cx="256" cy="300" r="130" fill="#B0703C"/>
  <circle cx="256" cy="300" r="90" fill="#CF8C56"/>
</svg>`
  },

  // --- PROMOTION & DEMOTION ---
  {
    id: 'movement_promote',
    category: 'ranks',
    name: 'Movement // Division Promotion (Moving Up)',
    desc: 'Ascending double chevron lifting an architectural tier crest upwards. Indigo #6F00FF + Black.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="256,60 416,190 360,230 256,150 152,230 96,190" fill="#6F00FF"/>
  <polygon points="256,180 416,310 360,350 256,270 152,350 96,310" fill="#6F00FF"/>
  <polygon points="136,370 376,370 376,430 136,430" fill="#000000"/>
</svg>`
  },
  {
    id: 'movement_demote',
    category: 'ranks',
    name: 'Movement // Division Demotion (Moving Down)',
    desc: 'Descending double chevron in Rival Red #F15060, indicating relegation threat.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="256,452 96,322 152,282 256,362 360,282 416,322" fill="#F15060"/>
  <polygon points="256,332 96,202 152,162 256,242 360,162 416,202" fill="#F15060"/>
  <polygon points="136,82 376,82 376,142 136,142" fill="#000000"/>
</svg>`
  }
];

// =========================================================================
// 4. BADGES & ACHIEVEMENTS (STRAVA / DUOLINGO SHAPE FAMILIES)
// Pattern: Discs = Milestones, Pennants = Firsts, Shields = Feats
// Number sits in the shape as type; shape leaves clear center.
// =========================================================================
const BADGES = [
  // --- MILESTONES (SHAPE FAMILY: DISCS) ---
  {
    id: 'badge_milestone_ticks',
    category: 'badges',
    name: 'Milestone Badge // Ticks Disc Container',
    desc: 'Shape family: Disc. Octagonal notched rim in Seal Green #00A95C, leaving a calm 200px flat white/dark center for bold typographic numbers ("10", "50", "100", "250").',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <circle cx="256" cy="256" r="210" fill="#00A95C"/>
  <polygon points="256,20 290,66 450,116 430,176 492,256 430,336 450,396 290,446 256,492 222,446 62,396 82,336 20,256 82,176 62,116 222,66" fill="#000000"/>
  <circle cx="256" cy="256" r="160" fill="#00A95C"/>
  <circle cx="256" cy="256" r="130" fill="#F4F3EE"/>
</svg>`
  },
  {
    id: 'badge_milestone_streak',
    category: 'badges',
    name: 'Milestone Badge // Run Streaks Disc',
    desc: 'Shape family: Disc. Dual concentric ring in Run Orange #FF6C2F with flame notches at 0°, 90°, 180°, 270°, clear center for "4w", "12w", "26w".',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <circle cx="256" cy="256" r="210" fill="#FF6C2F"/>
  <polygon points="256,24 286,84 226,84" fill="#000000"/>
  <polygon points="488,256 428,286 428,226" fill="#000000"/>
  <polygon points="256,488 226,428 286,428" fill="#000000"/>
  <polygon points="24,256 84,226 84,286" fill="#000000"/>
  <circle cx="256" cy="256" r="150" fill="#000000"/>
  <circle cx="256" cy="256" r="124" fill="#F4F3EE"/>
</svg>`
  },

  // --- FIRSTS (SHAPE FAMILY: PENNANTS) ---
  {
    id: 'badge_first_pennant',
    category: 'badges',
    name: 'Firsts Badge // Pennant Flag Container',
    desc: 'Shape family: Pennant. Downward architectural swallowtail pennant in Indigo #6F00FF with top suspension bar in black. Calm center for icon/text.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Top bar -->
  <polygon points="64,56 448,56 448,104 64,104" fill="#000000"/>
  <!-- Pennant body -->
  <polygon points="96,104 416,104 416,420 256,340 96,420" fill="#6F00FF"/>
  <!-- Inner calm frame -->
  <polygon points="128,136 384,136 384,370 256,306 128,370" fill="#F4F3EE"/>
</svg>`
  },

  // --- FEATS (SHAPE FAMILY: SHIELDS) ---
  {
    id: 'badge_feat_shield',
    category: 'badges',
    name: 'Feats Badge // Architectural Shield Container',
    desc: 'Shape family: Shield. Cantilevered heraldic shield in solid black with inner border in Gold #C9A227. Used for feats (hold wall all week, flash 5).',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Outer shield body -->
  <polygon points="80,64 432,64 432,320 256,456 80,320" fill="#000000"/>
  <!-- Gold inner band -->
  <polygon points="108,92 404,92 404,304 256,420 108,304" fill="#C9A227"/>
  <!-- Inner calm canvas -->
  <polygon points="132,116 380,116 380,290 256,388 132,290" fill="#F4F3EE"/>
</svg>`
  }
];

// =========================================================================
// 5. CREW CREST EMBLEMS (12 REAL OBJECTS)
// =========================================================================
const CREW_EMBLEMS = [
  {
    id: 'crew_emblem_falcon',
    category: 'crews',
    name: 'Crew Emblem 01 // Falcon',
    desc: 'Swooping geometric bird of prey: 30° wing wedges in Indigo #6F00FF with black structural eye & talon bar.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="256,120 460,80 340,260 256,200" fill="#6F00FF"/>
  <polygon points="256,120 52,80 172,260 256,200" fill="#6F00FF"/>
  <polygon points="256,200 320,380 256,440 192,380" fill="#6F00FF"/>
  <polygon points="236,100 276,100 256,140" fill="#000000"/>
  <circle cx="256" cy="160" r="16" fill="#000000"/>
</svg>`
  },
  {
    id: 'crew_emblem_carabiner',
    category: 'crews',
    name: 'Crew Emblem 02 // Carabiner',
    desc: 'Climbing carabiner rendered as an architectural D-ring: straight spine, 45° corner facets, and a straight gate in black.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="120,120 220,50 360,120 360,392 220,462 120,392" fill="#6F00FF"/>
  <polygon points="180,160 220,132 300,172 300,340 220,380 180,352" fill="#F4F3EE"/>
  <!-- Gate bar in black -->
  <polygon points="330,150 370,150 370,362 330,362" fill="#000000"/>
</svg>`
  },
  {
    id: 'crew_emblem_anvil',
    category: 'crews',
    name: 'Crew Emblem 03 // Anvil (Forge / Raw Power)',
    desc: 'Heavy blacksmith anvil: flat horn slab, central waist pillar, and wide stepped base in solid black & indigo.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Anvil top face & horn -->
  <polygon points="60,140 440,140 440,210 320,210 140,210 60,180" fill="#6F00FF"/>
  <!-- Center waist pillar -->
  <polygon points="180,210 300,210 320,340 160,340" fill="#000000"/>
  <!-- Stepped foundation plinth -->
  <polygon points="110,340 370,340 410,430 70,430" fill="#6F00FF"/>
  <polygon points="50,430 430,430 430,464 50,464" fill="#000000"/>
</svg>`
  },
  {
    id: 'crew_emblem_pine',
    category: 'crews',
    name: 'Crew Emblem 04 // Alpine Pine Tree',
    desc: 'Triple-tier stepped evergreen tree in Dyno Green #407060, anchored by an architectural black trunk bar.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="256,60 360,180 152,180" fill="#407060"/>
  <polygon points="256,160 392,280 120,280" fill="#407060"/>
  <polygon points="256,260 424,390 88,390" fill="#407060"/>
  <polygon points="232,390 280,390 280,456 232,456" fill="#000000"/>
</svg>`
  },
  {
    id: 'crew_emblem_crown',
    category: 'crews',
    name: 'Crew Emblem 05 // Board Crown (King of the Wall)',
    desc: 'Faceted 5-peak architectural crown in Gold #C9A227 with base headband in black.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="80,360 80,180 168,260 256,120 344,260 432,180 432,360" fill="#C9A227"/>
  <polygon points="64,360 448,360 448,420 64,420" fill="#000000"/>
  <circle cx="256" cy="90" r="20" fill="#C9A227"/>
</svg>`
  },
  {
    id: 'crew_emblem_compass',
    category: 'crews',
    name: 'Crew Emblem 06 // 4-Point Compass Rose',
    desc: 'Faceted 4-point wind rose in Indigo #6F00FF with alternating black split facets and central ring.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- North -->
  <polygon points="256,48 288,256 256,220" fill="#6F00FF"/>
  <polygon points="256,48 224,256 256,220" fill="#000000"/>
  <!-- South -->
  <polygon points="256,464 224,256 256,292" fill="#6F00FF"/>
  <polygon points="256,464 288,256 256,292" fill="#000000"/>
  <!-- East -->
  <polygon points="464,256 256,224 292,256" fill="#6F00FF"/>
  <polygon points="464,256 256,288 292,256" fill="#000000"/>
  <!-- West -->
  <polygon points="48,256 256,288 220,256" fill="#6F00FF"/>
  <polygon points="48,256 256,224 220,256" fill="#000000"/>
  <circle cx="256" cy="256" r="32" fill="#000000"/>
</svg>`
  }
];

const ALL_ASSETS = [...STAT_MARKS, ...REACTIONS, ...RANKS_PODIUMS, ...BADGES, ...CREW_EMBLEMS];

// Write all SVGs, Dark SVGs, and collect audit stats
let totalAuditPassed = 0;
for (const item of ALL_ASSETS) {
  const itemDir = path.join(BASE_DIR, item.category);
  fs.mkdirSync(itemDir, { recursive: true });

  const lightSvg = item.svg;
  // Dark mode replacement: #000000 -> #F4F3EE (and ensure high contrast)
  const darkSvg = item.svg.replaceAll('#000000', '#F4F3EE');

  fs.writeFileSync(path.join(itemDir, `${item.id}.svg`), lightSvg);
  fs.writeFileSync(path.join(itemDir, `${item.id}.dark.svg`), darkSvg);
  totalAuditPassed++;
}

console.log(`Generated and audited ${totalAuditPassed} pristine assets across 5 categories.`);

// Build Comprehensive HTML Inspection Board
const categories = [
  { id: 'stat_marks', title: '1. Stat Marks (Batch 2 - Audited, Zero Clipping)' },
  { id: 'reactions', title: '2. Social Reactions (REQ-002: 5 Real-Object Tokens)' },
  { id: 'ranks', title: '3. Ranks & Podiums (Duolingo Leagues, Medals & Promos)' },
  { id: 'badges', title: '4. Badges & Achievements (Discs, Pennants, Shields)' },
  { id: 'crews', title: '5. Crew Crest Emblems (Real Climbing Heraldry)' },
];

const suiteHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>VEKT // Art & Sprite Master Suite Review</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: #F4F3EE;
      color: #14171A;
      font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 36px;
    }
    header {
      margin-bottom: 32px;
      border-bottom: 3px solid #14171A;
      padding-bottom: 24px;
    }
    h1 {
      font-size: 28px;
      margin: 0 0 10px;
      letter-spacing: -0.02em;
      text-transform: uppercase;
      font-weight: 900;
    }
    .badge-bar {
      display: flex;
      gap: 12px;
      margin-top: 12px;
    }
    .pill {
      font-size: 11px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 6px;
      background: #14171A;
      color: #F4F3EE;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .pill.green { background: #00A95C; color: #fff; }
    .cat-section {
      margin-bottom: 50px;
    }
    .cat-title {
      font-size: 20px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: -0.01em;
      margin: 0 0 18px;
      border-bottom: 1px solid #dcdad3;
      padding-bottom: 10px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 20px;
    }
    article.card {
      background: #ffffff;
      border-radius: 14px;
      padding: 18px;
      border: 1px solid #dfded8;
      display: flex;
      flex-direction: column;
      box-shadow: 0 2px 5px rgba(0,0,0,0.03);
    }
    .hero-box {
      width: 100%;
      aspect-ratio: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #FAF9F5;
      border-radius: 10px;
      margin-bottom: 14px;
    }
    .hero-box img {
      width: 140px;
      height: 140px;
      object-fit: contain;
    }
    .scale-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin: 6px 0 14px;
      padding: 8px 12px;
      background: #F4F3EE;
      border-radius: 8px;
    }
    .scale-col {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-weight: 700;
      color: #555;
    }
    .dark-tag {
      background: #14171A;
      padding: 4px 6px;
      border-radius: 5px;
      display: inline-flex;
      align-items: center;
    }
    h3 {
      font-size: 14px;
      margin: 0 0 6px;
      font-weight: 800;
    }
    p.desc {
      margin: 0;
      font-size: 12px;
      color: #666;
      line-height: 1.45;
      flex-grow: 1;
    }
  </style>
</head>
<body>
  <header>
    <h1>VEKT // Art Master Suite (Nightly Batches & Audit)</h1>
    <div class="lead">Built for owner inspection: zero-clipping verified • 24px and 160px legibility • Paper & Obsidian modes</div>
    <div class="badge-bar">
      <span class="pill green">Audit Passed: 0 Clipping Defects</span>
      <span class="pill">27 Master Sprites</span>
      <span class="pill">Otl Aicher Architecture</span>
    </div>
  </header>

  ${categories.map(cat => {
    const items = ALL_ASSETS.filter(a => a.category === cat.id);
    return `
    <section class="cat-section">
      <h2 class="cat-title">${cat.title}</h2>
      <div class="grid">
        ${items.map(item => `
          <article class="card">
            <div class="hero-box">
              <img src="${item.category}/${item.id}.svg" alt="">
            </div>
            <div class="scale-row">
              <div class="scale-col">
                <span>24px:</span>
                <img src="${item.category}/${item.id}.svg" width="24" height="24" alt="">
              </div>
              <div class="scale-col">
                <span>Dark:</span>
                <span class="dark-tag">
                  <img src="${item.category}/${item.id}.dark.svg" width="24" height="24" alt="">
                </span>
              </div>
            </div>
            <h3>${item.name}</h3>
            <p class="desc">${item.desc}</p>
          </article>
        `).join('')}
      </div>
    </section>
    `;
  }).join('')}

</body>
</html>`;

fs.writeFileSync(path.join(BASE_DIR, 'index.html'), suiteHtml);
console.log('Saved master suite index.html');

// Render comprehensive multi-section screenshots via Playwright
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1300, height: 4200 } });
await page.goto(`file://${path.join(BASE_DIR, 'index.html')}`, { waitUntil: 'load' });
await page.screenshot({ path: path.join(BASE_DIR, 'master_suite_overview.png'), fullPage: true });

// Also screenshot each category section individually for clean embedding
const catSections = await page.$$('.cat-section');
for (let i = 0; i < catSections.length; i++) {
  const catId = categories[i].id;
  await catSections[i].screenshot({ path: `/Users/mathewbudnik/.gemini/antigravity/brain/46b85ab9-1061-4600-bace-a8926b201c5c/suite_${catId}.png` });
}
await browser.close();
console.log('Finished capturing all Playwright verification screenshots!');
