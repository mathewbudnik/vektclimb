// Seed and helpers for the setter app's route tests: SST with two walls, sign-in by preview login, staff rows.
import { app } from '../src/index';
import { fixture, type Fixture } from './sets-fixture';

export const ORIGIN = 'http://localhost';
export const OWNER = 'owner';

// Tests read many response shapes; `json()` is loosely typed here so each test can assert on it directly.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Res = Omit<Response, 'json'> & { json: () => Promise<any> };

export type SetterFixture = Fixture & {
  call: (method: string, path: string, body?: unknown, cookie?: string) => Promise<Res>;
  /** Sign in as a fresh account named `name`; its email is whatever the preview login gave it. */
  signIn: (name: string) => Promise<{ cookie: string; email: string; id: string }>;
  addStaff: (email: string, role: 'admin' | 'setter', gym?: string) => void;
};

export function setterFixture(): SetterFixture {
  const f = fixture();
  let ip = 0;
  const call = async (method: string, path: string, body?: unknown, cookie?: string): Promise<Res> =>
    app.request(
      `${ORIGIN}${path}`,
      {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.9.0.${++ip % 250}`, ...(cookie ? { cookie } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      },
      f.env,
    );
  const signIn = async (name: string) => {
    const res = await app.request(
      `${ORIGIN}/api/auth/preview`,
      {
        method: 'POST',
        headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.9.1.${++ip % 250}` },
        body: JSON.stringify({ key: 'a'.repeat(32), name }),
      },
      f.env,
    );
    if (!res.ok) throw new Error(`preview login failed: ${res.status}`);
    const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const u = f.db.prepare('select id, email from user where name = ?').get(name) as { id: string; email: string };
    return { cookie, email: u.email, id: u.id };
  };
  const addStaff = (email: string, role: 'admin' | 'setter', gym = 'sst'): void =>
    void f.db
      .prepare('insert into setter_staff (id, gym_id, email, name, role, added_at) values (?, ?, ?, ?, ?, 0)')
      .run(crypto.randomUUID(), gym, email.toLowerCase(), email.split('@')[0]!, role);
  return Object.assign(f, { call, signIn, addStaff });
}

/** The day's rev as this account reads it: a plan save (PUT /day) carries it. */
export const dayRev = async (f: SetterFixture, gym: string, date: string, cookie: string): Promise<string> =>
  (await (await f.call('GET', `/api/setter/gyms/${gym}/day/${date}`, undefined, cookie)).json()).rev;

/** Signs in an account and puts its email on OWNER_EMAILS. */
export async function owner(f: SetterFixture) {
  const s = await f.signIn(OWNER);
  f.env.OWNER_EMAILS = s.email;
  return s;
}
