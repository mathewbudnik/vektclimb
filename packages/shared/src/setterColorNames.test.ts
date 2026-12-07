import { describe, expect, it } from 'vitest';
import { colorOfHex } from './setterColorNames';

const SST: [string, string, string][] = [
  ['#376bfb', 'Blue', 'cool'], ['#fffd38', 'Yellow', 'warm'], ['#7f0f7e', 'Purple', 'cool'], ['#000000', 'Black', 'neutral'],
  ['#389867', 'Green', 'cool'], ['#fc28fc', 'Pink', 'warm'], ['#fd9827', 'Orange', 'warm'], ['#fc0d1b', 'Red', 'warm'],
];
const MEMORIAL: [string, string, string][] = [
  ['#35b0df', 'Light blue', 'cool'], ['#ffe674', 'Yellow', 'warm'], ['#42df35', 'Green', 'cool'], ['#ff3ae8', 'Pink', 'warm'],
  ['#aaf0d1', 'Mint', 'cool'], ['#b020f4', 'Purple', 'cool'], ['#e60000', 'Red', 'warm'], ['#9e9e9e', 'Grey', 'neutral'],
  ['#262626', 'Black', 'neutral'], ['#e6e6e6', 'White', 'neutral'],
];
const OTHERS: [string, string, string][] = [['#8b5a2b', 'Brown', 'neutral'], ['#008080', 'Teal', 'cool'], ['#FFFFFF', 'White', 'neutral']];

describe('colorOfHex', () => {
  it.each([...SST, ...MEMORIAL, ...OTHERS])('%s is %s (%s)', (hex, name, family) => {
    expect(colorOfHex(hex)).toEqual({ name, family });
  });
});
