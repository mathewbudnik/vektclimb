// The map app-bar title: the gym's name with a caret. A tap (or a hold) opens a glass menu out of the name to switch gyms.
import { PLAYABLE_GYMS, type GymSlug } from '@vekt/shared';
import { AnimatePresence } from 'motion/react';
import { useRef, useState } from 'react';
import { GlassMenu, boxOf, type Box } from '../design/GlassMenu';
import { Icon } from '../design/icons';
import { usePress } from '../design/press';
import { useGym } from './GymContext';

export function GymPicker() {
  const { slug, info, setGym } = useGym();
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
    setAlign(phone ? 'left' : 'centre');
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

  return (
    <>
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
        <Icon name="caretDown" className="size-4 shrink-0" />
      </button>
      {/* Portalled (design/GlassMenu.tsx), so the menu is not part of the page heading's accessible name. */}
      <AnimatePresence>
        {from && (
          <GlassMenu
            key="gym"
            from={from}
            label="Choose your gym"
            kind="radio"
            align={align}
            dataAttr={{ 'data-gym-menu': '' }}
            groups={[
              PLAYABLE_GYMS.map((g) => ({
                id: g.slug,
                label: g.name,
                on: g.slug === slug,
                detail: g.disciplines.includes('rope') ? 'Ropes' : undefined,
                icon: 'gym' as const,
              })),
            ]}
            onPick={choose}
            onClose={close}
          />
        )}
      </AnimatePresence>
    </>
  );
}
