import { describe, it, expect } from 'vitest';
import { DEFAULT_CONFIG as cfg, sendPoints } from '../src/index';

describe('sendPoints', () => {
  it('at tier', () => expect(sendPoints('CORE', 'CORE', false, cfg)).toEqual({ points: 100, kind: 'at' }));
  it('at tier flash', () => expect(sendPoints('CORE', 'CORE', true, cfg)).toEqual({ points: 120, kind: 'flash' }));
  it('stretch flash is still 130', () => expect(sendPoints('PRIME', 'CORE', true, cfg)).toEqual({ points: 130, kind: 'stretch' }));
  it('stretch', () => expect(sendPoints('APEX', 'CORE', false, cfg)).toEqual({ points: 130, kind: 'stretch' }));
  it('warm-up', () => expect(sendPoints('BASE', 'CORE', false, cfg)).toEqual({ points: 25, kind: 'warmup' }));
  it('warm-up flash stays 25', () => expect(sendPoints('BASE', 'CORE', true, cfg)).toEqual({ points: 25, kind: 'warmup' }));
});
