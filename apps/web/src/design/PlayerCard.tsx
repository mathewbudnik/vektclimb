import { type ReactNode, useState } from 'react';
import { VektGlyph, type VektGlyphName, type VektSurface } from './icons';
import {
  CARD_TRIMS,
  findBanner,
  findEmblem,
  findTitle,
  findTrim,
  RARITY_META,
  STARTER_BANNERS,
  STARTER_EMBLEMS,
  STARTER_TITLES,
  type BannerId,
  type StarterLoadout,
  type TrimId,
} from './identityCatalog';
import { pressFeedback } from './haptics';

/** 10 distinct multi-palette SVG banner scenes; supports artist artworkUrl drop-in. */
export function BannerArtwork({
  bannerId,
  className = 'absolute inset-0 size-full',
}: {
  bannerId: BannerId;
  className?: string;
}) {
  const banner = findBanner(bannerId);
  if (banner.artworkUrl) {
    return <img src={banner.artworkUrl} alt="" aria-hidden="true" className={`${className} object-cover`} />;
  }

  switch (banner.id) {
    case 'infra-red':
      return (
        <svg viewBox="0 0 320 96" preserveAspectRatio="none" className={className} aria-hidden="true">
          <path d="M120,96 C155,30 215,12 320,8 L320,96 Z" fill="#6F00FF" />
          <path d="M155,96 C188,40 238,24 320,24 L320,96 Z" fill="#D91E85" />
          <path d="M192,96 C220,54 260,40 320,42 L320,96 Z" fill="#FF6A00" />
          <path d="M235,96 C255,68 282,58 320,60 L320,96 Z" fill="#FFE600" />
          <circle cx="288" cy="24" r="10" fill="#FFF6B3" fillOpacity="0.85" />
        </svg>
      );
    case 'supernova':
      return (
        <svg viewBox="0 0 320 96" preserveAspectRatio="none" className={className} aria-hidden="true">
          <circle cx="272" cy="54" r="46" fill="#FF4D15" />
          <circle cx="272" cy="54" r="31" fill="#FF9E1B" />
          <circle cx="272" cy="54" r="16" fill="#FFE85C" />
          <polygon points="150,96 226,24 272,96" fill="#2A161D" />
          <polygon points="222,96 284,42 320,96" fill="#181115" />
        </svg>
      );
    case 'arctic-mint':
      return (
        <svg viewBox="0 0 320 96" preserveAspectRatio="none" className={className} aria-hidden="true">
          <polygon points="155,96 225,18 280,96" fill="#0E6B7B" />
          <polygon points="225,18 280,96 228,96" fill="#08404C" />
          <polygon points="214,96 276,26 320,88 320,96" fill="#2CE3CB" />
          <polygon points="276,26 320,88 272,96" fill="#119C8E" />
          <polygon points="246,10 264,28 246,46 228,28" fill="#B8FFF4" />
        </svg>
      );
    case 'acid-haus':
      return (
        <svg viewBox="0 0 320 96" preserveAspectRatio="none" className={className} aria-hidden="true">
          <polygon points="212,0 320,0 320,96 188,96" fill="#1B1B20" />
          <rect x="218" y="0" width="26" height="32" fill="#C8FF00" />
          <rect x="270" y="0" width="26" height="32" fill="#FFFFFF" />
          <rect x="244" y="32" width="26" height="32" fill="#C8FF00" />
          <rect x="296" y="32" width="24" height="32" fill="#FF3B5C" />
          <rect x="218" y="64" width="26" height="32" fill="#FFFFFF" />
          <rect x="270" y="64" width="26" height="32" fill="#C8FF00" />
          <polygon points="196,66 212,50 228,66 212,82" fill="#C8FF00" />
        </svg>
      );
    case 'sakura-dusk':
      return (
        <svg viewBox="0 0 320 96" preserveAspectRatio="none" className={className} aria-hidden="true">
          <circle cx="274" cy="40" r="30" fill="#FFD8E8" />
          <path d="M198,96 C230,62 258,54 320,24 L320,34 C266,64 240,72 210,96 Z" fill="#3B1538" />
          <polygon points="248,18 256,26 248,34 240,26" fill="#FF4D88" />
          <polygon points="286,22 296,30 286,40 276,30" fill="#E0245E" />
          <polygon points="228,46 236,54 228,62 220,54" fill="#FF8FB1" />
          <polygon points="298,56 306,64 298,72 290,64" fill="#FF4D88" />
          <polygon points="262,66 270,74 262,82 254,74" fill="#FF8FB1" />
        </svg>
      );
    case 'desert-clay':
      return (
        <svg viewBox="0 0 320 96" preserveAspectRatio="none" className={className} aria-hidden="true">
          <circle cx="276" cy="36" r="28" fill="#FCE6B4" />
          <polygon points="165,96 195,56 242,56 268,96" fill="#C94A29" />
          <polygon points="212,96 242,46 286,46 312,96" fill="#E88D48" />
          <polygon points="254,96 276,68 320,68 320,96" fill="#466841" />
        </svg>
      );
    case 'cobalt-surf':
      return (
        <svg viewBox="0 0 320 96" preserveAspectRatio="none" className={className} aria-hidden="true">
          <path d="M130,96 C195,12 252,10 320,46 L320,96 Z" fill="#1E5EFF" />
          <path d="M168,96 C215,30 264,28 320,64 L320,96 Z" fill="#24C4FF" />
          <path d="M210,96 C244,50 282,52 320,80 L320,96 Z" fill="#CFF6FF" />
          <circle cx="238" cy="22" r="8" fill="#FFE65C" />
        </svg>
      );
    case 'obsidian-gold':
      return (
        <svg viewBox="0 0 320 96" preserveAspectRatio="none" className={className} aria-hidden="true">
          <polygon points="262,48 175,0 220,0" fill="#9A6F26" />
          <polygon points="262,48 242,0 282,0" fill="#E5C158" />
          <polygon points="262,48 300,0 320,20" fill="#FFF0B8" />
          <polygon points="262,48 320,38 320,68" fill="#E5C158" />
          <polygon points="262,48 320,82 288,96" fill="#9A6F26" />
          <polygon points="262,32 278,48 262,64 246,48" fill="#141416" stroke="#E5C158" strokeWidth="2.5" />
        </svg>
      );
    case 'chrome-acid':
      return (
        <svg viewBox="0 0 320 96" preserveAspectRatio="none" className={className} aria-hidden="true">
          <polygon points="150,96 220,0 278,0 208,96" fill="#5A697E" />
          <polygon points="196,96 266,0 302,0 232,96" fill="#DCE5EE" />
          <polygon points="222,96 292,0 320,0 256,96" fill="#FFFFFF" />
          <polygon points="256,96 320,10 320,96" fill="#9D4DFF" />
          <polygon points="274,18 294,18 268,96 248,96" fill="#6F00FF" fillOpacity="0.65" />
        </svg>
      );
    case 'matcha-cream':
      return (
        <svg viewBox="0 0 320 96" preserveAspectRatio="none" className={className} aria-hidden="true">
          <path d="M145,96 C188,18 258,76 320,8 L320,96 Z" fill="#3B7A54" />
          <path d="M185,96 C222,36 276,84 320,30 L320,96 Z" fill="#9DE065" />
          <path d="M225,96 C255,58 290,90 320,56 L320,96 Z" fill="#F7F1DF" />
          <circle cx="256" cy="24" r="10" fill="#F7F1DF" />
        </svg>
      );
  }
}

type PlayerCardProps = {
  name: string;
  loadout: StarterLoadout;
  subtitle?: string;
  action?: ReactNode;
  compact?: boolean;
};

/** Composable VEKT Calling Card combining 10 vivid banner colorways, personality pin emblems, and funny titles. */
export function PlayerCard({ name, loadout, subtitle, action, compact = false }: PlayerCardProps) {
  const banner = findBanner(loadout.bannerId);
  const trim = findTrim(loadout.trimId);
  const title = findTitle(loadout.titleId);
  const emblem = findEmblem(loadout.emblemId);
  const rarity = RARITY_META[banner.rarity];

  const useBannerTheme = trim.id === 'auto';
  const bgHex = useBannerTheme ? banner.bgHex : (trim.bgHex ?? banner.bgHex);
  const fgHex = useBannerTheme ? banner.fgHex : (trim.fgHex ?? banner.fgHex);
  const borderHex = useBannerTheme ? banner.borderHex : (trim.borderHex ?? banner.borderHex);
  const glyphSurface: VektSurface = useBannerTheme ? banner.recommendedSurface : (trim.id as VektSurface);

  return (
    <div
      data-player-card
      data-surface={glyphSurface}
      style={{ backgroundColor: bgHex, color: fgHex, borderColor: borderHex }}
      className={[
        'relative overflow-hidden rounded-xl border',
        compact ? 'px-3 py-2.5' : 'px-4 py-3.5',
      ].join(' ')}
    >
      <BannerArtwork bannerId={banner.id} />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-3/4"
        style={{ background: `linear-gradient(90deg, ${bgHex} 0%, ${bgHex}dd 44%, transparent 100%)` }}
      />
      {rarity.sheen && (
        <div
          aria-hidden="true"
          className="div-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/22 to-transparent"
        />
      )}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#141414]/88 ring-1 ring-white/25">
            <VektGlyph name={emblem.id} size={compact ? 24 : 28} surface="aubergine" play />
          </div>
          <div className="min-w-0">
            <div className="truncate font-semibold tracking-tight leading-tight">
              <span className={compact ? 'text-[16px]' : 'text-[19px]'}>{name}</span>
            </div>
            <div className="truncate text-[12px] font-semibold opacity-90">
              <span data-player-title>{title.label}</span>
              {subtitle ? <span className="opacity-75"> · {subtitle}</span> : null}
            </div>
          </div>
        </div>
        {action && <div className="relative z-10 shrink-0">{action}</div>}
      </div>
    </div>
  );
}

type CustomizerTab = 'banner' | 'emblem' | 'title' | 'trim';

/** Interactive Calling Card studio backed by useLoadout — clean editorial selectors with zero redundant preview or box clutter. */
export function CardCustomizer({
  loadout,
  onChange,
  onClose,
}: {
  name?: string;
  loadout: StarterLoadout;
  onChange: (patch: Partial<StarterLoadout>) => void;
  onClose: () => void;
}) {
  const [section, setSection] = useState<CustomizerTab>('banner');
  const [tapCount, setTapCount] = useState(0);

  function pick(patch: Partial<StarterLoadout>) {
    pressFeedback('tick');
    setTapCount((n) => n + 1);
    onChange(patch);
  }

  return (
    <section
      data-card-customizer
      aria-label="Customize calling card"
      className="flex flex-col gap-3 border-t border-hair pt-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div role="tablist" aria-label="Identity slot" className="flex gap-4 border-b border-hair">
          {(
            [
              ['banner', 'Banner'],
              ['emblem', 'Pin'],
              ['title', 'Title'],
              ['trim', 'Base'],
            ] as const
          ).map(([id, label]) => {
            const on = section === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={on}
                data-active={on || undefined}
                onClick={() => setSection(id)}
                className={`vekt-press min-h-10 border-b-2 pb-1.5 text-[13px] ${
                  on ? 'border-indigo font-semibold text-yours' : 'border-transparent font-medium text-fg-muted hover:text-fg'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
        <button type="button" onClick={onClose} className="vekt-press min-h-10 text-[13px] font-semibold underline underline-offset-4">
          Done
        </button>
      </div>

      {section === 'banner' && (
        <div className="grid grid-cols-2 gap-2" data-customizer-grid="banner">
          {STARTER_BANNERS.map((b) => {
            const on = loadout.bannerId === b.id;
            return (
              <button
                key={b.id}
                type="button"
                aria-pressed={on}
                data-banner-pick={b.id}
                onClick={() => pick({ bannerId: b.id, trimId: 'auto' })}
                style={{ backgroundColor: b.bgHex, color: b.fgHex, borderColor: b.borderHex }}
                className={`vekt-press relative flex min-h-14 flex-col items-start justify-end overflow-hidden rounded-lg border px-2.5 py-2 text-left ${on ? 'ring-2 ring-indigo ring-offset-2 ring-offset-bg' : ''}`}
              >
                <BannerArtwork bannerId={b.id} />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-3/4"
                  style={{ background: `linear-gradient(90deg, ${b.bgHex} 0%, ${b.bgHex}cc 48%, transparent 100%)` }}
                />
                <span className="relative z-10 text-[12px] font-semibold leading-tight">{b.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {section === 'emblem' && (
        <div className="grid grid-cols-4 gap-1.5" data-customizer-grid="emblem">
          {STARTER_EMBLEMS.map((e) => {
            const on = loadout.emblemId === e.id;
            return (
              <button
                key={e.id}
                type="button"
                aria-pressed={on}
                data-emblem-pick={e.id}
                onClick={() => pick({ emblemId: e.id as VektGlyphName })}
                className={`vekt-press flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[11px] font-medium transition-colors ${
                  on ? 'bg-indigo/10 font-semibold text-yours ring-1 ring-indigo/50' : 'text-fg-muted hover:bg-fg/5 hover:text-fg'
                }`}
              >
                <VektGlyph name={e.id} size={22} play={on ? tapCount : false} />
                <span className="max-w-full truncate">{e.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {section === 'title' && (
        <div className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto py-0.5" data-customizer-grid="title">
          {STARTER_TITLES.map((t) => {
            const on = loadout.titleId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                data-title-pick={t.id}
                onClick={() => pick({ titleId: t.id })}
                className={`vekt-press min-h-9 rounded-full border px-3 text-[13px] transition-colors ${
                  on
                    ? 'border-indigo bg-indigo/10 font-semibold text-yours'
                    : 'border-hair text-fg hover:border-hair-strong hover:bg-fg/5'
                }`}
              >
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {section === 'trim' && (
        <div className="grid grid-cols-2 gap-1.5" data-customizer-grid="trim">
          {CARD_TRIMS.map((tr) => {
            const on = loadout.trimId === tr.id;
            return (
              <button
                key={tr.id}
                type="button"
                aria-pressed={on}
                data-trim-pick={tr.id}
                onClick={() => pick({ trimId: tr.id as TrimId })}
                className={`vekt-press flex min-h-10 items-center gap-2 rounded-lg border px-2.5 text-[13px] transition-colors ${
                  on
                    ? 'border-indigo bg-indigo/10 font-semibold text-yours'
                    : 'border-hair text-fg hover:border-hair-strong hover:bg-fg/5'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="size-3.5 shrink-0 rounded-full border border-fg/25"
                  style={{ background: tr.swatchHex }}
                />
                <span>{tr.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
