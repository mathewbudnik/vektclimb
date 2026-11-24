import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const OUT_DIR = path.resolve('docs/brand/marks/candidates');
fs.mkdirSync(OUT_DIR, { recursive: true });

// 7 Still-Needed Marks, 3 Refined Variants Each (Exact Swiss/Otl Aicher geometry, 80% canvas fill)
const MARKS = [
  // ==========================================
  // 1. VEKS: A Cut Gem / Crystal (Veks yellow #FFE800 + Black #000000)
  // ==========================================
  {
    id: 'veks_a',
    subject: 'Veks (points)',
    variant: 'Variant A: Bilateral Faceted Cut Gem',
    desc: 'Otl Aicher cut diamond silhouette: yellow crown, yellow right pavilion, and a solid black left pavilion facet giving architectural depth.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Top crown trapezoid -->
  <polygon points="140,68 372,68 464,196 48,196" fill="#FFE800"/>
  <!-- Right pavilion facet in yellow -->
  <polygon points="256,196 464,196 256,456" fill="#FFE800"/>
  <!-- Left pavilion facet in black (architectural shadow/anchor facet) -->
  <polygon points="48,196 256,196 256,456" fill="#000000"/>
  <!-- Girdle accent line -->
  <polygon points="120,188 392,188 392,204 120,204" fill="#000000"/>
</svg>`
  },
  {
    id: 'veks_b',
    subject: 'Veks (points)',
    variant: 'Variant B: Modernist Proun Diagonal Cut Crystal',
    desc: 'Interlocking 30° diamond facets slashed diagonally by a black structural beam, echoing stat_flash.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="140,68 372,68 460,188 48,188" fill="#FFE800"/>
  <polygon points="48,188 460,188 256,452" fill="#FFE800"/>
  <polygon points="380,48 132,464 96,444 344,28" fill="#000000"/>
</svg>`
  },
  {
    id: 'veks_c',
    subject: 'Veks (points)',
    variant: 'Variant C: Stepped Emerald Cut with Black Girdle',
    desc: 'Faceted emerald gem with wide horizontal black girdle bar and foundation pedestal.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="128,72 384,72 456,184 56,184" fill="#FFE800"/>
  <polygon points="56,220 456,220 376,432 136,432" fill="#FFE800"/>
  <polygon points="44,184 468,184 468,220 44,220" fill="#000000"/>
  <polygon points="112,432 400,432 400,468 112,468" fill="#000000"/>
</svg>`
  },

  // ==========================================
  // 2. PROOF: An Open Eye (Seal green #00A95C + Black #000000)
  // ==========================================
  {
    id: 'proof_a',
    subject: 'Proof (crew witness bonus)',
    variant: 'Variant A: Otl Aicher Almond Eye (Full Canvas)',
    desc: 'Pure geometric almond eye: 30° green chevrons framing a bold solid black pupil disc (r=80).',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Upper eyelid chevron -->
  <polygon points="44,256 256,104 468,256 396,256 256,156 116,256" fill="#00A95C"/>
  <!-- Lower eyelid chevron -->
  <polygon points="44,256 256,408 468,256 396,256 256,356 116,256" fill="#00A95C"/>
  <!-- Center pupil disc -->
  <circle cx="256" cy="256" r="80" fill="#000000"/>
</svg>`
  },
  {
    id: 'proof_b',
    subject: 'Proof (crew witness bonus)',
    variant: 'Variant B: Architectural Aperture with Base Plinth',
    desc: 'Heavy green upper lid wedge over a solid black pupil disc, grounded on a solid structural plinth.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="48,252 256,92 464,252 388,252 256,152 124,252" fill="#00A95C"/>
  <circle cx="256" cy="252" r="80" fill="#000000"/>
  <polygon points="124,252 388,252 256,352" fill="#00A95C"/>
  <polygon points="80,396 432,396 432,444 80,444" fill="#000000"/>
</svg>`
  },
  {
    id: 'proof_c',
    subject: 'Proof (crew witness bonus)',
    variant: 'Variant C: Cantilevered 45° Faceted Shutter Eye',
    desc: 'Two solid green horizontal slabs with 45° corner facets enclosing a prominent black pupil disc.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="52,236 172,116 460,116 340,236" fill="#00A95C"/>
  <polygon points="460,276 340,396 52,396 172,276" fill="#00A95C"/>
  <circle cx="256" cy="256" r="72" fill="#000000"/>
</svg>`
  },

  // ==========================================
  // 3. CREW: Three People Standing Together (Indigo #6F00FF + Black #000000)
  // ==========================================
  {
    id: 'crew_a',
    subject: 'Crew',
    variant: 'Variant A: United Monolith (Center Indigo Leader)',
    desc: 'Center indigo leader flanked by two black companions, disc heads and vertical bar bodies on a solid plinth.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Center figure (Indigo) -->
  <circle cx="256" cy="96" r="54" fill="#6F00FF"/>
  <polygon points="212,170 300,170 300,432 212,432" fill="#6F00FF"/>
  <!-- Left companion (Black) -->
  <circle cx="124" cy="144" r="44" fill="#000000"/>
  <polygon points="90,208 158,208 158,432 90,432" fill="#000000"/>
  <!-- Right companion (Black) -->
  <circle cx="388" cy="144" r="44" fill="#000000"/>
  <polygon points="354,208 422,208 422,432 354,432" fill="#000000"/>
  <!-- Base foundation plinth -->
  <polygon points="68,432 444,432 444,476 68,476" fill="#000000"/>
</svg>`
  },
  {
    id: 'crew_b',
    subject: 'Crew',
    variant: 'Variant B: Stepped Shoulder Trio (Flanking Indigo)',
    desc: 'Shoulder-to-shoulder climbing trio: flanking indigo pillars with center black anchor on an architectural base.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <circle cx="128" cy="132" r="46" fill="#6F00FF"/>
  <polygon points="88,198 168,198 168,430 88,430" fill="#6F00FF"/>
  <circle cx="256" cy="92" r="52" fill="#000000"/>
  <polygon points="210,164 302,164 302,430 210,430" fill="#000000"/>
  <circle cx="384" cy="132" r="46" fill="#6F00FF"/>
  <polygon points="344,198 424,198 424,430 344,430" fill="#6F00FF"/>
  <polygon points="64,430 448,430 448,474 64,474" fill="#000000"/>
</svg>`
  },
  {
    id: 'crew_c',
    subject: 'Crew',
    variant: 'Variant C: Connected Sash Monolith',
    desc: 'Three vertical figures linked by an indigo horizontal chest sash, signifying crew solidarity.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <circle cx="120" cy="136" r="42" fill="#000000"/>
  <polygon points="90,196 150,196 150,440 90,440" fill="#000000"/>
  <circle cx="256" cy="96" r="50" fill="#6F00FF"/>
  <polygon points="220,164 292,164 292,440 220,440" fill="#000000"/>
  <circle cx="392" cy="136" r="42" fill="#000000"/>
  <polygon points="362,196 422,196 422,440 362,440" fill="#000000"/>
  <polygon points="64,268 448,268 448,332 64,332" fill="#6F00FF"/>
  <polygon points="64,440 448,440 448,476 64,476" fill="#000000"/>
</svg>`
  },

  // ==========================================
  // 4. FIRST ASCENT: A Flag on a Peak (Indigo #6F00FF + Black #000000)
  // ==========================================
  {
    id: 'fa_a',
    subject: 'First Ascent',
    variant: 'Variant A: Summit Pennant on Mountain Pyramid',
    desc: 'Solid black mountain peak wedge crowned with vertical pole and indigo pennant wedge flying right.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Indigo pennant flag -->
  <polygon points="264,52 444,136 264,220" fill="#6F00FF"/>
  <!-- Vertical black flagpole -->
  <polygon points="236,48 264,48 264,244 236,244" fill="#000000"/>
  <!-- Black mountain pyramid peak -->
  <polygon points="250,210 468,464 44,464" fill="#000000"/>
</svg>`
  },
  {
    id: 'fa_b',
    subject: 'First Ascent',
    variant: 'Variant B: Asymmetric Ridge Peak with Swallowtail Flag',
    desc: 'Asymmetric 30° alpine ridge in black, with vertical summit flagpole and faceted swallowtail indigo flag.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="224,44 424,116 354,152 424,188 224,188" fill="#6F00FF"/>
  <polygon points="196,40 224,40 224,236 196,236" fill="#000000"/>
  <polygon points="210,196 456,464 56,464" fill="#000000"/>
  <polygon points="210,196 210,464 56,464" fill="#000000"/>
</svg>`
  },
  {
    id: 'fa_c',
    subject: 'First Ascent',
    variant: 'Variant C: Massif with Sloped Architectural Base',
    desc: 'Stepped mountain massif with cantilevered summit block, echoes the sloped base of stat_wall.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="244,48 444,132 244,216" fill="#6F00FF"/>
  <polygon points="216,44 244,44 244,260 216,260" fill="#000000"/>
  <polygon points="230,230 368,340 92,340" fill="#000000"/>
  <polygon points="64,340 448,340 448,464 64,464" fill="#000000"/>
</svg>`
  },

  // ==========================================
  // 5. FADING WALL: A Flag Breaking Apart (Indigo #6F00FF + Black #000000)
  // ==========================================
  {
    id: 'fading_a',
    subject: 'Fading Wall',
    variant: 'Variant A: Horizontally Sliced Pennant (Direct Keeper Sibling)',
    desc: 'Exact pole and sloped base of stat_wall. The indigo pennant is cleanly cleaved into 3 horizontal drifting slices.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Top tier (drifting right/up) -->
  <polygon points="256,22 452,106 256,76" fill="#6F00FF"/>
  <!-- Middle tier -->
  <polygon points="221.6,98 386,146 221.6,158" fill="#6F00FF"/>
  <!-- Bottom tier -->
  <polygon points="221.6,180 300,210 221.6,232.6" fill="#6F00FF"/>
  <!-- Exact black flagpole from stat_wall -->
  <polygon points="156.0,27.4 195.6,27.4 195.6,416.9 156.0,416.9" fill="#000000"/>
  <!-- Exact sloped black wall base from stat_wall -->
  <polygon points="304.9,405.4 313.3,409.6 313.3,484.6 88.3,484.6 94.6,453.3" fill="#000000"/>
</svg>`
  },
  {
    id: 'fading_b',
    subject: 'Fading Wall',
    variant: 'Variant B: Detached Floating Tip Shard',
    desc: 'Pennant cleanly cleaved diagonally at 45°, outer shard detached and floating away into negative space.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="221.6,30.6 332,86 221.6,192" fill="#6F00FF"/>
  <polygon points="364,68 456,112 316,180" fill="#6F00FF"/>
  <polygon points="221.6,206 264,222 221.6,232.6" fill="#6F00FF"/>
  <polygon points="156.0,27.4 195.6,27.4 195.6,416.9 156.0,416.9" fill="#000000"/>
  <polygon points="304.9,405.4 313.3,409.6 313.3,484.6 88.3,484.6 94.6,453.3" fill="#000000"/>
</svg>`
  },
  {
    id: 'fading_c',
    subject: 'Fading Wall',
    variant: 'Variant C: Disintegrating Flag with Broken Pole Notch',
    desc: 'The flag pennant is shattered into stepped vertical bars and the pole shows an architectural stress fracture.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="221.6,30.6 280,30.6 280,232.6 221.6,232.6" fill="#6F00FF"/>
  <polygon points="300,70.0 358,70.0 358,200.0 300,200.0" fill="#6F00FF"/>
  <polygon points="378,110.0 436,110.0 436,160.0 378,160.0" fill="#6F00FF"/>
  <polygon points="156.0,27.4 195.6,27.4 195.6,180.0 170.0,210.0 195.6,240.0 195.6,416.9 156.0,416.9" fill="#000000"/>
  <polygon points="304.9,405.4 313.3,409.6 313.3,484.6 88.3,484.6 94.6,453.3" fill="#000000"/>
</svg>`
  },

  // ==========================================
  // 6. TICKS TOTAL: A Stack of Seals (Seal green #00A95C + Black #000000)
  // ==========================================
  {
    id: 'ticks_a',
    subject: 'Ticks Total',
    variant: 'Variant A: Offset Twin Seals (Full Seal Identity)',
    desc: 'Background black foundation seal offset at 15°, underneath foreground green seal with check. Reads at 24px and 160px.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Offset shadow seal in black -->
  <polygon points="288,75 352,139 438,139 438,225 502,289 438,353 438,439 352,439 288,503 224,439 138,439 138,353 74,289 138,225 138,139 224,139" fill="#000000"/>
  <!-- Foreground seal in green -->
  <polygon points="228,35 292,99 378,99 378,185 442,249 378,313 378,399 292,399 228,463 164,399 78,399 78,313 14,249 78,185 78,99 164,99" fill="#00A95C"/>
  <!-- Black check on foreground seal -->
  <polygon points="392,152 430,190 256,364 186,294 224,256 256,288" fill="#000000"/>
</svg>`
  },
  {
    id: 'ticks_b',
    subject: 'Ticks Total',
    variant: 'Variant B: Triple Layered Plinths with Star Seal',
    desc: 'Two heavy stepped foundation plinths underneath a full 8-point seal with black check.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="120,410 392,410 448,460 64,460" fill="#000000"/>
  <polygon points="100,344 412,344 460,396 52,396" fill="#00A95C"/>
  <polygon points="256,44 316,104 396,104 396,184 456,244 396,304 396,384 316,384 256,444 196,384 116,384 116,304 56,244 116,184 116,104 196,104" fill="#00A95C"/>
  <polygon points="416,156 452,192 284,360 216,292 252,256 284,288" fill="#000000"/>
</svg>`
  },
  {
    id: 'ticks_c',
    subject: 'Ticks Total',
    variant: 'Variant C: Axonometric Coin Stack of Seals',
    desc: 'Three layered architectural seal disks stacked in elevation, topped with green face and black check.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="88,380 424,380 424,444 88,444" fill="#000000"/>
  <polygon points="88,336 424,336 424,380 88,380" fill="#00A95C"/>
  <polygon points="112,276 400,276 400,336 112,336" fill="#000000"/>
  <polygon points="112,232 400,232 400,276 112,276" fill="#00A95C"/>
  <polygon points="256,56 368,104 368,220 256,268 144,220 144,104" fill="#00A95C"/>
  <polygon points="356,102 384,130 272,242 208,178 236,150 272,186" fill="#000000"/>
</svg>`
  },

  // ==========================================
  // 7. GRADE: A Wedge with a Step (Indigo #6F00FF + Black #000000)
  // ==========================================
  {
    id: 'grade_a',
    subject: 'Grade (V-Scale Marker)',
    variant: 'Variant A: Stepped Climbing Volume Ramp (30° Incline)',
    desc: 'Climbing volume wedge ramp: rising at 30° to an architectural flat resting shelf, then rising to peak, on a black foundation.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Stepped volume body -->
  <polygon points="64,420 200,340 260,340 260,240 400,160 400,420" fill="#6F00FF"/>
  <!-- Vertical step shadow slab -->
  <polygon points="244,240 260,240 260,340 244,340" fill="#000000"/>
  <!-- Foundation base plinth -->
  <polygon points="48,420 448,420 448,464 48,464" fill="#000000"/>
</svg>`
  },
  {
    id: 'grade_b',
    subject: 'Grade (V-Scale Marker)',
    variant: 'Variant B: Two-Tier Stepped Volume Block',
    desc: 'Dual ascending plywood volume facets (foundation tier + summit tier) with black structural dividing riser.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Tier 1 wedge -->
  <polygon points="56,424 236,320 236,424" fill="#6F00FF"/>
  <polygon points="236,320 256,320 256,424 236,424" fill="#000000"/>
  <!-- Tier 2 wedge -->
  <polygon points="256,320 436,120 436,424 256,424" fill="#6F00FF"/>
  <!-- Base wall slab -->
  <polygon points="44,424 456,424 456,468 44,468" fill="#000000"/>
</svg>`
  },
  {
    id: 'grade_c',
    subject: 'Grade (V-Scale Marker)',
    variant: 'Variant C: Staircase Volume Wedge (Triple Grade Step)',
    desc: 'Ascending 30° ramp with three discrete stepped treads in indigo, anchored by a solid black structural base.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="64,420 176,336 176,420" fill="#6F00FF"/>
  <polygon points="176,336 296,236 296,420 176,420" fill="#6F00FF"/>
  <polygon points="296,236 424,124 424,420 296,420" fill="#6F00FF"/>
  <polygon points="168,336 184,336 184,420 168,420" fill="#000000"/>
  <polygon points="288,236 304,236 304,420 288,420" fill="#000000"/>
  <polygon points="48,420 448,420 448,464 48,464" fill="#000000"/>
</svg>`
  }
];

// Write all SVGs and .dark.svg
for (const m of MARKS) {
  const lightSvg = m.svg;
  // Dark mode replaces #000000 with #F4F3EE
  const darkSvg = m.svg.replaceAll('#000000', '#F4F3EE');

  fs.writeFileSync(path.join(OUT_DIR, `${m.id}.svg`), lightSvg);
  fs.writeFileSync(path.join(OUT_DIR, `${m.id}.dark.svg`), darkSvg);
}

// Build HTML pick & review page
const htmlContent = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>VEKT Marks // Candidate Pick Sheet</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: #F4F3EE;
      color: #14171A;
      font: 14px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 32px;
    }
    header {
      margin-bottom: 28px;
      border-bottom: 2px solid #14171A;
      padding-bottom: 20px;
    }
    h1 {
      font-size: 26px;
      margin: 0 0 8px;
      letter-spacing: -0.02em;
      text-transform: uppercase;
      font-weight: 800;
    }
    p.lead {
      margin: 0;
      color: #555;
      font-size: 14px;
    }
    .keepers-bar {
      background: #ffffff;
      border-radius: 14px;
      padding: 20px;
      margin-bottom: 36px;
      border: 1px solid #e0dfd9;
      box-shadow: 0 2px 6px rgba(0,0,0,0.03);
    }
    .keepers-title {
      font-size: 13px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      margin-bottom: 16px;
      color: #777;
    }
    .keepers-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
    }
    .keeper-item {
      display: flex;
      align-items: center;
      gap: 16px;
      background: #F4F3EE;
      padding: 12px 16px;
      border-radius: 10px;
    }
    .subject-section {
      margin-bottom: 40px;
    }
    .subject-header {
      display: flex;
      align-items: baseline;
      gap: 14px;
      margin-bottom: 16px;
    }
    .subject-header h2 {
      font-size: 20px;
      margin: 0;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: -0.01em;
    }
    .subject-badge {
      font-size: 11px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 4px;
      background: #14171A;
      color: #F4F3EE;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .variants-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
    }
    article.card {
      background: #ffffff;
      border-radius: 16px;
      padding: 18px;
      border: 1px solid #dfded8;
      display: flex;
      flex-direction: column;
      box-shadow: 0 2px 6px rgba(0,0,0,0.03);
    }
    .preview-hero {
      width: 100%;
      aspect-ratio: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #FAF9F5;
      border-radius: 10px;
      margin-bottom: 14px;
    }
    .preview-hero img {
      width: 160px;
      height: 160px;
    }
    .size-test-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin: 8px 0 14px;
      padding: 10px 12px;
      background: #F4F3EE;
      border-radius: 8px;
    }
    .size-col {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 11px;
      font-weight: 700;
      color: #555;
    }
    .dk-pill {
      background: #14171A;
      padding: 5px 7px;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
    }
    h3 {
      font-size: 14px;
      margin: 0 0 6px;
      font-weight: 800;
    }
    p.card-desc {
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
    <h1>VEKT // Stat Marks Candidates (Round 4)</h1>
    <p class="lead">Otl Aicher geometry • 24px and 160px verification • Paper (#F4F3EE) & Obsidian (#14171A) themes</p>
  </header>

  <div class="keepers-bar">
    <div class="keepers-title">Current Keepers (Reference Standard)</div>
    <div class="keepers-grid">
      <div class="keeper-item">
        <img src="../keepers/stat_run.svg" width="40" height="40" alt="">
        <div><strong>Run</strong><br><small style="color:#666">Streak flame</small></div>
      </div>
      <div class="keeper-item">
        <img src="../keepers/stat_flash.svg" width="40" height="40" alt="">
        <div><strong>Flash</strong><br><small style="color:#666">Yellow bolt</small></div>
      </div>
      <div class="keeper-item">
        <img src="../keepers/stat_seal.svg" width="40" height="40" alt="">
        <div><strong>Seal</strong><br><small style="color:#666">Green tick</small></div>
      </div>
      <div class="keeper-item">
        <img src="../keepers/stat_wall.svg" width="40" height="40" alt="">
        <div><strong>Wall Held</strong><br><small style="color:#666">Pennant flag</small></div>
      </div>
    </div>
  </div>

  ${['Veks (points)', 'Proof (crew witness bonus)', 'Crew', 'First Ascent', 'Fading Wall', 'Ticks Total', 'Grade (V-Scale Marker)'].map(sub => {
    const group = MARKS.filter(m => m.subject.startsWith(sub.split(' ')[0]));
    return `
    <section class="subject-section">
      <div class="subject-header">
        <h2>${sub}</h2>
        <span class="subject-badge">3 Variants</span>
      </div>
      <div class="variants-grid">
        ${group.map(m => `
          <article class="card">
            <div class="preview-hero">
              <img src="${m.id}.svg" alt="${m.id}">
            </div>
            <div class="size-test-row">
              <div class="size-col">
                <span>24px Light:</span>
                <img src="${m.id}.svg" width="24" height="24" alt="">
              </div>
              <div class="size-col">
                <span>24px Dark:</span>
                <span class="dk-pill">
                  <img src="${m.id}.dark.svg" width="24" height="24" alt="">
                </span>
              </div>
            </div>
            <h3>${m.variant}</h3>
            <p class="card-desc">${m.desc}</p>
          </article>
        `).join('')}
      </div>
    </section>
    `;
  }).join('')}

</body>
</html>`;

fs.writeFileSync(path.join(OUT_DIR, 'index.html'), htmlContent);
console.log('Generated SVGs and index.html');

// Render screenshot with Playwright
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 3200 } });
await page.goto(`file://${path.join(OUT_DIR, 'index.html')}`, { waitUntil: 'load' });
await page.screenshot({ path: path.join(OUT_DIR, 'review_board.png'), fullPage: true });

// Also screenshot each section
const sections = await page.$$('.subject-section');
const names = ['veks', 'proof', 'crew', 'fa', 'fading', 'ticks', 'grade'];
for (let i = 0; i < sections.length; i++) {
  await sections[i].screenshot({ path: `/Users/mathewbudnik/.gemini/antigravity/brain/46b85ab9-1061-4600-bace-a8926b201c5c/section_${names[i]}.png` });
}
await browser.close();
console.log('Saved screenshot to review_board.png and updated section previews');
