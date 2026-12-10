import { describe, expect, it } from 'vitest';
import { loadingFor } from './SprayWallLoading';

describe('loadingFor', () => {
  it('says problem on the problem screens and spray wall elsewhere', () => {
    expect(loadingFor('/spray/problem/abc')).toEqual({ title: 'Problem', line: 'Loading the problem' });
    expect(loadingFor('/spray/problem/abc/edit').line).toBe('Loading the problem');
    expect(loadingFor('/spray/w1')).toEqual({ title: 'Spray wall', line: 'Loading the spray wall' });
    expect(loadingFor('/spray/w1/new').line).toBe('Loading the spray wall');
    expect(loadingFor('/spray/w1/holds').line).toBe('Loading the spray wall');
  });
});
