// Shared set-up for the halftone mock-ups: theme and single-screen switches, and the posed gym map.
// ?theme=dark    dark palette (default light)
// ?screen=NAME   show one phone, filling the window (NAME is the phone's data-screen)
(function () {
  const q = new URLSearchParams(location.search)
  const root = document.documentElement
  root.dataset.theme = q.get('theme') === 'dark' ? 'dark' : 'light'
  const only = q.get('screen')
  if (only) {
    root.classList.add('single')
    document.querySelectorAll('.phone').forEach((p) => { if (p.dataset.screen !== only) p.closest('figure').remove() })
  }

  const NS = 'http://www.w3.org/2000/svg'
  const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e }
  const lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 }
  // Remix Icon "check-line", 24 px box.
  const CHECK = 'M10 15.172l9.192-9.193 1.415 1.414L10 18l-6.364-6.364 1.414-1.414z'
  const rad = (a) => (a * Math.PI) / 180

  function drawMap(wrap) {
    const D = window.D
    const svg = wrap.querySelector('svg.map')
    const W = wrap.clientWidth, H = wrap.clientHeight
    const k = +wrap.dataset.k || 1.7
    const ti = +(wrap.dataset.target || 125)
    const fx = +(wrap.dataset.fx || 0.5), fy = +(wrap.dataset.fy || 0.5)
    const state = wrap.dataset.state || 'idle'
    const sent = new Set((wrap.dataset.sent || '').split(',').filter(Boolean).map(Number))
    if (state === 'sent') sent.add(ti)
    const T = D.climbs[ti]
    const world = el('g', { transform: `translate(${W * fx - T.x * k} ${H * fy - T.y * k}) scale(${k})` }, svg)
    D.walls.map((w, i) => i).sort((a, b) => D.walls[a].b[3] - D.walls[b].b[3]).forEach((i) => {
      const w = D.walls[i], g = el('g', {}, world)
      w.f.forEach(([d, s]) => el('path', { d, class: 'face', style: '--s:' + s }, g))
      el('path', { d: w.c, class: 'cap' }, g)
    })
    const rpx = Math.max(5, Math.min(15, 8.6 * Math.pow(k, 0.8))), r = rpx / k
    D.climbs.forEach((c, i) => {
      const g = el('g', { class: 'chip' + (sent.has(i) ? ' sent' : '') + (i === ti && state !== 'idle' ? ' hot' : ''), transform: `translate(${c.x} ${c.y}) scale(${r})` }, world)
      el('circle', { r: 1.4, class: 'ring' }, g)
      el('circle', { r: 1, class: 'dot', fill: c.h }, g)
      const ink = lum(c.h) > 0.6 ? '#121214' : '#fff'
      if (sent.has(i)) el('path', { d: CHECK, fill: ink, transform: 'translate(-.66 -.66) scale(.055)' }, g)
      else if (rpx >= 10) el('text', { fill: ink }, g).textContent = c.g
    })
    if (state === 'menu') svg.classList.add('dim')
    const menu = wrap.querySelector('.menu')
    if (menu) { menu.style.left = W * fx + 'px'; menu.style.top = H * fy + 'px' }
  }

  // Polar placement for menu parts: data-at="radius,angle" (0 = right, -90 = up).
  document.querySelectorAll('.menu [data-at]').forEach((e) => {
    const [r, a] = e.dataset.at.split(',').map(Number)
    e.style.left = Math.cos(rad(a)) * r + 'px'; e.style.top = Math.sin(rad(a)) * r + 'px'
  })
  // Ring segments: <path data-w="innerRadius,outerRadius,fromAngle,toAngle"> inside the menu's 300 px svg.
  document.querySelectorAll('.menu path[data-w]').forEach((p) => {
    const [r0, r1, a0, a1] = p.dataset.w.split(',').map(Number)
    const pt = (r, a) => (150 + Math.cos(rad(a)) * r).toFixed(1) + ' ' + (150 + Math.sin(rad(a)) * r).toFixed(1)
    p.setAttribute('d', `M${pt(r0, a0)}L${pt(r1, a0)}A${r1} ${r1} 0 0 1 ${pt(r1, a1)}L${pt(r0, a1)}A${r0} ${r0} 0 0 0 ${pt(r0, a0)}Z`)
  })
  document.querySelectorAll('.mapwrap').forEach(drawMap)
})()
