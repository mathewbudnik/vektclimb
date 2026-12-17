import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// iOS Safari zooms the page when a form field under 16px gets focus, and a
// double tap zooms too; the zoom then stays on every screen (2026-12-17).
const SRC = join(__dirname, '..');

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'lab' ? [] : tsxFiles(path);
    return path.endsWith('.tsx') && !path.includes('.test.') ? [path] : [];
  });
}

describe('no accidental Safari zoom', () => {
  it('turns off double-tap zoom on the page', () => {
    const css = readFileSync(join(SRC, 'styles/tokens.css'), 'utf8');
    expect(css).toMatch(/html \{[^}]*touch-action: manipulation;/);
  });

  it('keeps form fields at 16px or more', () => {
    const small = tsxFiles(SRC).flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .map((line, i) => ({ line, at: `${file.slice(SRC.length + 1)}:${i + 1}` }))
        .filter(({ line }) => /<(input|select|textarea)\b/.test(line) && /\btext-(\[(1[0-5]|\d)px\]|xs|sm)\b/.test(line))
        .map(({ at }) => at),
    );
    expect(small).toEqual([]);
  });
});
