// R01 stills: the Feed with crews parked. Following and This gym only; ?view=crew and a stored crew view open Following.
// Mocks follow docs/ralph/capture/audit-social.mjs.
export const id = 'R01';

const H = 3_600_000;
const NOW = Date.now();
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(NOW - 24 * H);
const zero = { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 };
const LENA = { userId: 'u7', name: 'Lena K.', ink: 'teal', grade: 'V6', followable: false, following: true };
const SAM = { userId: 'u8', name: 'Sam R.', ink: 'orange', grade: 'V5', followable: false, following: true };
const card = (idv, person, sends, hardest) => ({
  type: 'session', id: idv, at: NOW - 2 * H, person, gym: 'sst', day, start: NOW - 4 * H, end: NOW - 2 * H, private: false, own: false,
  piecesTaken: [], pieceNames: ['Arch', 'Zone 4'], sends, spray: null, hardest, flashes: 2,
  grades: [{ grade: hardest, hold: 'Blue' }, { grade: 'V4', hold: 'Red' }, { grade: 'V3', hold: 'Yellow' }], moreGrades: 0, faNames: [],
  reactions: { counts: { ...zero, RESPECT: 3 }, mine: [] }, comments: 1,
});
const body = (cards) => ({ cards, nextBefore: null, caughtUp: true, suggestions: null });

async function base(page, json, ME, { storedCrew = false } = {}) {
  if (storedCrew) await page.addInitScript(() => localStorage.setItem('vekt.feedView', 'crew'));
  await page.route(/\/api\/me(\?.*)?$/, (r) => json(r, { ...ME, showName: true, privateAccount: false }));
  await page.route('**/api/me/checklist', (r) => json(r, { show: false, done: { notifications: false, follow: false, climb: false, invite: false } }));
  await page.route('**/api/me/inbox?*', (r) => json(r, { items: [], unread: 0 }));
  await page.route('**/api/crews/mine*', (r) => json(r, { error: 'not_in_crew' }, 404));
  await page.route('**/api/feed?*', (r) => {
    const view = new URL(r.request().url()).searchParams.get('view') ?? 'following';
    json(r, body(view === 'gym' ? [card('u8:sst:g', SAM, 5, 'V5'), card('u7:sst:g', LENA, 8, 'V6')] : [card('u7:sst:f', LENA, 8, 'V6')]));
  });
}

const feedShot = (name, url, extra = {}) => ({
  name, url, waitFor: '[data-feed-cards]',
  routes: async (page, { json, ME }) => base(page, json, ME, extra),
});

export const shots = [
  feedShot('feed', '/feed'),
  feedShot('feed-off', '/feed', {}),
  feedShot('crew-link', '/feed?view=crew'),
  feedShot('crew-stored', '/feed', { storedCrew: true }),
];
shots[1].mapFirst = false;
