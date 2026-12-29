import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Enough Web Audio to see what was asked of it. */
const made: FakeCtx[] = [];
class FakeCtx {
  state = 'suspended';
  currentTime = 0;
  destination = {};
  /** The speed each sound was played at. */
  starts: number[] = [];
  stops = 0;
  constructor() { made.push(this); }
  resume = vi.fn((): Promise<void> => ((this.state = 'running'), Promise.resolve()));
  suspend = vi.fn(() => ((this.state = 'suspended'), Promise.resolve()));
  decodeAudioData = () => Promise.resolve({} as AudioBuffer);
  createGain = () => ({ gain: { setTargetAtTime: () => {} }, connect: (n: unknown) => n });
  createBufferSource = () => {
    const playbackRate = { value: 1 };
    return { buffer: null, playbackRate, connect: (n: unknown) => n, start: () => this.starts.push(playbackRate.value), stop: () => this.stops++ };
  };
}
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
/** A page that is only its events: a touch lands on a climb, or not. */
let page: EventTarget & { hidden: boolean; closest: () => unknown };
const touch = (type: string, onClimb = false) => { page.closest = () => (onClimb ? {} : null); page.dispatchEvent(new Event(type)); };

let sound: typeof import('./sound');
let disarm = () => {};
beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  made.length = 0;
  page = Object.assign(new EventTarget(), { hidden: false, closest: () => null });
  vi.stubGlobal('document', page);
  vi.stubGlobal('AudioContext', FakeCtx);
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 0, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) })));
  sound = await import('./sound');
  disarm = sound.armSounds();
  await settle();
});
afterEach(() => {
  disarm();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the capture sounds', () => {
  it('makes no audio before the first touch, and plays nothing', () => {
    sound.playSound('send');
    expect(made).toHaveLength(0);
  });

  it('plays after a touch, at the speed asked for', async () => {
    touch('pointerup');
    await settle();
    sound.playSound('take');
    sound.playSound('pick', 0.9);
    expect(made[0]!.starts).toEqual([1, 0.9]);
  });

  it('moves each pop by a little, both ways, and never the same twice running', () => {
    const steps = Array.from({ length: 18 }, (_, i) => 12 * Math.log2(sound.pickRate(i)));
    expect(Math.max(...steps)).toBeCloseTo(1);
    expect(Math.min(...steps)).toBeCloseTo(-1.5);
    steps.slice(1).forEach((s, i) => expect(s).not.toBeCloseTo(steps[i]!));
  });

  it('keeps asking until a touch is let through (a drag is not, on an iPhone)', async () => {
    const refuse = vi.fn(() => new Promise<void>(() => {}));
    touch('pointerup');
    const ctx = made[0]!;
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    await settle();
    touch('pointerup');
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    // The same again on a phone that refuses the first.
    disarm();
    vi.resetModules();
    made.length = 0;
    vi.stubGlobal('AudioContext', class extends FakeCtx { override resume = refuse as unknown as FakeCtx['resume']; });
    disarm = (await import('./sound')).armSounds();
    touch('pointerup');
    touch('pointerup');
    expect(refuse).toHaveBeenCalledTimes(2);
    expect(made).toHaveLength(1);
  });

  it('cuts a sound short', async () => {
    touch('pointerup');
    await settle();
    const run = [sound.playSound('pick'), sound.playSound('pick'), sound.playSound('take')];
    run.forEach((stop) => stop());
    expect(made[0]!.stops).toBe(3);
  });

  it('sleeps when nothing has played, and only a finger on a climb wakes it', async () => {
    touch('pointerup');
    await settle();
    vi.advanceTimersByTime(6000);
    expect(made[0]!.state).toBe('suspended');
    touch('pointerdown');
    touch('pointerup');
    expect(made[0]!.state).toBe('suspended');
    touch('pointerdown', true);
    expect(made[0]!.state).toBe('running');
    expect(made).toHaveLength(1);
  });

  it('drops a sound the phone would only let out later', async () => {
    touch('pointerup');
    await settle();
    const ctx = made[0]!;
    ctx.state = 'interrupted';
    let letOut = () => {};
    ctx.resume.mockImplementation(() => new Promise<void>((ok) => { letOut = () => { ctx.state = 'running'; ok(); }; }));
    sound.playSound('take');
    vi.advanceTimersByTime(500);
    letOut();
    await settle();
    expect(ctx.starts).toEqual([]);
  });

  it('stays silent without Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined);
    touch('pointerup');
    await settle();
    expect(() => sound.playSound('send')()).not.toThrow();
  });
});
