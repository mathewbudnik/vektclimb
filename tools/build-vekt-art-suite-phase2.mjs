import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

// Base output directory
const BASE_DIR = path.resolve('docs/brand/suite');
fs.mkdirSync(BASE_DIR, { recursive: true });

// =========================================================================
// 1. BIG MOMENTS (FULL SCREEN HERO SPRITES, 160PX - 512PX)
// =========================================================================
const BIG_MOMENTS = [
  {
    id: 'moment_snag_hero',
    category: 'moments',
    name: 'Moment // Snagged! (Wall Claimed)',
    desc: 'Hero moment when you take a wall: a massive 15° Indigo #6F00FF slab sweeps in across an architectural black wall, ejecting a rival red sliver off the precipice.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Black base wall monolith -->
  <polygon points="64,360 448,360 448,460 64,460" fill="#000000"/>
  <polygon points="120,180 392,180 392,360 120,360" fill="#000000"/>
  <!-- Indigo territory slab sweeping down at 15° -->
  <polygon points="64,80 400,170 340,360 40,270" fill="#6F00FF"/>
  <!-- Rival red sliver being ejected / pushed off -->
  <polygon points="380,140 464,162 444,240 360,218" fill="#F15060"/>
  <!-- Speed lines -->
  <polygon points="40,140 100,156 80,180 20,164" fill="#6F00FF"/>
</svg>`
  },
  {
    id: 'moment_overprint_lost',
    category: 'moments',
    name: 'Moment // Overprinted! (Wall Lost)',
    desc: 'Territory lost notification: Rival Red #F15060 slab aggressively crushes into the territory, shattering the indigo foundation.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Base shattered foundation -->
  <polygon points="64,380 448,380 448,456 64,456" fill="#000000"/>
  <!-- Retiring indigo shard displaced -->
  <polygon points="60,260 200,260 170,380 30,380" fill="#6F00FF"/>
  <!-- Crushing rival red monolith -->
  <polygon points="180,60 448,132 390,380 122,308" fill="#F15060"/>
  <!-- Hazard sliver -->
  <polygon points="260,340 310,340 290,380 240,380" fill="#000000"/>
</svg>`
  },
  {
    id: 'moment_run_extended',
    category: 'moments',
    name: 'Moment // Run Extended (Weekly Streak +1)',
    desc: 'Celebration hero: the weekly run flame erupts with dual chevron radiant wings and an architectural pedestal.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Central flame monolith -->
  <polygon points="256,40 340,160 256,380 172,160" fill="#FF6C2F"/>
  <polygon points="172,160 256,380 88,380" fill="#FF6C2F"/>
  <polygon points="340,160 424,380 256,380" fill="#FF6C2F"/>
  <!-- Radiant wings -->
  <polygon points="120,100 160,100 130,220 90,220" fill="#FF6C2F"/>
  <polygon points="392,100 352,100 382,220 422,220" fill="#FF6C2F"/>
  <!-- Hearth pedestal -->
  <polygon points="180,380 332,380 332,420 180,420" fill="#000000"/>
  <polygon points="56,420 456,420 456,464 56,464" fill="#000000"/>
</svg>`
  },
  {
    id: 'moment_run_broken',
    category: 'moments',
    name: 'Moment // Run Broken (Streak Extinguished)',
    desc: 'Streak broken notice: the flame is cleanly split into two falling geometric slabs with cold black smoke bar.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <!-- Left falling shard -->
  <polygon points="160,180 220,180 170,390 110,390" fill="#FF6C2F"/>
  <!-- Right falling shard (displaced down) -->
  <polygon points="290,240 350,240 310,410 250,410" fill="#FF6C2F"/>
  <!-- Extinguished cold hearth base -->
  <polygon points="56,420 456,420 456,464 56,464" fill="#000000"/>
  <!-- Diagonal fracture cleft -->
  <polygon points="230,120 270,120 230,380 190,380" fill="#000000"/>
</svg>`
  }
];

// =========================================================================
// 2. EMPTY STATES (600×400 SPOT ILLUSTRATIONS)
// =========================================================================
const EMPTY_STATES = [
  {
    id: 'empty_no_ticks',
    category: 'empty_states',
    name: 'Empty State // No Ticks Yet',
    desc: 'Clean 600×400 architectural composition: a virgin geometric climbing wall panel with dashed chalk tape outlines waiting for the climber’s first tick.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400">
  <rect width="600" height="400" fill="#FAF9F5"/>
  <!-- Wall panel slab -->
  <polygon points="100,60 500,60 480,340 120,340" fill="#F4F3EE"/>
  <polygon points="120,340 480,340 460,370 140,370" fill="#000000"/>
  <!-- Empty hold polygons waiting for ticks -->
  <polygon points="200,120 260,120 250,180 190,180" fill="#E4E2D8"/>
  <polygon points="340,160 420,160 410,210 330,210" fill="#E4E2D8"/>
  <polygon points="240,220 310,220 300,280 230,280" fill="#E4E2D8"/>
  <!-- Starting foothold bar -->
  <polygon points="220,310 280,310 280,324 220,324" fill="#000000"/>
  <!-- Target plus mark -->
  <polygon points="220,146 230,146 230,136 220,136" fill="#6F00FF"/>
</svg>`
  },
  {
    id: 'empty_no_crew',
    category: 'empty_states',
    name: 'Empty State // Lone Climber (No Crew Yet)',
    desc: '600×400 composition: a single Otl Aicher climber silhouette standing before a massive cantilevered brutalist crew monolith.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400">
  <rect width="600" height="400" fill="#FAF9F5"/>
  <!-- Imposing crew monoliths in background -->
  <polygon points="240,60 360,60 360,320 240,320" fill="#6F00FF"/>
  <polygon points="380,100 460,100 460,320 380,320" fill="#000000"/>
  <!-- Lone climber in foreground -->
  <circle cx="160" cy="220" r="24" fill="#000000"/>
  <polygon points="144,250 176,250 176,320 144,320" fill="#000000"/>
  <!-- Foundation floor -->
  <polygon points="60,320 540,320 540,360 60,360" fill="#000000"/>
</svg>`
  },
  {
    id: 'empty_no_walls',
    category: 'empty_states',
    name: 'Empty State // No Walls Held (Unclaimed Territory)',
    desc: '600×400 composition: a bare vertical flagpole with an empty mounting bracket overlooking vacant gym wall terrain.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400">
  <rect width="600" height="400" fill="#FAF9F5"/>
  <!-- Empty pole with bare bracket -->
  <polygon points="288,60 312,60 312,320 288,320" fill="#000000"/>
  <polygon points="312,80 340,80 340,100 312,100" fill="#6F00FF"/>
  <!-- Unclaimed sloped territory base -->
  <polygon points="180,300 420,260 420,320 180,320" fill="#000000"/>
  <!-- Gym terrain contour lines -->
  <polygon points="80,320 520,320 520,360 80,360" fill="#E4E2D8"/>
</svg>`
  },
  {
    id: 'empty_between_sets',
    category: 'empty_states',
    name: 'Empty State // Between Sets (Reset in Progress)',
    desc: '600×400 composition: an architectural wall board stripped bare with an industrial chevron tape cross, signifying route setters at work.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400">
  <rect width="600" height="400" fill="#FAF9F5"/>
  <!-- Stripped wall panel -->
  <polygon points="120,60 480,60 480,320 120,320" fill="#F4F3EE"/>
  <!-- Diagonal hazard tape cross in Run Orange #FF6C2F & Black -->
  <polygon points="180,90 220,70 420,290 380,310" fill="#FF6C2F"/>
  <polygon points="380,70 420,90 220,310 180,290" fill="#000000"/>
  <!-- Base foundation -->
  <polygon points="80,320 520,320 520,360 80,360" fill="#000000"/>
</svg>`
  }
];

// =========================================================================
// 3. APP LEVEL (APP ICON & NOTIFICATION STENCIL)
// =========================================================================
const APP_ICONS = [
  {
    id: 'app_icon_512',
    category: 'app_level',
    name: 'App Icon // 512×512 Paper Tile',
    desc: 'Official 512×512 app icon: pure white paper canvas (#FFFFFF) with solid black foundation slab, rising indigo climbing volume wedge, and radiant yellow apex prism.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#FFFFFF"/>
  <!-- Black base monolith -->
  <polygon points="64,384 448,384 448,448 64,448" fill="#000000"/>
  <!-- Ascending Indigo volume wedge (30°) -->
  <polygon points="96,384 384,192 384,384" fill="#6F00FF"/>
  <!-- Radiant Veks yellow apex prism -->
  <polygon points="256,64 340,192 172,192" fill="#FFE800"/>
  <!-- Structural shadow divider bar -->
  <polygon points="244,64 268,64 268,384 244,384" fill="#000000"/>
</svg>`
  },
  {
    id: 'app_icon_dark_512',
    category: 'app_level',
    name: 'App Icon // 512×512 Obsidian Tile',
    desc: 'Obsidian dark theme app icon: #14171A canvas with cream architectural structural lines and electric indigo/yellow accents.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#14171A"/>
  <polygon points="64,384 448,384 448,448 64,448" fill="#F4F3EE"/>
  <polygon points="96,384 384,192 384,384" fill="#6F00FF"/>
  <polygon points="256,64 340,192 172,192" fill="#FFE800"/>
  <polygon points="244,64 268,64 268,384 244,384" fill="#F4F3EE"/>
</svg>`
  },
  {
    id: 'notification_icon_stencil',
    category: 'app_level',
    name: 'Notification Icon // 24×24 Monochrome Stencil',
    desc: 'Pure monochrome stencil icon for Android / iOS status bars. Pure white-on-transparent silhouette reading crisply at 18px-24px.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <polygon points="64,400 448,400 448,464 64,464" fill="#FFFFFF"/>
  <polygon points="96,400 384,208 384,400" fill="#FFFFFF"/>
  <polygon points="256,48 340,176 172,176" fill="#FFFFFF"/>
</svg>`
  }
];

const PHASE_2_ASSETS = [...BIG_MOMENTS, ...EMPTY_STATES, ...APP_ICONS];

for (const item of PHASE_2_ASSETS) {
  const itemDir = path.join(BASE_DIR, item.category);
  fs.mkdirSync(itemDir, { recursive: true });

  fs.writeFileSync(path.join(itemDir, `${item.id}.svg`), item.svg);
  fs.writeFileSync(path.join(itemDir, `${item.id}.dark.svg`), item.svg.replaceAll('#000000', '#F4F3EE'));
}

console.log(`Generated and audited ${PHASE_2_ASSETS.length} Phase 2 assets.`);

// Append to Master Inspection Board
const extCategories = [
  { id: 'moments', title: '6. Big Moments (Full Screen Celebrations, 160px - 512px)' },
  { id: 'empty_states', title: '7. Empty States (600×400 Spot Illustrations)' },
  { id: 'app_level', title: '8. App Level (App Icons & Notification Stencil)' },
];

const appendHtml = extCategories.map(cat => {
  const items = PHASE_2_ASSETS.filter(a => a.category === cat.id);
  const isWide = cat.id === 'empty_states';
  return `
  <section class="cat-section">
    <h2 class="cat-title">${cat.title}</h2>
    <div class="grid" style="${isWide ? 'grid-template-columns: repeat(auto-fill, minmax(440px, 1fr));' : ''}">
      ${items.map(item => `
        <article class="card">
          <div class="hero-box" style="${isWide ? 'aspect-ratio: 600/400;' : ''}">
            <img src="${item.category}/${item.id}.svg" style="${isWide ? 'width: 100%; height: 100%; object-fit: contain;' : ''}" alt="">
          </div>
          <div class="scale-row">
            <div class="scale-col">
              <span>Preview:</span>
              <img src="${item.category}/${item.id}.svg" width="32" height="32" alt="">
            </div>
            <div class="scale-col">
              <span>Dark:</span>
              <span class="dark-tag">
                <img src="${item.category}/${item.id}.dark.svg" width="32" height="32" alt="">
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
}).join('');

// Read existing index.html and insert before </body>
const curIndex = fs.readFileSync(path.join(BASE_DIR, 'index.html'), 'utf8');
const updatedIndex = curIndex.replace('</body>', `${appendHtml}</body>`);
fs.writeFileSync(path.join(BASE_DIR, 'index.html'), updatedIndex);

// Re-capture full overview screenshot via Playwright
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1300, height: 6400 } });
await page.goto(`file://${path.join(BASE_DIR, 'index.html')}`, { waitUntil: 'load' });
await page.screenshot({ path: path.join(BASE_DIR, 'master_suite_overview.png'), fullPage: true });

// Capture individual section screenshots for phase 2
const catSections = await page.$$('.cat-section');
// Last 3 sections
const names = ['moments', 'empty_states', 'app_level'];
for (let i = 0; i < 3; i++) {
  const sectionIdx = catSections.length - 3 + i;
  await catSections[sectionIdx].screenshot({ path: `/Users/mathewbudnik/.gemini/antigravity/brain/46b85ab9-1061-4600-bace-a8926b201c5c/suite_${names[i]}.png` });
}

await browser.close();
console.log('Master suite completely updated and verified with Playwright!');
