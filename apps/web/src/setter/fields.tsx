// The setter side's form kit, in the climber app's glass (owner, 2026-12-14: "these liquid glass screens applied
// throughout of the app"). Copied from the halftone-map mock-up (lab/halftone-map/R7.tsx, R3.tsx's grade vote) and the
// sheet kit (design/sheetKit.tsx): dark only, Bricolage, Remix icons, the kit's press on every button.
//
//   input, select        class strings: a dark inset well with a teal focus ring
//   chip, chipTall       class strings: a small glass capsule; aria-pressed turns it pink (--select), the setter side's picked look
//   caption              class string: a field's caption above its control
//   switchInput          class string for <input type="checkbox" role="switch">: Apple's switch in the kit's teal
//   glassLink, fillLink  class strings for a link that looks like a glass button
//   Field, Scale, Choice, ViewSwitch, Segmented, Rows, CheckRow, CheckCircle, CheckBox, StepButton, Btn
//
// Rows and CheckRow draw the kit's own pieces (design/sheetKit.tsx SheetRows, SheetRow); rowLight is the kit's.
import { motion, useReducedMotion } from 'motion/react';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { GlassButton } from '../design/GlassButton';
import { haptic } from '../design/haptics';
import { RemixIcon } from '../design/remixIcons';
import { SheetRow, SheetRows, rowLight, type RowAttrs } from '../design/sheetKit';
import { holdFill } from './Swatch';
import '../design/glass.css';
import '../design/sheet.css';
import './setter.css';

/** A field's caption: the mock-up's stat keys, a step larger. Also the header above a group of rows. */
export const caption = 'text-[13px] font-semibold text-fg-muted';
/** A section's title inside a screen: 20 px at the type scale's 800 (sheet titles use .type-title). */
export const sectionTitle = 'text-[20px] leading-[1.2] font-[800] tracking-[-0.01em]';
const well =
  'min-h-11 w-full rounded-[12px] bg-white/[0.06] text-[16px] font-normal text-fg ring-1 ring-white/[0.1] ring-inset outline-none placeholder:text-fg-muted focus:ring-2 focus:ring-[color:var(--setter-accent)]/70 disabled:opacity-50';
export const select = `${well} px-3`;
export const input = `${well} px-3.5`;
/** A small glass capsule. `.vekt-glass` is unlayered, so the picked and pressed fills need the important form. */
export const chip =
  'vekt-glass setter-flat inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full px-3.5 text-[14px] font-semibold active:!bg-[var(--gk-fill-press)] disabled:cursor-default disabled:opacity-40 aria-pressed:!bg-[var(--select)] aria-pressed:!text-[var(--on-select)]';
/** The same chip (40 px: a step under a button, owner 2026-12-15 on buttons all the same size). */
export const chipTall = chip;
/** Apple's switch, drawn on a native checkbox (keep role="switch" on it): the setter side's one switch. On is the kit's
 *  teal. The kit has none yet; the climber side's settings/rows.tsx GlassSwitch is the same switch as a button. */
export const switchInput =
  'relative h-[31px] w-[51px] shrink-0 cursor-pointer appearance-none rounded-full bg-white/[0.16] transition-colors duration-200 before:absolute before:top-[2px] before:left-[2px] before:size-[27px] before:rounded-full before:bg-white before:shadow-[0_3px_8px_rgb(0_0_0/0.35)] before:transition-transform before:duration-200 checked:bg-[var(--setter-accent)] checked:before:translate-x-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--setter-accent)] disabled:cursor-default disabled:opacity-40 motion-reduce:transition-none motion-reduce:before:transition-none';
/** A tab in a scrolling row of tabs (the walls on the planning board, the zones on Assignment): glass, the open one pink. */
export const tab =
  'vekt-glass setter-flat inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-[15px] font-semibold active:!bg-[var(--gk-fill-press)] aria-selected:!bg-[var(--select)] aria-selected:!text-[var(--on-select)]';
/** A link in a glass button's clothes (CSS only: it brightens under the finger). */
export const glassLink =
  'vekt-glass setter-flat inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold active:!bg-[var(--gk-fill-press)]';
/**
 * A name in a table cell that opens something: the name and a chevron, no underline. The last word and the chevron
 * don't part when a long name wraps (a no-break space doesn't hold an icon to a word, nowrap does).
 */
export function ChevronName({ text }: { text: string }) {
  const cut = text.lastIndexOf(' ') + 1;
  return (
    <>
      {text.slice(0, cut)}
      <span className="whitespace-nowrap">
        {text.slice(cut)}
        <RemixIcon name="arrowRightS" className="ml-0.5 inline size-4 align-[-3px] text-fg-muted" />
      </span>
    </>
  );
}
/** The one filled action, as a link. */
export const fillLink = 'vekt-glass vekt-glass-fill setter-fill inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-[16px] font-semibold active:!bg-[var(--setter-fill-press)]';

/** The day on this device's calendar, for a date input. A climb made at 8 pm in Houston is that day, not tomorrow's UTC day. */
export const toDay = (ms: number | null) => {
  if (ms == null) return '';
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const fromDay = (s: string) => (s ? Date.parse(`${s}T12:00:00Z`) : null);

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className={`flex flex-col gap-1.5 ${caption}`}>
      {label}
      {children}
    </label>
  );
}

type BtnKind = 'glass' | 'fill' | 'danger';

/**
 * A capsule button with the kit's press (grows under the finger, springs back). `fill` is the one main action on a
 * screen or sheet (the kit's teal, a firmer buzz); `danger` is glass with red words.
 */
export function Btn({ kind = 'glass', className = '', onClick, children, ...rest }: Omit<ComponentProps<typeof GlassButton>, 'shape' | 'lens'> & { kind?: BtnKind }) {
  return (
    <GlassButton
      shape="capsule"
      lens={false}
      {...rest}
      className={`${kind === 'fill' ? 'vekt-glass-fill setter-fill min-h-12 px-6 text-[16px] ' : 'setter-flat min-h-11 px-5 text-[15px] '}shrink-0 justify-center gap-2 font-semibold disabled:pointer-events-none disabled:opacity-40 ${className}`}
      onClick={(e) => {
        if (kind === 'fill') haptic('commit');
        onClick?.(e);
      }}
    >
      {kind === 'danger' ? <span className="text-ink-vermilion-text">{children}</span> : children}
    </GlassButton>
  );
}

/** A round glass − or + with the kit's press. */
export function StepButton({ dir, label, onClick, disabled = false, small = false }: { dir: 'less' | 'more'; label: string; onClick: () => void; disabled?: boolean; small?: boolean }) {
  return (
    <GlassButton lens={false} aria-label={label} disabled={disabled} onClick={onClick} className={`${small ? 'size-9' : 'size-11'} shrink-0 disabled:pointer-events-none disabled:opacity-40`}>
      <RemixIcon name={dir === 'less' ? 'subtract' : 'add'} className="size-5" />
    </GlassButton>
  );
}

const HOUSE_SPRING = { type: 'spring', stiffness: 350, damping: 34, mass: 1 } as const;

/**
 * Two to four short options on one glass track (R3's grade vote): the picked one is pink and slides there on the
 * house spring. Each option is a button with aria-pressed.
 */
export function Segmented<T extends string | number>({ label, value, options, onChange, disabled = false, fit = false }: {
  label?: string;
  value: T;
  options: { value: T; label: ReactNode; aria?: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  /** As wide as its options (in a row), not the full width. */
  fit?: boolean;
}) {
  const id = useId();
  const reduced = useReducedMotion() ?? false;
  return (
    <div role="group" aria-label={label} className={`vekt-glass flex rounded-full p-[3px] ${fit ? 'w-fit shrink-0' : 'w-full'}`}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            aria-label={o.aria}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className="min-h-11 min-w-fit flex-1 cursor-pointer rounded-full px-2.5 text-[15px] font-semibold text-fg-muted transition-colors aria-pressed:text-[var(--on-select)] disabled:cursor-default disabled:opacity-40"
          >
            {on && <motion.span layoutId={`seg-${id}`} aria-hidden="true" className="absolute inset-0 rounded-full bg-[var(--select)]" transition={reduced ? { duration: 0 } : HOUSE_SPRING} />}
            <span className="relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The light under the finger on a row: the kit's (glass.css .vekt-glass-row reads --px / --py and data-pressed). */
export { rowLight };

/**
 * The kit's grouped rows (design/sheetKit.tsx SheetRows) without its sheet margins, for a group inside a padded screen
 * or sheet. Outer margins go on a wrapper: Tailwind orders utilities by property, so a margin here would fight
 * SheetRows' own. `name` names the group for screen readers (SheetRows takes no attributes).
 */
export function Rows({ children, className = '', name }: { children: ReactNode; className?: string; name?: string }) {
  const group = <SheetRows className={`mx-0! mt-0!${className ? ` ${className}` : ''}`}>{children}</SheetRows>;
  return name ? (
    <div role="group" aria-label={name}>
      {group}
    </div>
  ) : (
    group
  );
}

/** The kit's check circle (SheetRow `checked`), which the kit doesn't export: for a tick that isn't a whole row (a task's tick). */
export function CheckCircle({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={`grid size-[22px] shrink-0 place-items-center rounded-full ${on ? 'bg-fg text-[#121214]' : 'border border-white/25'}`}>
      {on && <RemixIcon name="check" className="size-4" />}
    </span>
  );
}

/**
 * One row of a pick list: the kit's SheetRow with its check circle (aria-pressed). `leading` (a colour dot, swatch or tag
 * badge) sits before the title and is left out of the row's name; `label` replaces the name. A disabled row fades
 * (setter.css [data-setter-row]: SheetRow has no disabled look).
 */
export function CheckRow({ title, checked, onTap, leading, sub, disabled = false, label, data, attrs }: {
  title: string;
  checked: boolean;
  onTap: () => void;
  leading?: ReactNode;
  sub?: ReactNode;
  disabled?: boolean;
  label?: string;
  data?: string;
  attrs?: RowAttrs;
}) {
  return <SheetRow title={title} checked={checked} onTap={onTap} leading={leading} sub={sub} data={data} attrs={{ 'data-setter-row': true, 'aria-label': label, disabled, ...attrs }} />;
}

/** A native checkbox drawn as the kit's check circle, for lists that pick many. */
export function CheckBox({ className = '', ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <span className={`relative grid size-[22px] shrink-0 place-items-center ${className}`}>
      <input
        type="checkbox"
        {...props}
        className="peer absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-full border border-white/25 checked:border-transparent checked:bg-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--setter-accent)] disabled:cursor-default disabled:opacity-40"
      />
      <RemixIcon name="check" className="pointer-events-none relative size-4 text-[#121214] opacity-0 peer-checked:opacity-100" />
    </span>
  );
}

export function Scale({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void; tall?: boolean }) {
  return (
    <fieldset className="flex min-w-0 flex-col">
      <legend className={`pb-1.5 ${caption}`}>{label}</legend>
      <Segmented value={value} options={[0, 1, 2, 3].map((n) => ({ value: n, label: n }))} onChange={onChange} />
    </fieldset>
  );
}

export type ChoiceOption = { value: string; label: string; /** A hold colour, drawn as a dot before the label. */ hex?: string; hex2?: string | null };

const Dot = ({ o }: { o: ChoiceOption }) =>
  o.hex ? (
    <span
      aria-hidden="true"
      className="size-3 shrink-0 rounded-full ring-1 ring-white/25"
      style={{ background: holdFill({ hex: o.hex, hex2: o.hex2 ?? null }) }}
    />
  ) : null;

/**
 * One choice from a list, every option one tap away. Up to four options: a segmented track. More: a row with what is
 * picked, which opens a check list in place (owner 2026-12-13: rows with a summary and a check list, no walls of pills).
 * `scroll` keeps a long row (grades) on one line that scrolls sideways.
 */
export function Choice({ label, value, options, onChange, disabled = false, scroll = false, describedBy }: {
  label: string;
  value: string;
  options: ChoiceOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  scroll?: boolean;
  describedBy?: string;
}) {
  const [open, setOpen] = useState(false);
  const legend = <legend className={`pb-1.5 ${caption}`}>{label}</legend>;
  if (scroll)
    return (
      <fieldset className="flex min-w-0 flex-col" disabled={disabled} aria-describedby={describedBy}>
        {legend}
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1">
          {options.map((o) => (
            <button key={o.value} type="button" className={`${chip} shrink-0 gap-1.5`} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
              <Dot o={o} />
              {o.label}
            </button>
          ))}
        </div>
      </fieldset>
    );
  if (options.length <= 4)
    return (
      <fieldset className="flex min-w-0 flex-col" disabled={disabled} aria-describedby={describedBy}>
        {legend}
        <Segmented
          value={value}
          options={options.map((o) => ({ value: o.value, label: (<><Dot o={o} />{o.label}</>) }))}
          onChange={onChange}
          disabled={disabled}
        />
      </fieldset>
    );
  const picked = options.find((o) => o.value === value);
  return (
    <fieldset className="flex min-w-0 flex-col" disabled={disabled} aria-describedby={describedBy}>
      {legend}
      <Rows>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          {...rowLight}
          className="vekt-glass-row flex min-h-[50px] w-full cursor-pointer items-center gap-3 px-4 text-left disabled:cursor-default disabled:opacity-40"
        >
          <span className="flex min-w-0 flex-1 items-center gap-2 text-[16px]">
            {picked ? (
              <>
                <Dot o={picked} />
                <span className="truncate">{picked.label}</span>
              </>
            ) : (
              <span className="text-fg-muted">Pick one</span>
            )}
          </span>
          <RemixIcon name="arrowRightS" className={`size-5 shrink-0 text-fg-muted transition-transform duration-200 ${open ? 'rotate-90' : ''}`} />
        </button>
        {open &&
          options.map((o) => (
            <CheckRow
              key={o.value}
              title={o.label}
              leading={o.hex ? <Dot o={o} /> : undefined}
              checked={value === o.value}
              onTap={() => {
                onChange(o.value);
                setOpen(false);
              }}
            />
          ))}
      </Rows>
    </fieldset>
  );
}

/** Two or three views of one page (Map | List): the segmented track, each segment a 44 px button. */
export function ViewSwitch<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return <Segmented label={label} value={value} options={options} onChange={onChange} />;
}
