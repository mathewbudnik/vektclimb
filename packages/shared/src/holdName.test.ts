import { describe, expect, it } from 'vitest';
import { holdName } from './holdName';

describe('holdName', () => {
  it('names Silver Street and Memorial City holds as setters do', () => {
    expect(['#fffd38', '#376bfb', '#7f0f7e', '#000000', '#389867', '#fc28fc', '#fd9827', '#fc0d1b'].map(holdName)).toEqual(['Yellow', 'Blue', 'Purple', 'Black', 'Green', 'Pink', 'Orange', 'Red']);
    expect(['#35B0DF', '#FFE674', '#42DF35', '#FF3AE8', '#aaf0d1', '#B020F4', '#E60000', '#9E9E9E', '#262626', '#E6E6E6'].map(holdName)).toEqual(['Blue', 'Yellow', 'Neon green', 'Pink', 'Mint', 'Purple', 'Red', 'Grey', 'Black', 'White']);
  });
});
