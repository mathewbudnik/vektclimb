// Makes a fresh VAPID key pair for the live worker and prints it as JSON for `wrangler secret bulk`, so the
// private key goes straight from this process into Cloudflare and is never shown or saved. Run by the owner:
//   node apps/worker/scripts/vapid-live.mjs mailto:you@example.com | npx wrangler secret bulk --cwd apps/worker
// Push services reject a made-up contact, so the subject must be a real mailto: or https: address.
const subject = process.argv[2] ?? '';
if (!/^(mailto:\S+@\S+|https:\/\/\S+)$/.test(subject)) {
  console.error('Give a real contact: node apps/worker/scripts/vapid-live.mjs mailto:you@example.com');
  process.exit(1);
}

const b64url = (bytes) => Buffer.from(bytes).toString('base64url');
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const publicKey = b64url(await crypto.subtle.exportKey('raw', pair.publicKey));
const { d: privateKey } = await crypto.subtle.exportKey('jwk', pair.privateKey);

process.stdout.write(JSON.stringify({ VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject }));
