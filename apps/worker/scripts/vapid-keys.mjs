// Gives the local worker a VAPID key pair: appends the VAPID lines that apps/worker/.dev.vars lacks
// (an empty placeholder copied from .dev.vars.example counts as lacking and is dropped).
// Never prints the file or the private key; prints only the public key.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const devVars = fileURLToPath(new URL('../.dev.vars', import.meta.url));
const b64url = (bytes) => Buffer.from(bytes).toString('base64url');

const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const publicKey = b64url(await crypto.subtle.exportKey('raw', pair.publicKey));
const { d: privateKey } = await crypto.subtle.exportKey('jwk', pair.privateKey);

const existing = existsSync(devVars) ? readFileSync(devVars, 'utf8') : '';
const has = (name) => new RegExp(`^${name}=\\S`, 'm').test(existing);
const writesKeys = !has('VAPID_PUBLIC_KEY') && !has('VAPID_PRIVATE_KEY');
const lines = [];
if (writesKeys) {
  lines.push(`VAPID_PUBLIC_KEY=${publicKey}`, `VAPID_PRIVATE_KEY=${privateKey}`);
}
if (!has('VAPID_SUBJECT')) lines.push('VAPID_SUBJECT=mailto:push@vekt.invalid');

if (lines.length) {
  const names = lines.map((l) => l.slice(0, l.indexOf('=')));
  const kept = existing.split('\n').filter((l) => !names.some((n) => new RegExp(`^${n}=\\s*$`).test(l)));
  const base = kept.join('\n');
  writeFileSync(devVars, `${base}${base && !base.endsWith('\n') ? '\n' : ''}${lines.join('\n')}\n`);
}
console.log(writesKeys ? `VAPID_PUBLIC_KEY=${publicKey}` : 'VAPID keys already set; nothing written.');
