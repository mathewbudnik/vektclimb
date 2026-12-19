// The bending itself: a WebGL2 shader that redraws the row inside the lens. Why WebGL: backdrop-filter distortion is
// Chromium only, and an SVG displacement filter on our own copy comes out misplaced and jagged in WebKit.
// One canvas and one context for the whole page; it moves to whichever row is being touched.

/** Room round the row for the part of the lens that pokes out (px). */
export const M = 18;
/** The outline: a superellipse. 2 is an ellipse; a little more flattens the top and bottom. */
export const N = 2.35;

export type Lens = {
  /** Centre and half size, px from the row's top left. */
  x: number; y: number; hw: number; hh: number;
  /** 0 flat and plain, 1 fully lifted. */
  lift: number;
  /** -1 to 1: speed and direction. The trailing side runs long, the leading side blunt. */
  v: number;
  /** The up to 8 items nearest the lens: [centre now, centre in the texture, half width], px. */
  items: [number, number, number][];
};

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D row; uniform vec2 size; uniform float px; uniform vec2 c, h; uniform float lift, vel, mag, radius;
// Items near the lens that have eased aside: where each is now, where the texture has it, half its width.
uniform vec3 items[8];
out vec4 o;
const float N = ${N.toFixed(3)}; const float M = ${M.toFixed(1)};
float bar(vec2 p){ vec2 q = abs(p - size*.5) - size*.5 + radius; return length(max(q,0.)) + min(max(q.x,q.y),0.) - radius; }
vec4 at(vec2 p){
  for (int i = 0; i < 8; i++) if (abs(p.x - items[i].x) < items[i].z) return texture(row, (vec2(p.x - items[i].x + items[i].y, p.y) + M) / (size + 2.*M));
  return vec4(0.);
}
void main(){
  vec2 p = vec2(gl_FragCoord.x, (size.y + 2.*M)*px - gl_FragCoord.y)/px - M;
  vec2 e = p - c; vec2 hh = vec2(h.x*(1. - .12*vel*sign(e.x)), h.y);
  vec2 d = e/hh; vec2 ad = abs(d) + 1e-5;
  float r = pow(pow(ad.x,N) + pow(ad.y,N), 1./N);
  vec2 g = sign(d)*pow(ad, vec2(N-1.))/hh;
  float gl = length(g);
  vec2 n = g/gl;
  float inside = (1. - r)/max(gl*pow(r, 1.-N), 1e-4);          // px from the outline
  float cover = clamp(inside*px + .5, 0., 1.);
  if (cover <= 0.) { o = vec4(0.); return; }

  // Flat middle, then a round bezel that samples further and further in, until the content folds back on itself.
  float t = clamp((r - .64)/.36, 0., 1.);
  float f = (1. - sqrt(1. - t*t*.985))*lift;
  vec2 s = c + e/mag;
  // Mostly sideways: up and down, the bar's own edge is what bends (below).
  vec2 A = n*vec2(.9, .5)*hh.y*f;
  vec4 col = at(s - A);
  float a1 = at(s - A*1.11).a, a2 = at(s - A*1.24).a;
  // Green and blue bend a little further, so they spill past the edge of what is bent. Nothing bent, no colour.
  float bent = smoothstep(.0, .12, f);
  float gr = max(0., a1 - col.a)*bent, bl = max(0., a2 - max(a1, col.a))*bent;
  col += vec4(gr*vec3(.02,.66,.46) + bl*vec3(.10,.26,.98), max(gr, bl));
  // Nearly all the light leaves at the very edge.
  col *= mix(1., .55, smoothstep(.72, 1., t)*lift);

  // The bar's own top and bottom edge, bent inward: the dark sliver at the lens's top and bottom. Not at the sides, so
  // where the lens hangs past the bar's end it stays as clear as the map.
  float u = clamp((r - .58)/.42, 0., 1.);
  vec2 push = n*u*u*hh.y*.52*lift; push.y *= smoothstep(.72, .97, abs(n.y));
  float sd = bar(p + push);
  vec3 sds = vec3(sd, bar(p + push*1.07), bar(p + push*1.15));
  float out_ = clamp(sd*px + .5, 0., 1.);
  vec4 dark = vec4(.025,.025,.03,1.)*out_*.30*smoothstep(.6, .95, abs(n.y))*lift;
  vec3 line = clamp(1.1 - abs(sds + .5)*1.0, 0., 1.)*mix(.13, .34, u*lift);
  vec4 under = dark*(1. - max(line.r, max(line.g, line.b))) + vec4(line, max(line.r, max(line.g, line.b)));
  col *= 1. - out_*smoothstep(.0, .5, lift);
  vec4 res = col + under*(1. - col.a);

  // The outline: a thin dark hairline, and a breath of light just inside it so the shape reads on a dark bar.
  float hair = clamp(1.15 - abs(inside - .5), 0., 1.)*.42*lift;
  res = vec4(0.,0.,0.,1.)*hair + res*(1. - hair);
  float lit = clamp(1. - abs(inside - 1.7), 0., 1.)*(.07 + .07*abs(n.y))*lift;
  res = vec4(lit) + res*(1. - lit);
  o = res*cover;
}`;
const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1., 0., 1.); }`;

type Gl = { canvas: HTMLCanvasElement; gl: WebGL2RenderingContext; u: (n: string) => WebGLUniformLocation | null };
let shared: Gl | null | undefined;

function make(): Gl | null {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('data-lens-canvas', '');
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const prog = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader');
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  // A lost context (the phone took the memory back): build a new one on the next touch.
  canvas.addEventListener('webglcontextlost', () => (shared = undefined));
  return { canvas, gl, u: (n) => gl.getUniformLocation(prog, n) };
}

/** Puts the canvas in `host` (a positioned box of w by h) and loads what it bends. Null: no WebGL, use the plain highlight. */
export function bendIn(host: HTMLElement, w: number, h: number, radius: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  if (shared === undefined) shared = make();
  if (!shared) return null;
  const { canvas, gl, u } = shared;
  const px = Math.min(3, devicePixelRatio || 1);
  const [cw, ch] = [Math.round((w + 2 * M) * px), Math.round((h + 2 * M) * px)];
  if (canvas.width !== cw || canvas.height !== ch) [canvas.width, canvas.height] = [cw, ch];
  Object.assign(canvas.style, { position: 'absolute', left: `${-M}px`, top: `${-M}px`, width: `${w + 2 * M}px`, height: `${h + 2 * M}px`, pointerEvents: 'none', zIndex: '3' });
  if (canvas.parentElement !== host) host.append(canvas);
  gl.viewport(0, 0, cw, ch);
  const load = () => {
    // A touch finer than the screen, since the lens enlarges it.
    const t = document.createElement('canvas');
    const k = px * 1.25;
    [t.width, t.height] = [Math.round((w + 2 * M) * k), Math.round((h + 2 * M) * k)];
    const ctx = t.getContext('2d')!;
    ctx.scale(t.width / (w + 2 * M), t.height / (h + 2 * M));
    ctx.translate(M, M);
    paint(ctx);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t);
  };
  load();
  const loc = Object.fromEntries(['size', 'px', 'c', 'h', 'lift', 'vel', 'mag', 'radius', 'items'].map((n) => [n, u(n)]));
  return {
    load,
    /** False once another row has taken the canvas. */
    mine: () => canvas.parentElement === host,
    draw(l: Lens, mag: number) {
      gl.uniform2f(loc.size!, w, h);
      gl.uniform1f(loc.px!, px);
      gl.uniform2f(loc.c!, l.x, l.y);
      gl.uniform2f(loc.h!, l.hw, l.hh);
      gl.uniform1f(loc.lift!, l.lift);
      gl.uniform1f(loc.vel!, l.v);
      gl.uniform1f(loc.mag!, mag);
      gl.uniform1f(loc.radius!, radius);
      const it = new Float32Array(24).fill(-1e4);
      l.items.forEach((v, i) => it.set(v, i * 3));
      gl.uniform3fv(loc.items!, it);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    drop() {
      if (canvas.parentElement === host) canvas.remove();
    },
  };
}
export type Bend = NonNullable<ReturnType<typeof bendIn>>;

/** The row minus the lens, as a clip-path: what the shader redraws is cut out of the row under it. */
export function holeClip(l: Lens, w: number, h: number) {
  const pts: string[] = [];
  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * 2 * Math.PI;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const x = Math.sign(c) * Math.abs(c) ** (2 / N) * l.hw * (1 - 0.12 * l.v * Math.sign(c));
    const y = Math.sign(s) * Math.abs(s) ** (2 / N) * l.hh;
    pts.push(`${(l.x + x).toFixed(2)} ${(l.y + y).toFixed(2)}`);
  }
  return `path(evenodd, 'M-40 -40H${w + 40}V${h + 40}H-40ZM${pts.join('L')}Z')`;
}
