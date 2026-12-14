'use strict';
// Propuestas de estilo para el sprite de Zenith. Uso: node build.js
// Cada propuesta: <nombre>.png (1x, transparente) y <nombre>_preview.png (ampliado con fondo). Más comparativa.png.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const OUT = __dirname;
const SRC = path.join(__dirname, '..', '..', 'Assets', 'Sprites', 'Entities', 'Zenith_Original.png');

// ---------------------------------------------------------------- PNG io
function readPNG(f) {
  const b = fs.readFileSync(f); let p = 8, w, h, ct, idat = [], plte, trns;
  while (p < b.length) {
    const l = b.readUInt32BE(p), t = b.toString('ascii', p + 4, p + 8), d = b.slice(p + 8, p + 8 + l);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; }
    if (t === 'PLTE') plte = d; if (t === 'tRNS') trns = d; if (t === 'IDAT') idat.push(d);
    p += 12 + l;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), bpp = { 6: 4, 2: 3, 0: 1, 4: 2, 3: 1 }[ct], st = w * bpp, out = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(st);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (st + 1)], line = Buffer.from(raw.slice(y * (st + 1) + 1, (y + 1) * (st + 1)));
    for (let i = 0; i < st; i++) {
      const a = i >= bpp ? line[i - bpp] : 0, up = prev[i], c = i >= bpp ? prev[i - bpp] : 0; let v = line[i];
      if (ft === 1) v += a; else if (ft === 2) v += up; else if (ft === 3) v += (a + up) >> 1;
      else if (ft === 4) { const pp = a + up - c, pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - c); v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? up : c); }
      line[i] = v & 255;
    }
    for (let x = 0; x < w; x++) {
      let r, g, bb, al = 255;
      if (ct === 6) [r, g, bb, al] = line.slice(x * 4, x * 4 + 4);
      else if (ct === 2) [r, g, bb] = line.slice(x * 3, x * 3 + 3);
      else if (ct === 3) { const i = line[x]; r = plte[i * 3]; g = plte[i * 3 + 1]; bb = plte[i * 3 + 2]; al = trns && i < trns.length ? trns[i] : 255; }
      else if (ct === 0) r = g = bb = line[x]; else { r = g = bb = line[x * 2]; al = line[x * 2 + 1]; }
      out.set([r, g, bb, al], (y * w + x) * 4);
    }
    prev = line;
  }
  return { w, h, d: out };
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type, 'ascii'), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, c]); }
function writePNG(file, img) {
  const { w, h, d } = img, raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(d.buffer, d.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

// ---------------------------------------------------------------- color
const hexRGB = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const toHex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mixHex = (a, b, t) => { const A = hexRGB(a), B = hexRGB(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
// rampas: [contorno, sombra, base, luz]
const RAMPS = {
  hair: ['#5e2232', '#b24f63', '#e2705f', '#f7a08a'],
  hairD: ['#4a1a28', '#8f3a4f', '#b9505d', '#d0646a'],
  skin: ['#8a4a45', '#e8b296', '#ffdfc0', '#fff1e0'],
  teal: ['#16294a', '#2f5878', '#4f8fae', '#7cc3d4'],
  white: ['#3f3b4c', '#aaa2bd', '#dedaea', '#ffffff'],
  navy: ['#090d18', '#141b2c', '#233049', '#3a4c74'],
  tie: ['#0f1c33', '#1f3a5e', '#2d5a8a', '#4c82b8'],
  red: ['#3c1628', '#8e2a3c', '#c8414a', '#ef7d70'],
  sole: ['#3f3b4c', '#bdb6cc', '#ebe7f2', '#ffffff'],
  band: ['#5e4c72', '#bba8d6', '#eed6ff', '#ffffff'],
  wood: ['#40302a', '#946651', '#c09470', '#e4c79c'],
  grip: ['#120c10', '#2a2026', '#3e3238', '#5a4c52'],
};

// ---------------------------------------------------------------- lienzo por materiales
const LIGHT = [-0.55, -0.83];
const shadeN = (nx, ny, bias = 0) => { const v = nx * LIGHT[0] + ny * LIGHT[1] + bias; return v > 0.42 ? 3 : v > -0.3 ? 2 : 1; };
class Cv {
  constructor(w, h) { this.w = w; this.h = h; this.mat = new Array(w * h).fill(null); this.sh = new Int8Array(w * h); this.pid = new Int32Array(w * h).fill(-1); this.parts = []; this.cur = -1; }
  part(name, line = true) { this.parts.push({ name, line }); this.cur = this.parts.length - 1; }
  set(x, y, mat, sh) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = y * this.w + x; this.mat[i] = mat; this.sh[i] = sh; this.pid[i] = this.cur; }
  at(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.mat[y * this.w + x]; }
  ellipse(cx, cy, rx, ry, mat, o = {}) {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1 || (o.clip && !o.clip(x, y))) continue;
      this.set(x, y, mat, o.shade != null ? o.shade : shadeN(dx, dy, o.bias || 0));
    }
  }
  capsule(ax, ay, bx, by, ra, rb, mat, o = {}) {
    const m = Math.max(ra, rb) + 1, vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy;
    for (let y = Math.floor(Math.min(ay, by) - m); y <= Math.ceil(Math.max(ay, by) + m); y++) for (let x = Math.floor(Math.min(ax, bx) - m); x <= Math.ceil(Math.max(ax, bx) + m); x++) {
      const px = x + 0.5, py = y + 0.5, t = L2 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / L2)) : 0;
      const r = ra + (rb - ra) * t, dx = px - (ax + vx * t), dy = py - (ay + vy * t), d = Math.hypot(dx, dy);
      if (d > r) continue;
      let nx = dx / r, ny = dy / r;
      if (o.perp && L2) { const l = Math.sqrt(L2), qx = -vy / l, qy = vx / l, sp = (dx * qx + dy * qy) / r; nx = qx * sp; ny = qy * sp; }
      this.set(x, y, mat, o.shade != null ? o.shade : shadeN(nx, ny, o.bias || 0));
    }
  }
  chain(pts, radii, mat, o = {}) { o = Object.assign({ perp: true }, o); for (let i = 0; i < pts.length - 1; i++) this.capsule(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], radii[i], radii[i + 1], mat, o); }
  poly(pts, mat, o = {}) {
    const ys = pts.map(p => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const py = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
        if ((y1 <= py && y2 > py) || (y2 <= py && y1 > py)) xs.push(x1 + (py - y1) * (x2 - x1) / (y2 - y1));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xl = xs[k], xr = xs[k + 1];
        for (let x = Math.ceil(xl - 0.5); x + 0.5 <= xr; x++) this.set(x, y, mat, o.shadeFn ? o.shadeFn(x, y, xl, xr) : (o.shade != null ? o.shade : 2));
      }
    }
  }
}
function catmull(pts, n) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(c => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]); return out;
}
const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const rowShade = (lit = 0.22, dark = 0.72) => (x, y, xl, xr) => { const f = (x + 0.5 - xl) / Math.max(1, xr - xl); return f < lit ? 3 : f > dark ? 1 : 2; };

// ---------------------------------------------------------------- Zenith (misma pose: bate al hombro, mano en la cadera)
function drawZenith(cv, s, gx, gy) {
  const u = s.height / s.heads, top = gy - s.height;
  const hrx = u * 0.5 * s.headAspect, hry = u * 0.5, hcx = gx, hcy = top + hry, chin = top + 2 * hry;
  const tdx = -s.turn * hrx * 0.32, tdxB = tdx * 0.5;
  const shY = chin + u * s.neck - u * 0.03, B = gy - shY;
  const waistY = shY + B * s.torso, hipY = shY + B * (s.torso + 0.07), skirtY = shY + B * s.skirt;
  const kneeY = hipY + (gy - hipY) * 0.5, ankleY = gy - Math.max(2, u * s.shoe * 0.75);
  const SH = u * s.shoulder, WA = u * s.waist, HI = u * s.hip, SK = u * s.skirtW, th = u * s.thigh, ar = u * s.arm;

  // coletas (detrás de todo)
  for (const sg of [-1, 1]) {
    const ax = hcx + sg * hrx * 0.8, ay = hcy - hry * 0.45, endY = top + s.height * s.tailEnd;
    const pts = catmull([[ax, ay], [ax + sg * u * 0.3, ay - u * 0.1], [hcx + sg * (hrx + u * 0.4), hcy + hry * 0.25],
      [hcx + sg * (hrx + u * 0.47), (hcy + endY) / 2 + u * 0.1], [hcx + sg * (hrx + u * 0.33), endY]], 12);
    const rad = pts.map((_, i) => { const f = i / (pts.length - 1); return Math.max(0.6, u * s.tailR * (f < 0.18 ? 0.5 + 2.8 * f : 1 - 0.82 * Math.pow((f - 0.18) / 0.82, 1.2))); });
    cv.part('tail' + sg); cv.chain(pts, rad, 'hair');
    if (s.strands) for (const off of s.strands) {
      const sp = pts.slice(5, -3).map((p, i) => { const k = i + 5, q = pts[Math.min(k + 1, pts.length - 1)], pr = pts[k - 1], nx = -(q[1] - pr[1]), ny = q[0] - pr[0], l = Math.hypot(nx, ny) || 1; return [p[0] + nx / l * rad[k] * off, p[1] + ny / l * rad[k] * off]; });
      for (let i = 0; i < sp.length - 1; i++) cv.capsule(sp[i][0], sp[i][1], sp[i + 1][0], sp[i + 1][1], 0.5, 0.5, 'hair', { shade: off < 0 ? 3 : 1 });
    }
  }
  cv.part('backhair'); cv.ellipse(hcx, hcy - hry * 0.02, hrx * 1.12, hry * 1.1, 'hairD');
  // piernas
  cv.part('legs');
  const st = s.stance || 0;
  const legX = sg => sg > 0 ? [gx + HI * 0.45, gx + HI * (0.52 - 0.45 * st), gx + HI * (0.5 - 0.2 * st), gx + HI * (0.47 + 0.25 * st)]
                            : [gx - HI * 0.45, gx - HI * (0.52 - 0.1 * st), gx - HI * 0.5, gx - HI * 0.47];
  for (const sg of [-1, 1]) {
    const X = legX(sg), calfY = kneeY + (ankleY - kneeY) * 0.35;
    cv.chain([[X[0], hipY], [X[1], kneeY], [X[2], calfY], [X[3], ankleY]], [th, th * 0.68, th * 0.74, th * 0.46], 'skin');
  }
  cv.part('socks');
  for (const sg of [-1, 1]) {
    const X = legX(sg), sy0 = ankleY - u * s.sockH, rTop = th * (s.sockH > 0.5 ? 0.74 : 0.6) + 0.4;
    cv.capsule(X[3], sy0, X[3], ankleY, rTop, th * 0.46 + 0.4, 'white');
    cv.capsule(X[3], sy0, X[3], sy0 + Math.max(1, u * 0.04), rTop + 0.3, rTop + 0.3, 'band', { shade: 2 });
  }
  cv.part('shoes');
  for (const sg of [-1, 1]) {
    const X = legX(sg), sx = X[3] + sg * u * 0.03, sr = u * s.shoe, cy = gy - sr * 0.55;
    cv.ellipse(sx, cy, sr, sr * 0.62, 'red');
    cv.ellipse(sx, cy, sr, sr * 0.62, 'sole', { clip: (x, y) => y + 0.5 > gy - sr * 0.28 });
    cv.ellipse(sx - sg * sr * 0.05, cy - sr * 0.35, sr * 0.32, sr * 0.18, 'white', { shade: 3 });
  }
  // falda
  cv.part('skirt');
  const pleats = s.pleats;
  cv.poly([[gx - HI * 0.98, hipY - u * 0.1], [gx + HI * 0.98, hipY - u * 0.1], [gx + SK, skirtY], [gx - SK, skirtY]], 'navy', {
    shadeFn: (x, y, xl, xr) => { const f = (x + 0.5 - xl) / (xr - xl), k = f * pleats, fr = k - Math.floor(k); return fr < 0.18 && f > 0.05 ? 1 : f < 0.2 ? 3 : f > 0.75 ? 1 : 2; },
  });
  // cuello (por detrás) y cuello del personaje
  cv.part('collarBack'); cv.ellipse(gx + tdxB, shY + u * 0.01, u * 0.2, u * 0.07, 'navy', { shade: 1 });
  cv.part('neck'); cv.capsule(gx + tdxB * 0.6, chin - u * 0.12, gx + tdxB * 0.6, shY + u * 0.06, u * 0.095, u * 0.1, 'skin', { shade: 1 });
  // chaqueta
  cv.part('torso');
  cv.poly([[gx - SH * 0.8, shY], [gx + SH * 0.8, shY], [gx + SH, shY + u * 0.14], [gx + WA, waistY], [gx + HI, hipY + u * 0.02],
    [gx - HI, hipY + u * 0.02], [gx - WA, waistY], [gx - SH, shY + u * 0.14]], 'teal', { shadeFn: rowShade() });
  cv.part('hem');
  const bandH = Math.max(2, u * 0.13);
  cv.poly([[gx - HI * 1.02, hipY - bandH * 0.7], [gx + HI * 1.02, hipY - bandH * 0.7], [gx + HI * 1.04, hipY + bandH * 0.3], [gx - HI * 1.04, hipY + bandH * 0.3]], 'navy', { shadeFn: rowShade(0.15, 0.75) });
  cv.part('hemStripe', false);
  cv.poly([[gx - HI * 1.03, hipY - bandH * 0.15], [gx + HI * 1.03, hipY - bandH * 0.15], [gx + HI * 1.03, hipY - bandH * 0.15 + Math.max(1, u * 0.03)], [gx - HI * 1.03, hipY - bandH * 0.15 + Math.max(1, u * 0.03)]], 'white', { shade: 3 });
  cv.part('shirt', false);
  const sw0 = u * 0.05, sw1 = u * s.shirtW;
  cv.poly([[gx + tdxB - sw0 - 1, shY + u * 0.04], [gx + tdxB + sw0 + 1, shY + u * 0.04], [gx + tdxB + sw1 + 1, hipY + u * 0.1], [gx + tdxB - sw1 - 1, hipY + u * 0.1]], 'teal', { shade: 0 });
  cv.poly([[gx + tdxB - sw0, shY + u * 0.04], [gx + tdxB + sw0, shY + u * 0.04], [gx + tdxB + sw1, hipY + u * 0.1], [gx + tdxB - sw1, hipY + u * 0.1]], 'white', { shadeFn: rowShade(0.3, 0.7) });
  cv.part('collar');
  for (const sg of [-1, 1]) {
    const a = [gx + tdxB + sg * u * 0.2, shY - u * 0.01], b = [gx + tdxB + sg * u * 0.025, shY + u * 0.17], r = Math.max(1, u * 0.05);
    cv.capsule(a[0], a[1], b[0], b[1], r, r * 0.8, 'navy', { shade: 2 });
    if (s.collarStripe) cv.capsule(a[0] + sg * r * 0.45, a[1] + r * 0.2, b[0] + sg * r * 0.45, b[1], 0.5, 0.5, 'white', { shade: 3 });
  }
  // brazo izquierdo (mano en la cadera)
  {
    cv.part('armL');
    const S = [gx + SH * 0.9, shY + u * 0.09], E = [gx + SH + u * s.elbowOut, waistY - u * 0.06], Hh = [gx + HI * 0.95, hipY - u * 0.12];
    const W = lerp2(E, Hh, 0.8), C0 = lerp2(E, Hh, 0.62);
    cv.chain([S, E, W], [ar, ar * 0.96, ar * 0.86], 'white');
    cv.capsule(C0[0], C0[1], W[0], W[1], ar * 0.92, ar * 0.9, 'navy');
    cv.part('handL'); cv.ellipse(Hh[0], Hh[1], u * 0.075, u * 0.068, 'skin');
  }
  // bate
  const Hr = [gx - SH * 0.42 + tdxB, shY + u * 0.13];
  {
    cv.part('bat');
    let dx = -0.78, dy = -0.62; const l = Math.hypot(dx, dy); dx /= l; dy /= l;
    const L = u * s.bat, k = [Hr[0] - dx * u * 0.22, Hr[1] - dy * u * 0.22], P = t => [k[0] + dx * L * t, k[1] + dy * L * t];
    const g1 = P(0.36), w0 = P(0.34), tip = P(1);
    cv.capsule(k[0], k[1], g1[0], g1[1], u * 0.038, u * 0.04, 'grip');
    cv.ellipse(k[0], k[1], u * 0.06, u * 0.06, 'grip');
    cv.capsule(w0[0], w0[1], tip[0], tip[1], u * 0.042, u * s.batR, 'wood');
  }
  // brazo derecho sujetando el bate
  {
    cv.part('armR');
    const S = [gx - SH * 0.9, shY + u * 0.09], E = [gx - SH - u * 0.16, waistY - u * 0.18], W = lerp2(E, Hr, 0.82), C0 = lerp2(E, Hr, 0.64);
    cv.chain([S, E, W], [ar, ar * 0.96, ar * 0.86], 'white');
    cv.capsule(C0[0], C0[1], W[0], W[1], ar * 0.92, ar * 0.9, 'navy');
    cv.part('handR'); cv.ellipse(Hr[0], Hr[1], u * 0.085, u * 0.075, 'skin');
  }
  // cabeza
  cv.part('head');
  cv.ellipse(hcx, hcy, hrx, hry, 'skin', { bias: 0.25 });
  if (s.jaw) cv.poly([[hcx - hrx * 0.97, hcy + hry * 0.05], [hcx + hrx * 0.97, hcy + hry * 0.05], [hcx + hrx * 0.5 + tdx * 0.6, chin - u * 0.07],
    [hcx + tdx * 0.7, chin + u * 0.03], [hcx - hrx * 0.55 + tdx * 0.6, chin - u * 0.07]], 'skin', { shadeFn: rowShade(-1, 0.8) });
  // flequillo, casquete, mechones laterales
  const eyeY = hcy + hry * s.eyeY, eh = hry * 2 * s.eh, ew = hrx * 2 * s.ew, eyeTop = eyeY - eh / 2;
  const hairline = hcy - hry * s.hairline;
  cv.part('frontHair');
  cv.ellipse(hcx, hcy - hry * 0.06, hrx * 1.1, hry * 1.06, 'hair', { clip: (x, y) => y + 0.5 < hairline + 1 });
  const K = s.bangs, x0 = hcx - hrx * 1.08, x1 = hcx + hrx * 1.08;
  const lens = s.bangLens;
  for (let k = 0; k < K; k++) {
    const xa = x0 + (x1 - x0) * k / K - 0.5, xb = x0 + (x1 - x0) * (k + 1) / K + 0.5, mid = (xa + xb) / 2;
    const side = k === 0 || k === K - 1;
    const tipY = side ? chin - u * 0.1 : eyeTop - 1 + lens[(k - 1) % lens.length] * eh;
    const tilt = side ? (k === 0 ? -1 : 1) * u * 0.04 : (mid < hcx + tdx ? -1 : 1) * u * 0.03;
    cv.poly([[xa, hairline - 1], [xb, hairline - 1], [mid + tilt + 0.5, tipY], [mid + tilt - 0.5, tipY]], 'hair', { shadeFn: rowShade(0.25, 0.78) });
  }
  cv.part('ahoge');
  cv.chain([[hcx + hrx * 0.05, top + hry * 0.2], [hcx + hrx * 0.12, top - u * 0.12], [hcx + hrx * 0.4, top - u * 0.22], [hcx + hrx * 0.6, top - u * 0.13]],
    [u * 0.055, u * 0.04, u * 0.028, u * 0.012], 'hair');
  cv.part('ties');
  for (const sg of [-1, 1]) cv.ellipse(hcx + sg * hrx * 0.98, hcy - hry * 0.48, Math.max(1.2, u * 0.075), Math.max(1.5, u * 0.1), 'tie');
  castShadows(cv, Math.max(1, Math.round(u * s.cast)));
  return { u, hcx, hcy, hrx, hry, tdx, eyeY, ew, eh, chin };
}

function castShadows(cv, k) {
  const sh2 = Int8Array.from(cv.sh), CAST = { skin: 1, white: 1, teal: 1, navy: 1, hairD: 1 };
  for (let y = 0; y < cv.h; y++) for (let x = 0; x < cv.w; x++) {
    const i = y * cv.w + x, m = cv.mat[i]; if (!m || !CAST[m]) continue;
    for (let d = 1; d <= k; d++) {
      const X = Math.round(x - d * 0.4), Y = y - d; if (X < 0 || Y < 0) break;
      const j = Y * cv.w + X;
      if (cv.mat[j] && cv.pid[j] > cv.pid[i] && cv.mat[j] !== m && cv.parts[cv.pid[j]].name !== 'handL' && cv.parts[cv.pid[j]].name !== 'handR') { sh2[i] = Math.max(1, Math.min(cv.sh[i], 2) - 1); break; }
    }
  }
  cv.sh = sh2;
}
// ---------------------------------------------------------------- contornos
function finalize(cv, st) {
  const { w, h } = cv, col = new Array(w * h).fill(null);
  for (let i = 0; i < w * h; i++) if (cv.mat[i]) col[i] = RAMPS[cv.mat[i]][cv.sh[i]];
  const out = col.slice(), N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (col[i]) {
      if (!st.inner) continue;
      for (const [dx, dy] of N4) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = Y * w + X; if (!col[j]) continue;
        if (cv.pid[j] > cv.pid[i] && cv.parts[cv.pid[j]].line) {
          const line = RAMPS[cv.mat[j]][0];
          out[i] = st.selout ? mixHex(line, col[i], 0.35) : line; break;
        }
      }
    } else {
      let best = -1, bj = -1, bd = null;
      for (const [dx, dy] of N4) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = Y * w + X; if (col[j] && cv.pid[j] > best) { best = cv.pid[j]; bj = j; bd = [dx, dy]; }
      }
      if (bj >= 0) {
        const R = RAMPS[cv.mat[bj]];
        // sel-out: en el lado iluminado (arriba/izquierda del objeto) el contorno es más claro
        out[i] = st.selout && (bd[0] > 0 || bd[1] > 0) ? mixHex(R[0], R[1], 0.6) : R[0];
      }
    }
  }
  const img = { w, h, d: new Uint8Array(w * h * 4) };
  out.forEach((c, i) => { if (c) { img.d.set(hexRGB(c), i * 4); img.d[i * 4 + 3] = 255; } });
  return img;
}
const pset = (img, x, y, hex, a = 1) => {
  x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const i = (y * img.w + x) * 4, c = hexRGB(hex);
  if (a >= 1 || !img.d[i + 3]) { img.d.set(c, i); img.d[i + 3] = a >= 1 ? 255 : Math.round(a * 255); return; }
  for (let k = 0; k < 3; k++) img.d[i + k] = Math.round(img.d[i + k] + (c[k] - img.d[i + k]) * a);
};
const opaque = (img, x, y) => x >= 0 && y >= 0 && x < img.w && y < img.h && img.d[(y * img.w + x) * 4 + 3] > 0;

// ---------------------------------------------------------------- cara
function drawFace(img, cv, f, s) {
  const EYE = ['#141a33', '#24467a', '#3f84c6', '#8fd2f2'];
  const eyeAt = (cx, cy, ew, eh, o) => {
    const rx = ew / 2, ry = eh / 2;
    const colTop = {};
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy > 1) continue;
      if (colTop[x] == null) colTop[x] = y;
      let c = '#fdf8f4';
      const ix = (x + 0.5 - cx) / (rx * 0.76), iy = (y + 0.5 - (cy + ry * 0.1)) / (ry * 0.98), ii = ix * ix + iy * iy;
      if (ii <= 1) { const t = (y + 0.5 - (cy - ry)) / (2 * ry); c = t < 0.4 ? EYE[1] : t < 0.72 ? EYE[2] : EYE[3]; if (s.irisRing && ii > 0.72) c = EYE[0]; }
      const px = (x + 0.5 - cx) / Math.max(0.8, rx * 0.3), py = (y + 0.5 - (cy + ry * 0.05)) / Math.max(1, ry * 0.42);
      if (px * px + py * py <= 1) c = EYE[0];
      pset(img, x, y, c);
    }
    // pestañas
    const xs = Object.keys(colTop).map(Number).sort((a, b) => a - b);
    for (const x of xs) for (let k = 0; k < s.lash; k++) pset(img, x, colTop[x] - 1 + k, '#2a1416');
    const outer = o > 0 ? xs[xs.length - 1] : xs[0], ty = colTop[outer];
    pset(img, outer + o, ty, '#2a1416'); pset(img, outer + o, ty + 1, '#2a1416');
    if (s.lash > 1) pset(img, outer + 2 * o, ty - 1, '#2a1416');
    // brillos
    const hr = Math.max(0.6, ew * 0.11);
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const a = Math.hypot(x + 0.5 - (cx - o * rx * 0.28), y + 0.5 - (cy - ry * 0.22)); if (a <= hr) pset(img, x, y, '#ffffff');
    }
    pset(img, cx + o * rx * 0.3, cy + ry * 0.38, '#ffffff');
    // línea inferior
    for (let x = Math.round(cx); o > 0 ? x <= cx + rx - 0.5 : x >= cx - rx + 0.5; x += o) pset(img, x, Math.ceil(cy + ry) , '#b06a62');
    // ceja (solo sobre piel)
    const by = cy - ry - Math.max(2, eh * 0.45);
    const n = Math.round(ew * 0.9);
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = cx - o * ew * 0.45 + o * ew * 0.95 * t, y = by + (1 - t) * Math.max(1, eh * 0.15);
      if (cv.at(Math.round(x), Math.round(y)) === 'skin') pset(img, x, y, '#a43a36');
    }
  };
  const sep = f.hrx * s.eyeSep, far = 1 - s.turn * 0.45;
  eyeAt(f.hcx + f.tdx - sep * (1 - s.turn * 0.25), f.eyeY, f.ew * far, f.eh, -1);
  eyeAt(f.hcx + f.tdx + sep, f.eyeY, f.ew, f.eh, 1);
  // rubor
  for (const o of [-1, 1]) {
    const bx = f.hcx + f.tdx + o * (sep + f.ew * 0.1), by = f.eyeY + f.eh * 0.85, brx = Math.max(1.5, f.ew * 0.42), bry = Math.max(1, f.eh * 0.22);
    for (let y = Math.floor(by - bry); y <= by + bry; y++) for (let x = Math.floor(bx - brx); x <= bx + brx; x++) {
      const dx = (x + 0.5 - bx) / brx, dy = (y + 0.5 - by) / bry; if (dx * dx + dy * dy <= 1 && cv.at(x, y) === 'skin') pset(img, x, y, '#f49a92', 0.55);
    }
    if (s.blushLines) for (let k = -1; k <= 1; k++) { pset(img, bx + k * 2 + 1, by - 1, '#e2746e'); pset(img, bx + k * 2, by, '#e2746e'); }
  }
  // nariz
  if (s.nose) pset(img, f.hcx + f.tdx * 1.4, f.eyeY + f.eh * 0.95, '#e0a28a');
  // boca (sonrisa segura, un poco ladeada)
  const mx = f.hcx + f.tdx * 1.2, my = f.hcy + f.hry * s.mouthY, mw = Math.max(2, f.hrx * s.mouthW);
  if (s.openMouth) {
    for (let x = Math.round(mx - mw); x <= mx + mw; x++) {
      const t = (x + 0.5 - mx) / mw, yb = my + (1 - t * t) * mw * 0.75;
      for (let y = Math.round(my); y <= yb; y++) pset(img, x, y, y > yb - 1.2 && Math.abs(t) < 0.5 ? '#e56b6b' : '#8a2236');
    }
  } else {
    for (let x = Math.round(mx - mw); x <= mx + mw; x++) {
      const t = (x + 0.5 - mx) / mw; pset(img, x, my + (1 - t * t) * Math.max(1, mw * 0.35) - t * Math.max(0.6, mw * 0.25), '#7d2e2e');
    }
  }
}

// ---------------------------------------------------------------- post: pegatina, sombras, recorte, escalado
function sticker(img, px = 2) {
  for (let r = 0; r < px; r++) {
    const add = [];
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      if (opaque(img, x, y)) continue;
      let n = false; for (let dy = -1; dy <= 1 && !n; dy++) for (let dx = -1; dx <= 1; dx++) if (opaque(img, x + dx, y + dy)) { n = true; break; }
      if (n) add.push([x, y]);
    }
    add.forEach(([x, y]) => pset(img, x, y, '#ffffff'));
  }
  const sh = [];
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (!opaque(img, x, y) && opaque(img, x, y - 1)) sh.push([x, y]);
  sh.forEach(([x, y]) => pset(img, x, y, '#e2b9c8'));
}
function groundShadow(img, cx, gy, rx, ry, alpha) {
  for (let y = Math.floor(gy - ry); y <= gy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - gy) / ry;
    if (dx * dx + dy * dy <= 1 && !opaque(img, x, y)) { const i = (y * img.w + x) * 4; img.d.set([20, 16, 24], i); img.d[i + 3] = Math.round(alpha * 255); }
  }
}
function crop(img, pad) {
  let x0 = img.w, y0 = img.h, x1 = 0, y1 = 0;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.d[(y * img.w + x) * 4 + 3]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, o = { w, h, d: new Uint8Array(w * h * 4) };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = x + x0, sy = y + y0; if (sx < 0 || sy < 0 || sx >= img.w || sy >= img.h) continue;
    o.d.set(img.d.subarray((sy * img.w + sx) * 4, (sy * img.w + sx) * 4 + 4), (y * w + x) * 4);
  }
  return o;
}
function composite(img, bg, scale, castShadow) {
  const W = img.w * scale, H = img.h * scale, o = { w: W, h: H, d: new Uint8Array(W * H * 4) }, B = hexRGB(bg), S = B.map(v => v * 0.82);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const i = (y * img.w + x) * 4, a = img.d[i + 3] / 255;
    let base = B;
    if (castShadow) { const sx = x - castShadow[0], sy = y - castShadow[1]; if (sx >= 0 && sy >= 0 && sx < img.w && sy < img.h && img.d[(sy * img.w + sx) * 4 + 3] === 255) base = S; }
    const c = base.map((v, k) => v + (img.d[i + k] - v) * a);
    for (let yy = 0; yy < scale; yy++) for (let xx = 0; xx < scale; xx++) { const j = ((y * scale + yy) * W + x * scale + xx) * 4; o.d.set(c.map(Math.round), j); o.d[j + 3] = 255; }
  }
  return o;
}

// ---------------------------------------------------------------- propuestas
const STYLES = [
  {
    name: 'A_chibi_pegatina', height: 58, heads: 2.0, headAspect: 1.12, neck: 0, torso: 0.42, skirt: 0.64, shoulder: 0.34, waist: 0.3, hip: 0.34,
    skirtW: 0.46, thigh: 0.105, arm: 0.1, elbowOut: 0.16, bat: 1.35, batR: 0.085, shirtW: 0.1, tailEnd: 0.72, tailR: 0.16, cast: 0.05, stance: 0, shoe: 0.15, sockH: 0.16, pleats: 4,
    eyeY: 0.2, eyeSep: 0.42, ew: 0.25, eh: 0.3, hairline: 0.12, bangs: 6, bangLens: [0.1, -0.15, 0.25, -0.1], mouthY: 0.6, mouthW: 0.13,
    turn: 0, jaw: false, strands: null, collarStripe: false, lash: 2, irisRing: false, blushLines: false, nose: false, openMouth: true,
    post: { inner: true, selout: false, sticker: true, shadow: null }, bg: '#fbe8ee', scale: 8,
  },
  {
    name: 'B_resolucion_media', height: 92, heads: 3.1, headAspect: 0.98, neck: 0.08, torso: 0.33, skirt: 0.52, shoulder: 0.42, waist: 0.32, hip: 0.4,
    skirtW: 0.56, thigh: 0.12, arm: 0.1, elbowOut: 0.28, bat: 2.0, batR: 0.07, shirtW: 0.12, tailEnd: 0.66, tailR: 0.17, cast: 0.07, stance: 0.4, shoe: 0.16, sockH: 0.3, pleats: 6,
    eyeY: 0.14, eyeSep: 0.4, ew: 0.23, eh: 0.22, hairline: 0.22, bangs: 7, bangLens: [0.05, 0.3, -0.1, 0.15, 0.0], mouthY: 0.6, mouthW: 0.12,
    turn: 0.2, jaw: true, strands: [-0.3, 0.35], collarStripe: true, lash: 2, irisRing: false, blushLines: true, nose: false, openMouth: false,
    post: { inner: true, selout: false, sticker: false, shadow: [0.5, 0.07, 0.35] }, bg: '#2c3140', scale: 5,
  },
  {
    name: 'C_anime_hd', height: 156, heads: 5.0, headAspect: 0.88, neck: 0.2, torso: 0.35, skirt: 0.52, shoulder: 0.58, waist: 0.37, hip: 0.52,
    skirtW: 0.68, thigh: 0.17, arm: 0.12, elbowOut: 0.36, bat: 2.4, batR: 0.08, shirtW: 0.16, tailEnd: 0.62, tailR: 0.18, cast: 0.1, stance: 0.8, shoe: 0.2, sockH: 0.4, pleats: 8,
    eyeY: 0.1, eyeSep: 0.38, ew: 0.21, eh: 0.17, hairline: 0.3, bangs: 9, bangLens: [0.05, 0.35, -0.05, 0.2, 0.5, 0.1, -0.1], mouthY: 0.62, mouthW: 0.1,
    turn: 0.35, jaw: true, strands: [-0.35, 0.3, 0.6], collarStripe: true, lash: 2, irisRing: true, blushLines: true, nose: true, openMouth: false,
    post: { inner: true, selout: true, sticker: false, shadow: [0.62, 0.06, 0.4], cast: [5, 2] }, bg: '#8a8a84', scale: 3,
  },
];

const results = [];
for (const s of STYLES) {
  const W = Math.ceil(s.height * 1.9), H = Math.ceil(s.height * 1.7), gx = Math.round(W / 2) + 0.5, gy = H - Math.ceil(s.height * 0.12);
  const cv = new Cv(W, H);
  const f = drawZenith(cv, s, gx, gy);
  let img = finalize(cv, s.post);
  drawFace(img, cv, f, s);
  if (s.post.sticker) sticker(img, 2);
  if (s.post.shadow) groundShadow(img, gx, gy, f.u * s.post.shadow[0], Math.max(1.5, f.u * s.post.shadow[1]), s.post.shadow[2]);
  img = crop(img, s.post.cast ? 6 : 3);
  writePNG(path.join(OUT, s.name + '.png'), img);
  writePNG(path.join(OUT, s.name + '_preview.png'), composite(img, s.bg, s.scale, s.post.cast));
  results.push({ s, img });
  console.log(s.name, `${img.w}x${img.h}`);
}

// ---------------------------------------------------------------- comparativa (misma escala de píxel)
{
  const src = readPNG(SRC), orig = { w: 30, h: 61, d: new Uint8Array(30 * 61 * 4) };
  for (let y = 0; y < 61; y++) for (let x = 0; x < 30; x++) orig.d.set(src.d.subarray(((y) * src.w + 146 + x) * 4, ((y) * src.w + 146 + x) * 4 + 4), (y * 30 + x) * 4);
  const items = [orig, ...results.map(r => r.img)], S = 3, gap = 10;
  const W = items.reduce((a, im) => a + im.w + gap, gap), H = Math.max(...items.map(im => im.h)) + 2 * gap;
  const sheet = { w: W, h: H, d: new Uint8Array(W * H * 4) };
  let x0 = gap;
  for (const im of items) {
    const y0 = H - gap - im.h;
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) { const i = (y * im.w + x) * 4; if (im.d[i + 3]) sheet.d.set(im.d.subarray(i, i + 4), ((y0 + y) * W + x0 + x) * 4); }
    x0 += im.w + gap;
  }
  writePNG(path.join(OUT, 'comparativa.png'), composite(sheet, '#c9c6cf', S, null));
}
