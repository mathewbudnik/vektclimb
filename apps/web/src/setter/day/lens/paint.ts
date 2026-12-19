// Paints a piece of our own DOM into a 2D canvas, so the lens can bend it: text, solid backgrounds with round corners,
// borders, inset rings, inline SVG paths and <img>. Gradients become the average of their colours. Text and
// currentColor icons take `accent` (the item under the lens turns the accent colour); anything inside [data-keep] keeps its own.

const TOKEN = /(?:rgba?|hsla?|hwb|oklab|oklch|lab|lch|color)\([^()]*\)/g;
const seen = new Map<string, number[]>();
let dot: CanvasRenderingContext2D | undefined;
/** Any CSS colour (oklab, color(), hex...) as [r, g, b, a]: painted on one pixel and read back. */
const parts = (c: string): number[] => {
  let v = seen.get(c);
  if (!v) {
    dot ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
    dot.clearRect(0, 0, 1, 1);
    dot.fillStyle = c;
    dot.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = dot.getImageData(0, 0, 1, 1).data;
    seen.set(c, (v = [r!, g!, b!, a! / 255]));
  }
  return v;
};
const rgba = (c: string, alpha: number) => {
  const [r, g, b, a] = parts(c);
  return `rgb(${r} ${g} ${b} / ${a! * alpha})`;
};

const names = (stack: string) => stack.split(',').map((f) => f.trim().replace(/^["']|["']$/g, ''));
const tabular = new Map<string, FontFace[]>();
/** Canvas cannot ask for tabular figures, so load a copy of the row's own web font with them switched on. */
export function readyFonts(root: HTMLElement) {
  const rules = [...document.styleSheets].flatMap((sheet) => {
    try {
      return [...sheet.cssRules].filter((r) => r instanceof CSSFontFaceRule).map((r) => ({ css: r.style, family: names(r.style.getPropertyValue('font-family'))[0]!, base: sheet.href ?? document.baseURI }));
    } catch {
      return []; // another site's stylesheet
    }
  });
  for (const el of root.querySelectorAll<HTMLElement>('*')) {
    const cs = getComputedStyle(el);
    if (!cs.fontVariantNumeric.includes('tabular-nums')) continue;
    const family = names(cs.fontFamily).find((n) => rules.some((r) => r.family === n));
    if (!family || tabular.has(family)) continue;
    tabular.set(
      family,
      rules.filter((r) => r.family === family).map(({ css, base }) => {
        const get = (k: string) => css.getPropertyValue(k) || 'normal';
        const src = get('src').replace(/url\((["']?)(?!["']?(?:data|blob):)([^"')]+)\1\)/g, (_, _q, u) => `url("${new URL(u, base)}")`);
        const f = new FontFace(`${family} tnum`, src, { weight: get('font-weight'), style: get('font-style'), featureSettings: '"tnum"' });
        document.fonts.add(f);
        f.load().catch(() => {});
        return f;
      }),
    );
  }
}

export function paintDom(root: HTMLElement, ctx: CanvasRenderingContext2D, accent: string | null) {
  const o = root.getBoundingClientRect();
  // Undo any scale on an ancestor (a row that is still animating in).
  const k = root.offsetWidth / (o.width || 1);
  const box = (r: DOMRect) => [(r.left - o.left) * k, (r.top - o.top) * k, r.width * k, r.height * k] as const;

  const text = (n: Text, cs: CSSStyleDeclaration, alpha: number, keep: boolean) => {
    const s = n.data.trim();
    if (!s) return;
    const range = document.createRange();
    range.selectNodeContents(n);
    const [x, y, w, h] = box(range.getBoundingClientRect());
    const tn = cs.fontVariantNumeric.includes('tabular-nums') && names(cs.fontFamily).find((n) => tabular.get(n)?.some((f) => f.status === 'loaded'));
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${tn ? `"${tn} tnum", ` : ''}${cs.fontFamily}`;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = rgba(accent && !keep ? accent : cs.color, alpha);
    const m = ctx.measureText(s);
    const base = y + (h - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
    ctx.save();
    ctx.translate(x, base);
    // Tabular figures and letter spacing: fit the width the page gave it.
    ctx.scale(w / (m.width || 1), 1);
    ctx.fillText(s, 0, 0);
    ctx.restore();
  };

  const svg = (el: SVGSVGElement, cs: CSSStyleDeclaration, alpha: number, keep: boolean) => {
    const [x, y, w, h] = box(el.getBoundingClientRect());
    const vb = el.viewBox.baseVal;
    ctx.save();
    ctx.translate(x, y);
    if (vb?.width) ctx.scale(w / vb.width, h / vb.height), ctx.translate(-vb.x, -vb.y);
    for (const p of el.querySelectorAll('path')) {
      const ps = getComputedStyle(p);
      if (ps.fill === 'none') continue;
      const own = ps.fill !== cs.color;
      ctx.fillStyle = rgba(accent && !keep && !own ? accent : ps.fill, alpha * Number(ps.opacity));
      ctx.fill(new Path2D(p.getAttribute('d') ?? ''), ps.fillRule as CanvasFillRule);
    }
    ctx.restore();
  };

  const walk = (el: Element, alpha: number, keep: boolean) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const a = alpha * Number(cs.opacity);
    const kp = keep || (el as HTMLElement).dataset?.keep !== undefined;
    if (el instanceof SVGSVGElement) return svg(el, cs, a, kp);
    const [x, y, w, h] = box(el.getBoundingClientRect());
    if (el instanceof HTMLImageElement) return void ((ctx.globalAlpha = a), ctx.drawImage(el, x, y, w, h), (ctx.globalAlpha = 1));
    const r = cs.borderRadius.endsWith('%') ? (parseFloat(cs.borderRadius) / 100) * Math.min(w, h) : parseFloat(cs.borderRadius) || 0;
    const shape = (inset: number) => {
      ctx.beginPath();
      ctx.roundRect(x + inset, y + inset, w - 2 * inset, h - 2 * inset, Math.max(0, Math.min(r, w / 2, h / 2) - inset));
    };
    const stops = (cs.backgroundImage.match(TOKEN) ?? []).map(parts);
    const fill = stops.length ? `rgb(${[0, 1, 2].map((i) => stops.reduce((s, c) => s + c[i]!, 0) / stops.length).join(' ')} / ${stops.reduce((s, c) => s + c[3]!, 0) / stops.length})` : cs.backgroundColor;
    if (parts(fill)[3]! > 0) shape(0), (ctx.fillStyle = rgba(fill, a)), ctx.fill();
    const ring = cs.boxShadow.match(/([a-z]+\([^()]*\)) 0px 0px 0px ([\d.]+)px inset/);
    const bw = parseFloat(cs.borderTopWidth) || (ring ? Number(ring[2]) : 0);
    if (bw) shape(bw / 2), (ctx.lineWidth = bw), (ctx.strokeStyle = rgba(ring && !parseFloat(cs.borderTopWidth) ? ring[1]! : cs.borderTopColor, a)), ctx.stroke();
    for (const c of el.childNodes) c instanceof Text ? text(c, cs, a, kp) : c instanceof Element && walk(c, a, kp);
  };
  walk(root, 1, false);
}
