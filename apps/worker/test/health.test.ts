import { describe, expect, it } from 'vitest';
import { app } from '../src/index';

describe('GET /api/health', () => {
  it('returns ok and a version string', async () => {
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; version: string };
    expect(body.ok).toBe(true);
    expect(typeof body.version).toBe('string');
  });
});
