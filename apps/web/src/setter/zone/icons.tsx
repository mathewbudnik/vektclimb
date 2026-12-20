// The zone page's icons, by the names its pieces use, drawn from the kit's Remix Line set (design/remixIcons.tsx).
import { RemixIcon, type RemixName } from '../../design/remixIcons';

const NAMES = {
  select: 'listCheck3',
  add: 'add',
  refresh: 'refresh',
  print: 'printer',
  strip: 'scissorsCut',
  filter: 'filter',
  asc: 'sortAsc',
  desc: 'sortDesc',
  edit: 'edit',
  delete: 'deleteBin',
  fill: 'brush',
  reset: 'calendar',
  tag: 'tag',
  plan: 'calendarPlus',
  publish: 'check',
  chart: 'barChart',
  photo: 'image',
  setters: 'group',
} as const satisfies Record<string, RemixName>;

export type ZoneIconName = keyof typeof NAMES;

export function ZoneIcon({ name, className = 'size-6' }: { name: ZoneIconName; className?: string }) {
  return <RemixIcon name={NAMES[name]} className={className} />;
}
