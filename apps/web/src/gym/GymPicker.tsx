// The map app-bar title: the gym's name with a caret. A tap (or a hold) opens a glass menu out of the name to switch gyms.
// On the map-first map (`glass`) the menu also has "About this gym", which opens the gym's sheet over the map; there
// the gyms are checkable menu items (menuitemradio, the current gym aria-checked) next to that action. With the switch
// off the menu is a radio group, as before.
import { PLAYABLE_GYMS, type GymSlug } from '@vekt/shared';
import { useNavigate } from '@tanstack/react-router';
import { AnimatePresence } from 'motion/react';
import { useRef, useState } from 'react';
import { GlassButton } from '../design/GlassButton';
import { GlassMenu, boxOf, type Box } from '../design/GlassMenu';
import { RemixIcon } from '../design/remixIcons';
import { usePress } from '../design/press';
import { useGym } from './GymContext';

/** The menu row that opens the gym's sheet (never a gym slug). */
const ABOUT = 'about';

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
  const gyms = PLAYABLE_GYMS.map((g) => ({
    id: g.slug,
    label: g.name,
    on: g.slug === slug,
    detail: g.disciplines.includes('rope') ? 'Ropes' : undefined,
    icon: 'gym' as const,
  }));

  return (
    <>
      {glass ? (
        <GlassButton
          ref={button}
          shape="capsule"
          radius={22}
          aria-label={`Gym: ${info.name}, change`}
          aria-haspopup="dialog"
          onClick={open}
          onHold={open}
          data-control="gym"
          className="h-11 gap-1 pr-3 pl-4 text-[16px] font-semibold text-[#F2F2F3]"
        >
          {info.name}
          <RemixIcon name="caretDown" className="size-4 text-[#A9A8B0]" />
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
            groups={glass ? [gyms, [{ id: ABOUT, label: 'About this gym', icon: 'arrowRightS' }]] : [gyms]}
            onPick={(id) => (glass && id === ABOUT ? about() : choose(id))}
            onClose={close}
          />
        )}
      </AnimatePresence>
    </>
  );
}
