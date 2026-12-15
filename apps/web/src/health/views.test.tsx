import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_LEDGER, type Ledger } from './rules';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 6, 22);

const { native, bridge, store } = vi.hoisted(() => ({
  native: { value: true },
  bridge: { heartRate: vi.fn(async (_w: unknown) => ({ avg: 132, max: 171 }) as { avg?: number; max?: number }) },
  store: { ledger: null as Ledger | null },
}));
vi.mock('../native/platform', () => ({ isNative: () => native.value, API_BASE: 'https://vektclimb.com' }));
vi.mock('./bridge', () => bridge);
vi.mock('./ledger', () => ({ readLedger: async () => store.ledger ?? EMPTY_LEDGER, writeLedger: async () => {} }));

import { HEALTH_DENIED, HEALTH_NOTE, HealthRowsView, HealthSettings, HealthSwitchView } from './HealthSettings';
import { HeartRateView, loadHeartRate } from './HeartRateRow';

const detail = { id: 'u1:sst:2026-12-06', own: true, startAt: NOW - 3 * HOUR, minutes: 120, climbs: [{ at: NOW - 3 * HOUR }] };

beforeEach(() => {
  native.value = true;
  store.ledger = { ...EMPTY_LEDGER, on: true, since: NOW - HOUR };
  bridge.heartRate.mockResolvedValue({ avg: 132, max: 171 });
});

describe('HealthSettings', () => {
  it('renders nothing on the web', () => {
    native.value = false;
    expect(renderToStaticMarkup(<HealthSettings />)).toBe('');
  });

  it('the switch with the plain note; the knob in the middle while loading', () => {
    const html = renderToStaticMarkup(<HealthSwitchView status={null} on={null} busy={false} onToggle={() => {}} />);
    expect(html).toContain('Save sessions to Apple Health');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain(HEALTH_NOTE.slice(0, 40));
  });

  it('denied: says where to turn it back on', () => {
    const html = renderToStaticMarkup(<HealthSwitchView status="denied" on={false} busy={false} onToggle={() => {}} />);
    expect(html).toContain(HEALTH_DENIED.replace('&', '&amp;'));
    expect(html).toContain('aria-checked="false"');
  });

  it('a device without Health: nothing', () => {
    expect(renderToStaticMarkup(<HealthSwitchView status="unavailable" on={false} busy={false} onToggle={() => {}} />)).toBe('');
  });

  it('in the Settings sheet: the kit switch row and the note under it, nothing without Health', () => {
    const html = renderToStaticMarkup(<HealthRowsView status="authorized" on busy={false} onToggle={() => {}} />);
    expect(html).toContain('data-row="health"');
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain(HEALTH_NOTE.slice(0, 40));
    expect(renderToStaticMarkup(<HealthRowsView status={null} on={null} busy={false} onToggle={() => {}} />)).toContain('aria-busy="true"');
    expect(renderToStaticMarkup(<HealthRowsView status="denied" on={false} busy={false} onToggle={() => {}} />)).toContain(HEALTH_DENIED.replace('&', '&amp;'));
    expect(renderToStaticMarkup(<HealthRowsView status="unavailable" on={false} busy={false} onToggle={() => {}} />)).toBe('');
  });
});

describe('heart rate on the session page', () => {
  it('reads Health in the session window and shows avg and max', async () => {
    const hr = await loadHeartRate(detail);
    expect(bridge.heartRate).toHaveBeenCalledWith({ start: NOW - 3 * HOUR, end: NOW - HOUR });
    expect(renderToStaticMarkup(<HeartRateView hr={hr} />)).toContain('132 avg · 171 max bpm');
  });

  it('nothing on the web, on someone else\'s session, with the switch off, or with no samples', async () => {
    native.value = false;
    expect(await loadHeartRate(detail)).toBeNull();
    native.value = true;
    expect(await loadHeartRate({ ...detail, own: false })).toBeNull();
    store.ledger = { ...EMPTY_LEDGER };
    expect(await loadHeartRate(detail)).toBeNull();
    store.ledger = { ...EMPTY_LEDGER, on: true };
    bridge.heartRate.mockResolvedValue({});
    expect(await loadHeartRate(detail)).toBeNull();
    expect(renderToStaticMarkup(<HeartRateView hr={null} />)).toBe('');
  });
});
