import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

// The Google button crashes the app without the reversed ID as a URL scheme, and the server refuses a token for an ID it
// does not know, so the three copies have to agree.
it('the iPhone app, its Info.plist and the server name the same Google client', () => {
  const id = /^VITE_GOOGLE_IOS_CLIENT_ID=(.+)\.apps\.googleusercontent\.com$/m.exec(read('../../.env.ios'))?.[1];
  expect(id).toMatch(/^\d+-[a-z0-9]+$/);
  expect(read('../../ios/App/App/Info.plist')).toContain(`<string>com.googleusercontent.apps.${id}</string>`);
  expect(read('../../../worker/wrangler.jsonc')).toContain(`"GOOGLE_IOS_CLIENT_ID": "${id}.apps.googleusercontent.com"`);
});
