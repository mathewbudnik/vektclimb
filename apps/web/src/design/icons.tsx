import { useId } from 'react';
import { REMIX, type RemixName } from './remixIcons';

type Paths = { fill: string; line: string };

/** Monochrome duotone path definitions kept for legacy vector iconPaths callers. */
const ICONS = {
  map: {
    fill: 'M160,72V216L96,184V40Z',
    line: 'M228.92,49.69a8,8,0,0,0-6.86-1.45L160.93,63.52,99.58,32.84a8,8,0,0,0-5.52-.6l-64,16A8,8,0,0,0,24,56V200a8,8,0,0,0,9.94,7.76l61.13-15.28,61.35,30.68A8.15,8.15,0,0,0,160,224a8,8,0,0,0,1.94-.24l64-16A8,8,0,0,0,232,200V56A8,8,0,0,0,228.92,49.69ZM104,52.94l48,24V203.06l-48-24ZM40,62.25l48-12v127.5l-48,12Zm176,131.5-48,12V78.25l48-12Z',
  },
  ranking: {
    fill: 'M40,96H88V208H32V104A8,8,0,0,1,40,96Zm176,40H168v72h56V144A8,8,0,0,0,216,136Z',
    line: 'M112.41,102.53a8,8,0,0,1,5.06-10.12l12-4A8,8,0,0,1,140,96v40a8,8,0,0,1-16,0V107.1l-1.47.49A8,8,0,0,1,112.41,102.53ZM248,208a8,8,0,0,1-8,8H16a8,8,0,0,1,0-16h8V104A16,16,0,0,1,40,88H80V56A16,16,0,0,1,96,40h64a16,16,0,0,1,16,16v72h40a16,16,0,0,1,16,16v56h8A8,8,0,0,1,248,208Zm-72-64v56h40V144ZM96,200h64V56H96Zm-56,0H80V104H40Z',
  },
  crew: {
    fill: 'M168,144a40,40,0,1,1-40-40A40,40,0,0,1,168,144ZM64,56A32,32,0,1,0,96,88,32,32,0,0,0,64,56Zm128,0a32,32,0,1,0,32,32A32,32,0,0,0,192,56Z',
    line: 'M244.8,150.4a8,8,0,0,1-11.2-1.6A51.6,51.6,0,0,0,192,128a8,8,0,0,1,0-16,24,24,0,1,0-23.24-30,8,8,0,1,1-15.5-4A40,40,0,1,1,219,117.51a67.94,67.94,0,0,1,27.43,21.68A8,8,0,0,1,244.8,150.4ZM190.92,212a8,8,0,1,1-13.85,8,57,57,0,0,0-98.15,0,8,8,0,1,1-13.84-8,72.06,72.06,0,0,1,33.74-29.92,48,48,0,1,1,58.36,0A72.06,72.06,0,0,1,190.92,212ZM128,176a32,32,0,1,0-32-32A32,32,0,0,0,128,176ZM72,120a8,8,0,0,0-8-8A24,24,0,1,1,87.24,82a8,8,0,1,0,15.5-4A40,40,0,1,0,37,117.51,67.94,67.94,0,0,0,9.6,139.19a8,8,0,1,0,12.8,9.61A51.6,51.6,0,0,1,64,128,8,8,0,0,0,72,120Z',
  },
  you: {
    fill: 'M224,128a95.76,95.76,0,0,1-31.8,71.37A72,72,0,0,0,128,160a40,40,0,1,0-40-40,40,40,0,0,0,40,40,72,72,0,0,0-64.2,39.37h0A96,96,0,1,1,224,128Z',
    line: 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24ZM74.08,197.5a64,64,0,0,1,107.84,0,87.83,87.83,0,0,1-107.84,0ZM96,120a32,32,0,1,1,32,32A32,32,0,0,1,96,120Zm97.76,66.41a79.66,79.66,0,0,0-36.06-28.75,48,48,0,1,0-59.4,0,79.66,79.66,0,0,0-36.06,28.75,88,88,0,1,1,131.52,0Z',
  },
  check: {
    fill: 'M237.66,85.26l-128.4,128.4a8,8,0,0,1-11.32,0l-71.6-72a8,8,0,0,1,0-11.31l24-24a8,8,0,0,1,11.32,0L104,147.43l98.34-97.09a8,8,0,0,1,11.32,0l24,23.6A8,8,0,0,1,237.66,85.26Z',
    line: 'M243.28,68.24l-24-23.56a16,16,0,0,0-22.59,0L104,136.23l-36.69-35.6a16,16,0,0,0-22.58.05l-24,24a16,16,0,0,0,0,22.61l71.62,72a16,16,0,0,0,22.63,0L243.33,90.91A16,16,0,0,0,243.28,68.24ZM103.62,208,32,136l24-24a.6.6,0,0,1,.08.08l42.35,41.09a8,8,0,0,0,11.19,0L208.06,56,232,79.6Z',
  },
  flash: {
    fill: 'M96,240l16-80L48,136,160,16,144,96l64,24Z',
    line: 'M215.79,118.17a8,8,0,0,0-5-5.66L153.18,90.9l14.66-73.33a8,8,0,0,0-13.69-7l-112,120a8,8,0,0,0,3,13l57.63,21.61L88.16,238.43a8,8,0,0,0,13.69,7l112-120A8,8,0,0,0,215.79,118.17ZM109.37,214l10.47-52.38a8,8,0,0,0-5-9.06L62,132.71l84.62-90.66L136.16,94.43a8,8,0,0,0,5,9.06l52.8,19.8Z',
  },
  close: {
    fill: 'M216,56V200a16,16,0,0,1-16,16H56a16,16,0,0,1-16-16V56A16,16,0,0,1,56,40H200A16,16,0,0,1,216,56Z',
    line: 'M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z',
  },
  sword: {
    fill: 'M141.66,201,129,213.66a8,8,0,0,1-11.32,0L92,188,58.35,221.66a8,8,0,0,1-11.32,0L34.34,209a8,8,0,0,1,0-11.31L68,164,42.34,138.36a8,8,0,0,1,0-11.32L55,114.34a8,8,0,0,1,11.32,0l75.3,75.3A8,8,0,0,1,141.66,201Z',
    line: 'M216,32H152a8,8,0,0,0-6.34,3.12l-64,83.21L72,108.69a16,16,0,0,0-22.64,0l-12.69,12.7a16,16,0,0,0,0,22.63l20,20-28,28a16,16,0,0,0,0,22.63l12.69,12.68a16,16,0,0,0,22.62,0l28-28,20,20a16,16,0,0,0,22.64,0l12.69-12.7a16,16,0,0,0,0-22.63l-9.64-9.64,83.21-64A8,8,0,0,0,224,104V40A8,8,0,0,0,216,32ZM52.69,216,40,203.32l28-28L80.68,188Zm70.61-8L48,132.71,60.7,120,136,195.31ZM208,100.06l-81.74,62.88L115.32,152l50.34-50.34a8,8,0,0,0-11.32-11.31L104,140.68,93.07,129.74,155.94,48H208Z',
  },
  hourglass: {
    fill: 'M180.92,88,128,128,74.67,88Z',
    line: 'M200,75.64V40a16,16,0,0,0-16-16H72A16,16,0,0,0,56,40V76a16.07,16.07,0,0,0,6.4,12.8L114.67,128,62.4,167.2A16.07,16.07,0,0,0,56,180v36a16,16,0,0,0,16,16H184a16,16,0,0,0,16-16V180.36a16.09,16.09,0,0,0-6.35-12.77L141.27,128l52.38-39.59A16.09,16.09,0,0,0,200,75.64ZM72,40H184V75.64L178.23,80H77.33L72,76Zm56,78L98.67,96h58.4Zm56,98H72V180l48-36v24a8,8,0,0,0,16,0V144.08l48,36.28Z',
  },
  bell: {
    fill: 'M208,192H48a8,8,0,0,1-6.88-12C47.71,168.6,56,139.81,56,104a72,72,0,0,1,144,0c0,35.82,8.3,64.6,14.9,76A8,8,0,0,1,208,192Z',
    line: 'M221.8,175.94C216.25,166.38,208,139.33,208,104a80,80,0,1,0-160,0c0,35.34-8.26,62.38-13.81,71.94A16,16,0,0,0,48,200H88.81a40,40,0,0,0,78.38,0H208a16,16,0,0,0,13.8-24.06ZM128,216a24,24,0,0,1-22.62-16h45.24A24,24,0,0,1,128,216ZM48,184c7.7-13.24,16-43.92,16-80a64,64,0,1,1,128,0c0,36.05,8.28,66.73,16,80Z',
  },
  arrowLeft: {
    fill: 'M112,56V200L40,128Z',
    line: 'M216,120H120V56a8,8,0,0,0-13.66-5.66l-72,72a8,8,0,0,0,0,11.32l72,72A8,8,0,0,0,120,200V136h96a8,8,0,0,0,0-16ZM104,180.69,51.31,128,104,75.31Z',
  },
  calendarPlus: {
    fill: 'M216,48V88H40V48a8,8,0,0,1,8-8H208A8,8,0,0,1,216,48Z',
    line: 'M208,32H184V24a8,8,0,0,0-16,0v8H88V24a8,8,0,0,0-16,0v8H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM72,48v8a8,8,0,0,0,16,0V48h80v8a8,8,0,0,0,16,0V48h24V80H48V48ZM208,208H48V96H208V208Zm-48-56a8,8,0,0,1-8,8H136v16a8,8,0,0,1-16,0V160H104a8,8,0,0,1,0-16h16V128a8,8,0,0,1,16,0v16h16A8,8,0,0,1,160,152Z',
  },
  trophy: {
    fill: 'M200,48v63.1c0,39.7-31.75,72.6-71.45,72.9A72,72,0,0,1,56,112V48Z',
    line: 'M232,64H208V48a8,8,0,0,0-8-8H56a8,8,0,0,0-8,8V64H24A16,16,0,0,0,8,80V96a40,40,0,0,0,40,40h3.65A80.13,80.13,0,0,0,120,191.61V216H96a8,8,0,0,0,0,16h64a8,8,0,0,0,0-16H136V191.58c31.94-3.23,58.44-25.64,68.08-55.58H208a40,40,0,0,0,40-40V80A16,16,0,0,0,232,64ZM48,120A24,24,0,0,1,24,96V80H48v32q0,4,.39,8Zm144-8.9c0,35.52-29,64.64-64,64.9a64,64,0,0,1-64-64V56H192ZM232,96a24,24,0,0,1-24,24h-.5a81.81,81.81,0,0,0,.5-8.9V80h24Z',
  },
  /** The gym picker's caret. */
  caretDown: {
    fill: 'M208,96l-80,80L48,96Z',
    line: 'M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,53.66,90.34L128,164.69l74.34-74.35a8,8,0,0,1,11.32,11.32Z',
  },
  /** The person menu's "…". */
  dotsThree: {
    fill: 'M68,128a20,20,0,1,1-20-20A20,20,0,0,1,68,128Zm60-20a20,20,0,1,0,20,20A20,20,0,0,0,128,108Zm80,0a20,20,0,1,0,20,20A20,20,0,0,0,208,108Z',
    line: 'M128,96a32,32,0,1,0,32,32A32,32,0,0,0,128,96Zm0,48a16,16,0,1,1,16-16A16,16,0,0,1,128,144ZM48,96a32,32,0,1,0,32,32A32,32,0,0,0,48,96Zm0,48a16,16,0,1,1,16-16A16,16,0,0,1,48,144Zm160-48a32,32,0,1,0,32,32A32,32,0,0,0,208,96Zm0,48a16,16,0,1,1,16-16A16,16,0,0,1,208,144Z',
  },
  send: {
    fill: 'M231.4,120.89,54.84,33.14A8,8,0,0,0,44.1,43.1L76,128,44.1,212.9a8,8,0,0,0,10.74,10L231.4,135.11a8,8,0,0,0,0-14.22Z',
    line: 'M231.87,114l-168-95.89A16,16,0,0,0,40.92,37.34L71.55,121H144a8,8,0,0,1,0,16H71.55L40.92,218.66a16,16,0,0,0,22.95,19.22L231.87,142a16,16,0,0,0,0-28ZM56,220.47,85.29,136H144a8,8,0,0,0,0-16H85.29L56,35.53,223.94,128Z',
  },
  respect: {
    fill: 'M234,80H152V56a32,32,0,0,0-32-32L80,104V208H206.4a16,16,0,0,0,15.84-13.76l16-96A16,16,0,0,0,234,80Z',
    line: 'M234,80.11A24,24,0,0,0,216,72H160V56a40,40,0,0,0-40-40,8,8,0,0,0-7.16,4.42L75.06,96H32a16,16,0,0,0-16,16v88a16,16,0,0,0,16,16H204a24,24,0,0,0,23.82-21l12-96A24,24,0,0,0,234,80.11ZM32,112H72v88H32ZM223.94,97l-12,96a8,8,0,0,1-7.94,7H88V105.89l36.71-73.43A24,24,0,0,1,144,56V80a8,8,0,0,0,8,8h64a8,8,0,0,1,7.94,9Z',
  },
  lead: {
    fill: 'M45.13,196.49,24.8,84.42a8,8,0,0,1,13-7.61L86.4,116l34.51-60.41a8,8,0,0,1,14.18,0L169.6,116l48.61-39.19a8,8,0,0,1,13,7.61L210.87,196.49a8,8,0,0,1-7.87,6.51H53A8,8,0,0,1,45.13,196.49Z',
    line: 'M228.59,68.67a16,16,0,0,0-18.35,1.89l-44.2,35.63L136.4,54.34a16,16,0,0,0-27.8,0L79,106.19,34.76,70.56A16,16,0,0,0,8.22,85.44l28.55,112A16,16,0,0,0,52.27,208H203.73a16,16,0,0,0,15.5-10.56l28.55-112A16,16,0,0,0,228.59,68.67ZM198.18,192H57.82L34.71,101.29l39.67,32a8,8,0,0,0,12-2.29L122.5,67.79,158.66,131a8,8,0,0,0,12,2.29l39.67-32Z',
  },
  /** The map's Fit: four corner brackets. Placeholder glyph. */
  fit: {
    fill: 'M64,64H192V192H64Z',
    line: 'M48,96V56a8,8,0,0,1,8-8H96a8,8,0,0,1,0,16H64V96a8,8,0,0,1-16,0ZM200,48H160a8,8,0,0,0,0,16h32V96a8,8,0,0,0,16,0V56A8,8,0,0,0,200,48ZM96,192H64V160a8,8,0,0,0-16,0v40a8,8,0,0,0,8,8H96a8,8,0,0,0,0-16Zm104-40a8,8,0,0,0-8,8v32H160a8,8,0,0,0,0,16h40a8,8,0,0,0,8-8V160A8,8,0,0,0,200,152Z',
  },
  /** The map's Sections: stacked layers. Placeholder glyph. */
  sections: {
    fill: 'M128,32,224,88,128,144,32,88Z',
    line: 'M220,169.09l-92,53.65L36,169.09A8,8,0,0,0,28,182.91l96,56a8,8,0,0,0,8.06,0l96-56A8,8,0,1,0,220,169.09ZM220,121.09l-92,53.65L36,121.09A8,8,0,0,0,28,134.91l96,56a8,8,0,0,0,8.06,0l96-56A8,8,0,1,0,220,121.09ZM24,88a8,8,0,0,1,4-6.91l96-56a8,8,0,0,1,8.06,0l96,56a8,8,0,0,1,0,13.82l-96,56a8,8,0,0,1-8.06,0l-96-56A8,8,0,0,1,24,88Zm23.88,0L128,134.74,208.12,88,128,41.26Z',
  },
  /** The map's Filters: three bars, narrowing. The Remix Line path draws it. */
  filter: {
    fill: 'M40,64H216L40,64Z',
    line: 'M224,72H32a8,8,0,0,1,0-16H224a8,8,0,0,1,0,16Zm-24,48H56a8,8,0,0,0,0,16H200a8,8,0,0,0,0-16Zm-48,64H104a8,8,0,0,0,0,16h48a8,8,0,0,0,0-16Z',
  },
  /** The map's Key: an i in a circle. Placeholder glyph. */
  key: {
    fill: 'M224,128a96,96,0,1,1-96-96A96,96,0,0,1,224,128Z',
    line: 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Zm16-40a8,8,0,0,1-8,8,16,16,0,0,1-16-16V128a8,8,0,0,1,0-16,16,16,0,0,1,16,16v40A8,8,0,0,1,144,176ZM116,84a12,12,0,1,1,12,12A12,12,0,0,1,116,84Z',
  },
} satisfies Record<string, Paths>;

/** Direction-A 12 UI/Action glyphs + 9 high-personality chunky Starter Emblem tokens. */
export type StarterEmblemName =
  | 'shaka'
  | 'skull'
  | 'fox'
  | 'bomb'
  | 'dice'
  | 'oni'
  | 'rocket'
  | 'heart'
  | 'ghost';

export type VektGlyphName =
  | 'map'
  | 'divisions'
  | 'crew'
  | 'you'
  | 'send'
  | 'clean'
  | 'respect'
  | 'flash'
  | 'trophy'
  | 'attack'
  | 'contested'
  | 'fading'
  | 'lead'
  | StarterEmblemName;

export type VektSurface = 'paper' | 'indigo' | 'aubergine' | 'coral';

export type IconName = keyof typeof ICONS | VektGlyphName;

const GLYPH_ALIAS: Partial<Record<IconName, VektGlyphName>> = {
  map: 'map',
  ranking: 'divisions',
  divisions: 'divisions',
  crew: 'crew',
  you: 'you',
  check: 'clean',
  clean: 'clean',
  flash: 'flash',
  trophy: 'trophy',
  sword: 'contested',
  contested: 'contested',
  hourglass: 'fading',
  fading: 'fading',
  send: 'send',
  respect: 'respect',
  attack: 'attack',
  lead: 'lead',
  shaka: 'shaka',
  skull: 'skull',
  fox: 'fox',
  bomb: 'bomb',
  dice: 'dice',
  oni: 'oni',
  rocket: 'rocket',
  heart: 'heart',
  ghost: 'ghost',
};

const FALLBACK_PATHS: Record<VektGlyphName, Paths> = {
  map: ICONS.map,
  divisions: ICONS.ranking,
  crew: ICONS.crew,
  you: ICONS.you,
  send: ICONS.check,
  clean: ICONS.check,
  respect: ICONS.check,
  flash: ICONS.flash,
  trophy: ICONS.trophy,
  attack: ICONS.sword,
  contested: ICONS.sword,
  fading: ICONS.hourglass,
  lead: ICONS.ranking,
  shaka: ICONS.check,
  skull: ICONS.sword,
  fox: ICONS.ranking,
  bomb: ICONS.flash,
  dice: ICONS.ranking,
  oni: ICONS.sword,
  rocket: ICONS.flash,
  heart: ICONS.check,
  ghost: ICONS.you,
};

/** An icon's two paths, for drawing inside raw monochrome SVG helpers. */
export const iconPaths = (name: IconName): Paths =>
  name in ICONS ? ICONS[name as keyof typeof ICONS] : FALLBACK_PATHS[name as VektGlyphName];

/** Pure inner `<svg>` layer content on a `0 0 48 48` viewBox so callers can embed inside SVG badges. */
export function VektGlyphContent({ name }: { name: VektGlyphName }) {
  const uid = useId().replace(/:/g, '');
  switch (name) {
    case 'map':
      return (
        <>
          <g className="vp-fold">
            <polygon points="5,19 17,12 17,36 5,43" fill="var(--vk-mid,#6F00FF)" />
            <polygon points="17,12 31,20 31,44 17,36" fill="var(--vk-lit,#C3A8FF)" />
            <polygon points="31,20 43,13 43,37 31,44" fill="var(--vk-shadow,#171326)" />
          </g>
          <g className="vp-pin">
            <polygon points="24,2 17,10 24,23" fill="var(--vk-spark,#E5D849)" />
            <polygon points="24,2 31,10 24,23" fill="var(--vk-rival,#F15060)" />
          </g>
        </>
      );
    case 'divisions':
      return (
        <>
          <g className="vp-pod-2">
            <polygon points="5,20.5 11,17 17,20.5 11,24" fill="var(--vk-lit,#C3A8FF)" />
            <polygon points="5,20.5 11,24 11,42 5,38.5" fill="var(--vk-mid,#6F00FF)" />
            <polygon points="11,24 17,20.5 17,38.5 11,42" fill="var(--vk-shadow,#171326)" />
          </g>
          <g className="vp-pod-1">
            <polygon points="17,9.5 24,5 31,9.5 24,14" fill="var(--vk-spark,#E5D849)" />
            <polygon points="17,9.5 24,14 24,42 17,38.5" fill="var(--vk-mid,#6F00FF)" />
            <polygon points="24,14 31,9.5 31,38.5 24,42" fill="var(--vk-shadow,#171326)" />
          </g>
          <g className="vp-pod-3">
            <polygon points="31,26.5 37,23 43,26.5 37,30" fill="var(--vk-rival,#F15060)" />
            <polygon points="31,26.5 37,30 37,42 31,38.5" fill="var(--vk-mid,#6F00FF)" />
            <polygon points="37,30 43,26.5 43,38.5 37,42" fill="var(--vk-shadow,#171326)" />
          </g>
        </>
      );
    case 'crew':
      return (
        <>
          <defs>
            <clipPath id={`${uid}bh`}>
              <circle cx="33.5" cy="12" r="5.8" />
            </clipPath>
            <clipPath id={`${uid}bb`}>
              <path d="M23,36 C23,25.5 27.5,21.5 33.5,21.5 C39.5,21.5 44,25.5 44,36 Z" />
            </clipPath>
            <clipPath id={`${uid}fh`}>
              <circle cx="16.5" cy="15.5" r="7" />
            </clipPath>
            <clipPath id={`${uid}fb`}>
              <path d="M4,43 C4,30.5 9.5,26.5 16.5,26.5 C23.5,26.5 29,30.5 29,43 Z" />
            </clipPath>
          </defs>
          <g className="vp-crew-b">
            <g clipPath={`url(#${uid}bh)`}>
              <rect x="27" y="5" width="14" height="14" fill="var(--vk-rival,#F15060)" />
              <polygon points="27,5 36,5 30,19 27,19" fill="var(--vk-spark,#E5D849)" />
            </g>
            <g clipPath={`url(#${uid}bb)`}>
              <rect x="22" y="21" width="23" height="16" fill="var(--vk-rival,#F15060)" />
              <polygon points="22,21 36,21 28,37 22,37" fill="var(--vk-spark,#E5D849)" />
              <polygon points="36,23 45,23 45,37 32,37" fill="var(--vk-shadow,#171326)" />
            </g>
          </g>
          <g className="vp-crew-f">
            <g clipPath={`url(#${uid}fh)`}>
              <rect x="9" y="8" width="16" height="16" fill="var(--vk-mid,#6F00FF)" />
              <polygon points="9,8 19,8 13,24 9,24" fill="var(--vk-lit,#C3A8FF)" />
            </g>
            <g clipPath={`url(#${uid}fb)`}>
              <rect x="3" y="26" width="27" height="18" fill="var(--vk-mid,#6F00FF)" />
              <polygon points="3,26 19,26 11,44 3,44" fill="var(--vk-lit,#C3A8FF)" />
              <polygon points="20,28 30,28 30,44 16,44" fill="var(--vk-shadow,#171326)" />
            </g>
          </g>
        </>
      );
    case 'you':
      return (
        <>
          <defs>
            <clipPath id={`${uid}h`}>
              <circle cx="24" cy="14" r="8.2" />
            </clipPath>
            <clipPath id={`${uid}b`}>
              <path d="M7,43 C7,30 14,25 24,25 C34,25 41,30 41,43 Z" />
            </clipPath>
          </defs>
          <g className="vp-you-h" clipPath={`url(#${uid}h)`}>
            <rect x="14" y="4" width="20" height="20" fill="var(--vk-mid,#6F00FF)" />
            <polygon points="14,4 28,4 18,19 14,19" fill="var(--vk-lit,#C3A8FF)" />
            <polygon points="27,9 34,9 34,24 21,24" fill="var(--vk-shadow,#171326)" />
          </g>
          <g clipPath={`url(#${uid}b)`}>
            <rect x="6" y="24" width="36" height="20" fill="var(--vk-mid,#6F00FF)" />
            <polygon points="6,24 30,24 16,36 6,36" fill="var(--vk-spark,#E5D849)" />
            <polygon points="26,25 42,25 42,44 21,44" fill="var(--vk-shadow,#171326)" />
          </g>
        </>
      );
    case 'send':
      return (
        <g className="vp-send">
          <polygon points="6,19 27,19 20,11 30,11 42,24 30,37 20,37 27,29 6,29" fill="var(--vk-send,var(--vk-mid,#6F00FF))" />
          <polygon points="6,19 27,19 23,24 6,24" fill="var(--vk-spark,#E5D849)" />
          <polygon points="20,37 30,37 42,24 34,24" fill="var(--vk-shadow,#171326)" />
        </g>
      );
    case 'attack':
      return (
        <g className="vp-swipe">
          <polygon points="15,28 36,7 42,5 40,11 19,32" fill="var(--vk-lit,#C3A8FF)" />
          <polygon points="18,31 40,11 42,5 38,14 21,34" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="10,24 14,21 27,34 23,37" fill="var(--vk-shadow,#171326)" />
          <polygon points="6,39 14,31 18,35 10,43" fill="var(--vk-rival,#F15060)" />
          <polygon points="5,40 9,36 12,39 8,43" fill="var(--vk-spark,#E5D849)" />
        </g>
      );
    case 'lead':
      return (
        <g className="vp-crown">
          <polygon points="8,31 6,14 17,23" fill="var(--vk-lit,#C3A8FF)" />
          <polygon points="17,23 24,8 31,23" fill="var(--vk-spark,#E5D849)" />
          <polygon points="24,8 31,23 24,31" fill="var(--vk-gold-sh,var(--vk-rival,#F15060))" />
          <polygon points="31,23 42,14 40,31" fill="var(--vk-spark,#E5D849)" />
          <polygon points="8,31 40,31 31,23 17,23" fill="var(--vk-spark,#E5D849)" />
          <polygon points="8,31 24,31 24,40 8,40" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="24,31 40,31 40,40 24,40" fill="var(--vk-shadow,#171326)" />
        </g>
      );
    case 'clean':
      return (
        <>
          <g className="vp-chk">
            <polygon points="5,26 10,21 19,29 19,35" fill="var(--vk-lit,#C3A8FF)" />
            <polygon points="19,29 37,10 43,15 24,34" fill="var(--vk-spark,#E5D849)" />
            <polygon points="5,26 19,35 43,15 43,22 19,42 5,32" fill="var(--vk-mid,#6F00FF)" />
            <polygon points="19,35 43,15 43,22 19,42" fill="var(--vk-shadow,#171326)" />
          </g>
          <g className="vp-spark">
            <polygon points="16,4 19,10 25,13 19,16 16,22 13,16 7,13 13,10" fill="var(--vk-spark,#E5D849)" />
            <polygon points="16,4 19,10 25,13 19,16 16,22" fill="var(--vk-spark-sh,var(--vk-rival,#F15060))" />
          </g>
        </>
      );
    case 'respect':
      return (
        <g className="vp-thumb">
          <polygon points="5,22 12,19 15,21 8,24" fill="var(--vk-lit,#C3A8FF)" />
          <polygon points="5,22 8,24 8,41 5,39" fill="var(--vk-shadow,#171326)" />
          <polygon points="8,24 14,21 14,39 8,41" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="17,20 22,6 27,6 23,20" fill="var(--vk-spark,#E5D849)" />
          <polygon points="27,6 30,9 26,20 23,20" fill="var(--vk-shadow,#171326)" />
          <polygon points="17,20 39,20 43,24 17,24" fill="var(--vk-lit,#C3A8FF)" />
          <polygon points="17,24 38,24 35,41 17,41" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="38,24 43,24 41,30 39,30 40,35 38,35 38,41 35,41" fill="var(--vk-shadow,#171326)" />
        </g>
      );
    case 'flash':
      return (
        <g className="vp-zap">
          <polygon points="25,4 10,25 22,25 18,44 37,20 25,20" fill="var(--vk-bolt-mid,var(--vk-mid,#6F00FF))" />
          <polygon points="25,4 10,25 22,25 26,18" fill="var(--vk-bolt-hi,var(--vk-spark,#E5D849))" />
          <polygon points="22,25 18,44 37,20 28,20" fill="var(--vk-bolt-sh,var(--vk-shadow,#171326))" />
        </g>
      );
    case 'trophy':
      return (
        <g className="vp-zap">
          <polygon points="9,12 15,12 15,15 12,15 12,19 17,23 16,26 9,21" fill="var(--vk-shadow,#171326)" />
          <polygon points="39,12 33,12 33,15 36,15 36,19 31,23 32,26 39,21" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="12,6 36,6 34,10 14,10" fill="var(--vk-lit,#C3A8FF)" />
          <polygon points="14,10 24,10 24,31 17,26" fill="var(--vk-spark,#E5D849)" />
          <polygon points="24,10 34,10 31,26 24,31" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="22,31 24,31 24,37 22,37" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="24,31 26,31 26,37 24,37" fill="var(--vk-shadow,#171326)" />
          <polygon points="15,37 33,37 35,40 13,40" fill="var(--vk-lit,#C3A8FF)" />
          <polygon points="13,40 35,40 35,44 13,44" fill="var(--vk-shadow,#171326)" />
        </g>
      );
    case 'contested':
      return (
        <>
          <g className="vp-clash-l">
            <polygon points="14,29 33,10 39,6 37,11 18,30" fill="var(--vk-lit,#C3A8FF)" />
            <polygon points="16,31 37,11 39,6 35,14 19,33" fill="var(--vk-mid,#6F00FF)" />
            <polygon points="11,26 14,24 23,33 20,35" fill="var(--vk-shadow,#171326)" />
            <polygon points="6,39 14,31 17,34 9,42" fill="var(--vk-shadow,#171326)" />
          </g>
          <g className="vp-clash-r">
            <polygon points="34,29 15,10 9,6 11,11 30,30" fill="var(--vk-rival,#F15060)" />
            <polygon points="32,31 11,11 9,6 13,14 29,33" fill="var(--vk-rival-sh,var(--vk-shadow,#171326))" />
            <polygon points="37,26 34,24 25,33 28,35" fill="var(--vk-spark,#E5D849)" />
            <polygon points="42,39 34,31 31,34 39,42" fill="var(--vk-shadow,#171326)" />
          </g>
          <g className="vp-clash-spark">
            <polygon points="24,12 26,18 32,20 26,22 24,28 22,22 16,20 22,18" fill="var(--vk-spark,#E5D849)" />
          </g>
        </>
      );
    case 'fading':
      return (
        <g className="vp-flip">
          <polygon points="10,6 38,6 38,10 10,10" fill="var(--vk-shadow,#171326)" />
          <polygon points="10,38 38,38 38,42 10,42" fill="var(--vk-shadow,#171326)" />
          <polygon points="12,10 36,10 24,24" fill="var(--vk-lit,#C3A8FF)" />
          <polygon points="24,24 36,10 30,10" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="24,24 12,38 36,38" fill="var(--vk-rival,#F15060)" />
          <polygon points="18,31 24,24 30,31" fill="var(--vk-spark,#E5D849)" />
        </g>
      );
    case 'shaka':
      return (
        <g className="vp-thumb">
          <polygon points="5,15 11,11 16,13 10,17" fill="var(--vk-lit,#C3A8FF)" />
          <polygon points="5,15 10,17 16,31 11,33" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="14,19 31,19 31,26 14,26" fill="var(--vk-lit,#C3A8FF)" />
          <polygon points="14,26 32,26 32,37 14,37" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="31,19 38,10 43,13 36,24" fill="var(--vk-spark,#E5D849)" />
          <polygon points="38,10 43,13 43,18 36,24" fill="var(--vk-shadow,#171326)" />
          <polygon points="13,37 32,37 32,43 15,43" fill="var(--vk-shadow,#171326)" />
          <polygon points="32,26 37,24 36,37 32,43" fill="var(--vk-shadow,#171326)" />
        </g>
      );
    case 'skull':
      return (
        <g className="vp-emblem">
          <polygon points="10,14 24,6 24,33 10,27" fill="var(--vk-lit,#C3A8FF)" />
          <polygon points="24,6 38,14 38,27 24,33" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="15,31 24,31 24,42 16,42" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="24,31 33,31 32,42 24,42" fill="var(--vk-shadow,#171326)" />
          <polygon points="14,20 20,18 21,25 14,25" fill="var(--vk-spark,#E5D849)" />
          <polygon points="28,18 34,20 34,25 27,25" fill="var(--vk-spark,#E5D849)" />
          <polygon points="24,25 26,30 22,30" fill="var(--vk-shadow,#171326)" />
        </g>
      );
    case 'fox':
      return (
        <g className="vp-emblem">
          <polygon points="8,7 20,17 11,26" fill="var(--vk-rival,#F15060)" />
          <polygon points="40,7 28,17 37,26" fill="var(--vk-shadow,#171326)" />
          <polygon points="11,26 24,15 24,42" fill="var(--vk-rival,#F15060)" />
          <polygon points="37,26 24,15 24,42" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="11,26 20,28 24,42" fill="var(--vk-lit,#C3A8FF)" />
          <polygon points="37,26 28,28 24,42" fill="var(--vk-shadow,#171326)" />
          <polygon points="15,23 21,25 17,28" fill="var(--vk-spark,#E5D849)" />
          <polygon points="33,23 27,25 31,28" fill="var(--vk-spark,#E5D849)" />
          <polygon points="24,37 27,41 24,44 21,41" fill="var(--vk-shadow,#171326)" />
        </g>
      );
    case 'bomb':
      return (
        <>
          <defs>
            <clipPath id={`${uid}bm`}>
              <circle cx="21" cy="29" r="14" />
            </clipPath>
          </defs>
          <g className="vp-emblem">
            <polygon points="25,13 33,17 29,21 21,17" fill="var(--vk-shadow,#171326)" />
            <g clipPath={`url(#${uid}bm)`}>
              <rect x="6" y="14" width="30" height="30" fill="var(--vk-mid,#6F00FF)" />
              <polygon points="6,14 27,14 14,34 6,34" fill="var(--vk-lit,#C3A8FF)" />
              <polygon points="25,21 36,21 36,44 16,44" fill="var(--vk-shadow,#171326)" />
            </g>
          </g>
          <g className="vp-spark">
            <polygon points="36,4 38,9 43,11 38,13 36,18 34,13 29,11 34,9" fill="var(--vk-spark,#E5D849)" />
            <polygon points="36,4 38,9 43,11 38,13 36,18" fill="var(--vk-rival,#F15060)" />
          </g>
        </>
      );
    case 'dice':
      return (
        <g className="vp-emblem">
          <polygon points="24,5 41,14 24,23 7,14" fill="var(--vk-lit,#C3A8FF)" />
          <polygon points="7,14 24,23 24,43 7,34" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="24,23 41,14 41,34 24,43" fill="var(--vk-shadow,#171326)" />
          <circle cx="24" cy="14" r="2.7" fill="var(--vk-spark,#E5D849)" />
          <circle cx="13" cy="24" r="2.2" fill="var(--vk-spark,#E5D849)" />
          <circle cx="18.5" cy="33" r="2.2" fill="var(--vk-spark,#E5D849)" />
          <circle cx="29.5" cy="33" r="2.2" fill="var(--vk-rival,#F15060)" />
          <circle cx="35.5" cy="24" r="2.2" fill="var(--vk-rival,#F15060)" />
        </g>
      );
    case 'oni':
      return (
        <g className="vp-emblem">
          <polygon points="10,4 18,15 10,19 7,10" fill="var(--vk-spark,#E5D849)" />
          <polygon points="38,4 30,15 38,19 41,10" fill="var(--vk-spark,#E5D849)" />
          <polygon points="10,16 24,13 24,42 11,34" fill="var(--vk-rival,#F15060)" />
          <polygon points="24,13 38,16 37,34 24,42" fill="var(--vk-shadow,#171326)" />
          <polygon points="14,22 21,25 15,28" fill="var(--vk-spark,#E5D849)" />
          <polygon points="34,22 27,25 33,28" fill="var(--vk-lit,#C3A8FF)" />
          <polygon points="16,33 24,36 32,33 30,38 24,40 18,38" fill="var(--vk-lit,#C3A8FF)" />
        </g>
      );
    case 'rocket':
      return (
        <>
          <g className="vp-dyno">
            <polygon points="25,13 40,6 37,21 27,27" fill="var(--vk-rival,#F15060)" />
            <polygon points="16,22 33,11 37,19 22,34" fill="var(--vk-lit,#C3A8FF)" />
            <polygon points="20,26 37,15 37,21 24,35" fill="var(--vk-mid,#6F00FF)" />
            <polygon points="11,23 19,21 15,31" fill="var(--vk-shadow,#171326)" />
            <polygon points="25,37 27,29 17,33" fill="var(--vk-shadow,#171326)" />
            <circle cx="30" cy="18" r="3" fill="var(--vk-shadow,#171326)" />
          </g>
          <g className="vp-spark">
            <polygon points="16,32 7,41 12,42 19,35" fill="var(--vk-spark,#E5D849)" />
          </g>
        </>
      );
    case 'heart':
      return (
        <g className="vp-emblem">
          <polygon points="6,17 15,9 24,16 21,25 25,31 23,41 7,26" fill="var(--vk-rival,#F15060)" />
          <polygon points="42,17 33,9 24,16 21,25 26,31 23,41 41,26" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="33,9 42,17 41,26 26,31" fill="var(--vk-shadow,#171326)" />
          <polygon points="24,16 21,25 26,31 23,41 28,30 24,24" fill="var(--vk-spark,#E5D849)" />
        </g>
      );
    case 'ghost':
      return (
        <g className="vp-emblem">
          <polygon points="11,18 24,6 24,41 18,36 11,42" fill="var(--vk-lit,#C3A8FF)" />
          <polygon points="24,6 37,18 37,42 30,36 24,41" fill="var(--vk-mid,#6F00FF)" />
          <polygon points="14,17 34,17 34,25 14,25" fill="var(--vk-shadow,#171326)" />
          <rect x="17" y="19" width="4" height="4" fill="var(--vk-spark,#E5D849)" />
          <rect x="27" y="19" width="4" height="4" fill="var(--vk-spark,#E5D849)" />
        </g>
      );
  }
}

type VektGlyphProps = {
  name: VektGlyphName;
  size?: number;
  className?: string;
  /** Override inherited CSS [data-surface] contrast tokens when mounted directly on a colored badge/pill. */
  surface?: VektSurface;
  /** Play one-shot multi-part entrance animation (change numeric key or set true to trigger). */
  play?: boolean | number;
  /** Continuous subtle idle loop. */
  loop?: boolean;
};

/** Direction-A 3D faceted icon with adaptive surface tokens and multi-part GPU choreography. */
export function VektGlyph({ name, size = 22, className = 'shrink-0', surface, play = false, loop = false }: VektGlyphProps) {
  const cls = ['vk-svg', play ? 'vk-play' : '', loop ? 'vk-loop' : '', className].filter(Boolean).join(' ');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={cls}
      data-surface={surface}
      aria-hidden="true"
    >
      <VektGlyphContent name={name} />
    </svg>
  );
}

type Props = {
  name: IconName;
  className?: string;
  /** Legacy duotone hint: a white fill hint switches Direction-A check/glyphs onto Indigo contrast tokens. */
  fill?: string;
  fillOpacity?: number;
  surface?: VektSurface;
  play?: boolean | number;
  loop?: boolean;
};

/** Unified icon wrapper: Direction-A faceted glyphs for game marks, one-colour Remix Line for UI chrome (close, back, bell…). */
export function Icon({ name, className = 'size-6', fill, surface, play, loop }: Props) {
  const mapped = GLYPH_ALIAS[name];
  if (mapped) {
    const inferredSurface = surface ?? (fill && /^#fff/i.test(fill.trim()) ? 'indigo' : undefined);
    const cls = ['vk-svg shrink-0', play ? 'vk-play' : '', loop ? 'vk-loop' : '', className].filter(Boolean).join(' ');
    return (
      <svg viewBox="0 0 48 48" className={cls} data-surface={inferredSurface} aria-hidden="true">
        <VektGlyphContent name={mapped} />
      </svg>
    );
  }
  if (name in REMIX) {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <path d={REMIX[name as RemixName]} />
      </svg>
    );
  }
  const p = iconPaths(name);
  return (
    <svg viewBox="0 0 256 256" className={className} aria-hidden="true" fill="currentColor">
      <path d={p.fill} fill={fill ?? 'currentColor'} opacity={0.18} />
      <path d={p.line} />
    </svg>
  );
}
