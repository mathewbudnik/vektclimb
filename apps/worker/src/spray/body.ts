// S1: the raw bytes of an upload, read as a stream and stopped at the cap whatever Content-Length says (a byte version of K24's `readBody`).
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { Env } from '../index';

type C = Context<{ Bindings: Env }>;

const refuse = (c: C, status: 400 | 413, body: Record<string, unknown>): never => {
  throw new HTTPException(status, { res: c.json(body, status, { 'Cache-Control': 'private, no-store' }) });
};

/** The request body as bytes. 413 `too_large` over `max` (before reading when the length is declared), 400 `empty` for no bytes. */
export async function readImageBody(c: C, max: number): Promise<Uint8Array> {
  if (Number(c.req.header('content-length')) > max) refuse(c, 413, { error: 'too_large', max });
  const reader = c.req.raw.body?.getReader();
  const bytes = new Uint8Array(max);
  let total = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    if (total + value.byteLength > max) {
      await reader.cancel();
      refuse(c, 413, { error: 'too_large', max });
    }
    bytes.set(value, total);
    total += value.byteLength;
  }
  if (total === 0) refuse(c, 400, { error: 'empty' });
  return bytes.subarray(0, total);
}
