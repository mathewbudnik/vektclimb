// Node-side stand-in for `cloudflare:workers` so pure Hono and GymRoom tests run under plain Vitest.
export class DurableObject<E = unknown> {
  ctx: unknown;
  env: E;
  constructor(ctx: unknown, env: E) {
    this.ctx = ctx;
    this.env = env;
  }
}
