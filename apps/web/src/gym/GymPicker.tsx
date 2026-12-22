// The map app-bar title: the gym's name with a caret. A tap (or a hold) opens a glass menu out of the name to switch gyms.
// On the map-first map (`glass`) a tap opens the gym's sheet straight away (owner 2026-12-16: "About this gym" inside the
// switch menu was nested too deep); a hold still opens the switch menu, and the sheet's own title switches gyms
// (GymSwitchTitle). With the switch off the menu is a radio group, as before.
import { PLAYABLE_GYMS, gymInfo, type GymSlug } from '@vekt/shared';
import { useNavigate } from '@tanstack/react-router';
import { AnimatePresence } from 'motion/react';
import { useRef, useState } from 'react';
import { GlassButton } from '../design/GlassButton';
import { GlassMenu, boxOf, type Box } from '../design/GlassMenu';
import { RemixIcon } from '../design/remixIcons';
import { usePress } from '../design/press';
import { useGym } from './GymContext';

const gymItems = (slug: string) =>
  PLAYABLE_GYMS.map((g) => ({
    id: g.slug,
    label: g.name,
    on: g.slug === slug,
    detail: g.disciplines.includes('rope') ? 'Ropes' : undefined,
    icon: 'gym' as const,
  }));

/** The gym sheet's title: the gym's name with a caret; a tap opens the switch menu, and picking a gym moves map and sheet to it. */
export function GymSwitchTitle({ slug }: { slug: GymSlug }) {
  const { setGym } = useGym();
  const name = gymInfo(slug).name;
  const navigate = useNavigate();
  const [from, setFrom] = useState<Box | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setFrom(null);
    button.current?.focus();
  };
  const choose = (next: string) => {
    setFrom(null);
    if (next === slug) return;
    setGym(next as GymSlug);
    // Replace: Back must not show the old gym's sheet over the new gym's map.
    void navigate({ to: '/gym/$slug', params: { slug: next }, replace: true });
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={`${name}, switch gym`}
        aria-haspopup="dialog"
        data-gym-switch
        onClick={() => button.current && setFrom(boxOf(button.current))}
        className="type-title inline-flex max-w-full cursor-pointer font-extrabold! items-center gap-1 text-left select-none [-webkit-tap-highlight-color:transparent]"
      >
        <span className="truncate">{name}</span>
        <RemixIcon name="caretDown" className="size-5 shrink-0 text-fg-muted" />
      </button>
      <AnimatePresence>
        {from && (
          <GlassMenu key="gym-switch" from={from} label="Choose your gym" kind="radio" align="left" dataAttr={{ 'data-gym-menu': '' }} groups={[gymItems(slug)]} onPick={choose} onClose={close} />
        )}
      </AnimatePresence>
    </>
  );
}

/** `glass`: the name sits in a glass pill of its own (the map-first map's top-left control, as lab/halftone-map/R7.tsx draws it). */
export function GymPicker({ glass = false }: { glass?: boolean }) {
  const { slug, info, setGym } = useGym();
  const navigate = useNavigate();
  const [from, setFrom] = useState<Box | null>(null);
  const [align, setAlign] = useState<'left' | 'centre'>('left');
  const button = useRef<HTMLButtonElement>(null);

  // On a phone the menu grows out of the glass capsule the name sits in (design/Frame.tsx). A wide screen's bar has no
  // capsule (the wrapper spans the bar), so there it grows out of the centred name itself.
  const open = () => {
    const el = button.current;
    if (!el) return;
    const phone = window.matchMedia('(max-width: 1023.98px)').matches;
    setFrom(boxOf((phone && el.closest('.vekt-cap')) || el));
    setAlign(phone || glass ? 'left' : 'centre');
  };
  const press = usePress(open);
  const close = () => {
    setFrom(null);
    button.current?.focus();
  };
  const choose = (next: string) => {
    if (next !== slug) setGym(next as GymSlug);
    close();
  };
  // The sheet takes over from here, and the map's controls step aside under it: no focus back on the pill.
  const about = () => {
    setFrom(null);
    void navigate({ to: '/gym/$slug', params: { slug } });
  };
  const gyms = gymItems(slug);

  return (
    <>
      {glass ? (
        <GlassButton
          ref={button}
          shape="capsule"
          radius={22}
          aria-label={`Gym: ${info.name}`}
          onClick={about}
          onHold={open}
          data-control="gym"
          className="h-11 gap-1 pr-4 pl-4 text-[16px] font-semibold text-fg"
        >
          {info.name}
        </GlassButton>
      ) : (
      <button
        ref={button}
        type="button"
        aria-label={`Gym: ${info.name}, change`}
        aria-haspopup="dialog"
        {...press.handlers}
        onClick={press.guardClick(open)}
        className="inline-flex min-h-11 max-w-full cursor-pointer items-center gap-1 rounded-lg px-2 select-none [-webkit-tap-highlight-color:transparent]"
      >
        <span className="truncate">{info.name}</span>
        <RemixIcon name="caretDown" className="size-4 shrink-0" />
      </button>
      )}
      {/* Portalled (design/GlassMenu.tsx), so the menu is not part of the page heading's accessible name. */}
      <AnimatePresence>
        {from && (
          <GlassMenu
            key="gym"
            from={from}
            label="Choose your gym"
            kind={glass ? 'menu' : 'radio'}
            align={align}
            dataAttr={{ 'data-gym-menu': '' }}
            groups={[gyms]}
            onPick={choose}
            onClose={close}
          />
        )}
      </AnimatePresence>
    </>
  );
}
