/* Party Asset Lab — renderers. One shape list in, three styles out:
   flat  : fills + thick ink outline + cel-shade crescent (SVG or canvas)
   neon  : dark occluding fills + glowing vivid strokes (SVG or canvas)
   pixel : own point-sampling rasterizer → palette ramps, 1px outlines, hue-shifted shading, ordered-dither alpha
   A "frame" F = { shapes, pal, view:{x,y,w,h}, lw, px, k, flash } */
(function () {
  'use strict';
  const { col, geo: G, INK } = LAB;
  const R = (LAB.render = {});
  const STYLES = (LAB.STYLES = ['flat', 'pixel', 'neon']);
  LAB.STYLE_NAMES = { flat: 'Flat vector + outline', pixel: 'Pixel art', neon: 'Neon line art', lowpoly: 'Low-poly 3D' };
  const SHADE = 'rgba(43,22,85,0.26)';
  const BIG = 'M-99999 -99999H99999V99999H-99999Z';
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  R.BAYER = BAYER;

  const res = (R.res = (c, pal) => (pal && pal[c]) || LAB.PAL[c] || c);
  const f1 = (v) => Math.round(v * 10) / 10;
  function pd(pts, closed = true, dx = 0, dy = 0) {
    let s = '';
    for (let i = 0; i < pts.length; i++) s += (i ? 'L' : 'M') + f1(pts[i][0] + dx) + ' ' + f1(pts[i][1] + dy);
    return closed ? s + 'Z' : s;
  }
  R.pd = pd;
  const bb = (s) => s._bb || (s._bb = G.bbox(s.p || s.l));
  const minDim = (s) => { const b = bb(s); return Math.min(b[2] - b[0], b[3] - b[1]); };
  const hasOutline = (s) => s.ol !== false && !s.gl && !s.hl && !(s.a < 1);
  const hasShade = (s, F, k) => s.sh !== false && !s.gl && !s.hl && !(s.a < 1) && !F.flash && !s.l && minDim(s) > k * 1.25;
  const path2d = (s) => s._p || (s._p = new Path2D(s.l ? pd(s.l, false) : pd(s.p)));
  const shadeK = (F) => (F.k != null ? F.k : F.lw * 1.6);
  const neonTint = (hex) => { const [h, s, l] = col.hsl(hex); return s < 0.14 ? '#0e0d1c' : col.fromHsl(h, s * 0.55, 0.075 + l * 0.03); };
  R.neonTint = neonTint;

  /* ---------------- SVG ---------------- */
  let svgCounter = 0;
  function varTable(F) {
    const vars = new Map(); let n = 0;
    return {
      get(c) { if (!vars.has(c)) { const hex = res(c, F.pal); const name = /^[a-z][a-z0-9]*$/i.test(c) ? c : 'c' + n++; vars.set(c, { name, hex }); } return 'var(--' + vars.get(c).name + ')'; },
      css() { return [...vars.values()].map((v) => `--${v.name}:${v.hex}`).join(';'); },
    };
  }
  R.svg = function (F, style, opt = {}) {
    const v = F.view, size = opt.size || 256, W = size, H = Math.round((size * v.h) / v.w), id = opt.id || 'a' + ++svgCounter;
    const head = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f1(v.x)} ${f1(v.y)} ${f1(v.w)} ${f1(v.h)}" width="${W}" height="${H}">`;
    if (style === 'neon') return svgNeon(F, head, id, opt);
    if (style === 'pixel') return svgPixel(F, head, opt);
    return svgFlat(F, head, id, opt);
  };
  function svgFlat(F, head, id, opt) {
    const vt = varTable(F), lw = F.lw, k = shadeK(F);
    let defs = '', outl = '', body = '';
    F.shapes.forEach((s, i) => {
      const out = hasOutline(s), op = s.a < 1 ? ` opacity="${s.a}"` : '';
      if (s.l) {
        const d = pd(s.l, false);
        if (out) outl += `<path d="${d}" fill="none" stroke-width="${f1(s.w + lw * 2)}"/>`;
        body += `<path d="${d}" fill="none" stroke="${F.flash ? '#fff' : vt.get(s.c)}" stroke-width="${f1(s.w)}" stroke-linecap="round" stroke-linejoin="round"${op}/>`;
        return;
      }
      const d = pd(s.p);
      if (s.hl) { if (!F.flash) body += `<path d="${d}" fill="#fff" opacity=".45"/>`; return; }
      if (out) outl += `<path d="${d}"/>`;
      body += `<path d="${d}" fill="${F.flash ? '#fff' : vt.get(s.c)}"${op}/>`;
      if (hasShade(s, F, k)) { defs += `<clipPath id="${id}k${i}"><path d="${d}"/></clipPath>`; body += `<path class="s" clip-path="url(#${id}k${i})" d="${BIG}${pd(s.p, true, -k * 0.55, -k)}"/>`; }
      if (out && s.il !== false) body += `<path class="i" d="${d}"/>`;
    });
    const css = `svg{${vt.css()};--line:${INK}}.s{fill:#2b1655;fill-opacity:.26;fill-rule:evenodd}.i{fill:none;stroke:var(--line);stroke-width:${f1(lw * 0.55)};stroke-linejoin:round}`;
    const bg = opt.bg ? `<rect x="${f1(F.view.x)}" y="${f1(F.view.y)}" width="${f1(F.view.w)}" height="${f1(F.view.h)}" fill="${opt.bg}"/>` : '';
    return head + `<style>${css}</style>` + (defs ? `<defs>${defs}</defs>` : '') + bg +
      `<g fill="var(--line)" stroke="var(--line)" stroke-width="${f1(lw * 2)}" stroke-linejoin="round" stroke-linecap="round">${outl}</g>` + body + '</svg>';
  }
  function svgNeon(F, head, id, opt) {
    const lw = F.lw * 0.62;
    let body = '';
    for (const s of F.shapes) {
      const hex = res(s.c, F.pal), nc = F.flash ? '#ffffff' : col.neon(hex), op = s.a < 1 ? ` opacity="${s.a}"` : '';
      if (s.l) { body += `<path d="${pd(s.l, false)}" fill="none" stroke="${nc}" stroke-width="${f1(Math.min(s.w, lw * 1.7))}" stroke-linecap="round" stroke-linejoin="round"${op}/>`; continue; }
      const d = pd(s.p);
      if (s.hl) { body += `<path d="${d}" fill="#fff" opacity=".16"/>`; continue; }
      if (s.dk) { body += `<path d="${d}" fill="#000" opacity=".55"/>`; continue; }
      if (s.gl || minDim(s) < lw * 4.5) body += `<path d="${d}" fill="${nc}" fill-opacity="${s.gl ? 0.8 : 1}"${op}/>`;
      else body += `<path d="${d}" fill="${neonTint(hex)}" stroke="${nc}" stroke-width="${f1(lw)}" stroke-linejoin="round"${op}/>`;
    }
    const v = F.view;
    const bg = opt.bg ? `<rect x="${f1(v.x)}" y="${f1(v.y)}" width="${f1(v.w)}" height="${f1(v.h)}" fill="${opt.bg === true ? '#0b0820' : opt.bg}"/>` : '';
    const filt = `<filter id="${id}g" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${f1(lw * 1.8)}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
    return head + `<defs>${filt}</defs>` + bg + `<g filter="url(#${id}g)">${body}</g></svg>`;
  }
  function svgPixel(F, head, opt) { // run-length rects; mostly for completeness — PNG is the better pixel format
    const r = R.raster(F), v = F.view, sx = v.w / r.W, sy = v.h / r.H;
    let body = '';
    for (let y = 0; y < r.H; y++) {
      let x = 0;
      while (x < r.W) {
        const i = (y * r.W + x) * 4; if (!r.data[i + 3]) { x++; continue; }
        const c = col.rgb2hex([r.data[i], r.data[i + 1], r.data[i + 2]]); let x2 = x + 1;
        while (x2 < r.W) { const j = (y * r.W + x2) * 4; if (!r.data[j + 3] || col.rgb2hex([r.data[j], r.data[j + 1], r.data[j + 2]]) !== c) break; x2++; }
        body += `<rect x="${f1(v.x + x * sx)}" y="${f1(v.y + y * sy)}" width="${f1((x2 - x) * sx + 0.05)}" height="${f1(sy + 0.05)}" fill="${c}"/>`; x = x2;
      }
    }
    return head.replace('<svg ', '<svg shape-rendering="crispEdges" ') + body + '</svg>';
  }

  /* ---------------- Canvas ---------------- */
  R.fit = function (view, rect) {
    const s = Math.min(rect.w / view.w, rect.h / view.h);
    return { s, ox: rect.x + (rect.w - view.w * s) / 2 - view.x * s, oy: rect.y + (rect.h - view.h * s) / 2 - view.y * s };
  };
  R.canvas = function (ctx, F, style, rect) {
    if (style === 'pixel') return pixelCanvas(ctx, F, rect);
    const T = R.fit(F.view, rect);
    ctx.save(); ctx.transform(T.s, 0, 0, T.s, T.ox, T.oy);
    if (style === 'neon') cvNeon(ctx, F); else cvFlat(ctx, F);
    ctx.restore();
  };
  function cvFlat(ctx, F) {
    const lw = F.lw, k = shadeK(F);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = ctx.strokeStyle = INK;
    for (const s of F.shapes) {
      if (!hasOutline(s)) continue;
      const p = path2d(s);
      if (s.l) { ctx.lineWidth = s.w + lw * 2; ctx.stroke(p); } else { ctx.lineWidth = lw * 2; ctx.fill(p); ctx.stroke(p); }
    }
    for (const s of F.shapes) {
      const p = path2d(s), hex = F.flash ? '#ffffff' : res(s.c, F.pal);
      ctx.globalAlpha = s.a < 1 ? s.a : 1;
      if (s.l) { ctx.strokeStyle = hex; ctx.lineWidth = s.w; ctx.stroke(p); continue; }
      if (s.hl) { if (!F.flash) { ctx.globalAlpha = 0.45; ctx.fillStyle = '#fff'; ctx.fill(p); } continue; }
      ctx.fillStyle = hex; ctx.fill(p);
      if (hasShade(s, F, k)) { ctx.save(); ctx.clip(p); ctx.fillStyle = SHADE; ctx.fill(new Path2D(BIG + pd(s.p, true, -k * 0.55, -k)), 'evenodd'); ctx.restore(); }
      if (hasOutline(s) && s.il !== false) { ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.55; ctx.stroke(p); }
    }
    ctx.globalAlpha = 1;
  }
  function cvNeon(ctx, F) {
    const lw = F.lw * 0.62;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const items = F.shapes.map((s) => { const hex = res(s.c, F.pal); return { s, p: path2d(s), hex, nc: F.flash ? '#ffffff' : col.neon(hex), solid: !s.l && (s.gl || minDim(s) < lw * 4.5) }; });
    for (const it of items) {
      const s = it.s; ctx.globalAlpha = s.a < 1 ? s.a : 1;
      if (s.hl) { ctx.globalAlpha = 0.16; ctx.fillStyle = '#fff'; ctx.fill(it.p); continue; }
      if (s.dk) { ctx.globalAlpha = 0.55; ctx.fillStyle = '#000'; ctx.fill(it.p); continue; }
      if (s.l) { ctx.strokeStyle = it.nc; ctx.lineWidth = Math.min(s.w, lw * 1.7); ctx.stroke(it.p); }
      else if (it.solid) { ctx.globalAlpha *= s.gl ? 0.85 : 1; ctx.fillStyle = it.nc; ctx.fill(it.p); }
      else { ctx.fillStyle = neonTint(it.hex); ctx.fill(it.p); ctx.strokeStyle = it.nc; ctx.lineWidth = lw; ctx.stroke(it.p); }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const [w, a] of [[lw * 5, 0.07], [lw * 2.6, 0.15]]) {
      for (const it of items) {
        const s = it.s; if (s.hl || s.dk) continue; ctx.globalAlpha = a * (s.a < 1 ? s.a : 1); ctx.strokeStyle = it.nc;
        ctx.lineWidth = s.l ? Math.min(s.w, lw * 1.7) + w : w; ctx.stroke(it.p);
      }
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }

  /* ---------------- Pixel rasterizer ---------------- */
  const rgbCache = {};
  const rgbOf = (hex) => rgbCache[hex] || (rgbCache[hex] = col.hex2rgb(hex));
  R.raster = function (F, opt = {}) {
    const v = F.view, px = opt.px || F.px || 2;
    const W = Math.max(1, Math.round(v.w / px)), H = Math.max(1, Math.round(v.h / px)), sx = v.w / W, sy = v.h / H;
    const k = shadeK(F), kx = k * 0.55, ky = k;
    const S = F.shapes.map((s) => {
      const b = bb(s), hw = s.l ? Math.max(s.w / 2, sx * 0.5) : 0, hex = res(s.c, F.pal);
      return { s, x0: b[0] - hw, y0: b[1] - hw, x1: b[2] + hw, y1: b[3] + hw, hw, a: s.a < 1 ? s.a : 1, ramp: col.ramp(hex), hex,
        out: hasOutline(s), inl: hasOutline(s) && s.il !== false, shade: hasShade(s, F, Math.max(k, sx * 2.2)), big: minDim(s) > sx * 7 };
    });
    const inside = (q, x, y) => (q.s.l ? G.distPolyline(q.s.l, x, y) <= q.hw : x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1 && G.inPoly(q.s.p, x, y));
    const N = S.length, idx = new Int16Array(W * H).fill(-1), hlm = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) {
      const y = v.y + (j + 0.5) * sy;
      for (let i = 0; i < W; i++) {
        const x = v.x + (i + 0.5) * sx;
        for (let n = N - 1; n >= 0; n--) {
          const q = S[n];
          if (x < q.x0 || x > q.x1 || y < q.y0 || y > q.y1) continue;
          if (q.a < 1 && BAYER[(j & 3) * 4 + (i & 3)] >= q.a) continue;
          if (inside(q, x, y)) { if (q.s.hl) { hlm[j * W + i] = 1; continue; } idx[j * W + i] = n; break; }
        }
      }
    }
    const data = new Uint8ClampedArray(W * H * 4), ink = rgbOf(INK);
    const put = (p, c) => { data[p * 4] = c[0]; data[p * 4 + 1] = c[1]; data[p * 4 + 2] = c[2]; data[p * 4 + 3] = 255; };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const p = j * W + i, n = idx[p];
      if (n < 0) {
        let o = false;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue; const m = idx[jj * W + ii]; if (m >= 0 && S[m].out) { o = true; break; } }
        if (o && !opt.noOutline) put(p, ink);
        continue;
      }
      const q = S[n];
      let inner = false;
      if (!opt.noOutline) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue; const m = idx[jj * W + ii]; if (m > n && S[m].inl) { inner = true; break; } }
      if (inner) { put(p, ink); continue; }
      const x = v.x + (i + 0.5) * sx, y = v.y + (j + 0.5) * sy;
      let c;
      if (F.flash) c = '#ffffff';
      else if (q.s.l) c = q.hex;
      else if (q.s.gl) c = q.ramp[3];
      else if (q.shade && !inside(q, x + kx, y + ky)) c = q.ramp[1];
      else if (q.shade && q.big && !inside(q, x - sx * 1.01, y - sy * 1.01)) c = q.ramp[3];
      else c = q.hex;
      if (hlm[p] && !F.flash && !q.s.l && !q.s.gl) c = q.ramp[4];
      put(p, rgbOf(c));
    }
    return { W, H, data, idx };
  };
  let sharedOC = null;
  R.rasterCanvas = function (F, opt) {
    const r = R.raster(F, opt), c = document.createElement('canvas');
    c.width = r.W; c.height = r.H; c.getContext('2d').putImageData(new ImageData(r.data, r.W, r.H), 0, 0);
    return c;
  };
  function pixelCanvas(ctx, F, rect) {
    const r = R.raster(F);
    if (!sharedOC) sharedOC = document.createElement('canvas');
    sharedOC.width = r.W; sharedOC.height = r.H;
    sharedOC.getContext('2d').putImageData(new ImageData(r.data, r.W, r.H), 0, 0);
    const m = ctx.getTransform(), dev = Math.abs(m.a) || 1; // integer scale in device pixels → crisp
    let s = Math.min(rect.w / r.W, rect.h / r.H) * dev; s = s >= 1 ? Math.floor(s) / dev : s / dev;
    const w = r.W * s, h = r.H * s;
    ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sharedOC, Math.round((rect.x + (rect.w - w) / 2) * dev) / dev, Math.round((rect.y + (rect.h - h) / 2) * dev) / dev, w, h);
    ctx.restore();
  }

  /* Draw a frame into a fresh canvas (used for thumbnails and exports) */
  R.toCanvas = function (F, style, w, h, opt = {}) {
    const c = opt.canvas || document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (opt.bg) { ctx.fillStyle = opt.bg; ctx.fillRect(0, 0, w, h); }
    R.canvas(ctx, F, style, { x: 0, y: 0, w, h });
    return c;
  };
  R.hasOutline = hasOutline;
  R.STYLE_BG = { flat: '#f3efe6', pixel: '#cfe3d6', neon: '#0b0820' };
})();
