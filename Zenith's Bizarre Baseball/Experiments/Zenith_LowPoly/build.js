'use strict';
// Zenith low poly (PS1 style) — genera model/zenith_lowpoly.obj + .mtl + textura, y renders/*.png
// Uso: node build.js
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const OUT = __dirname, MODEL = path.join(OUT, 'model'), RENDERS = path.join(OUT, 'renders');
fs.mkdirSync(MODEL, { recursive: true }); fs.mkdirSync(RENDERS, { recursive: true });

// ---------------------------------------------------------------- math
const V = (x, y, z) => ({ x, y, z });
const add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z);
const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z);
const mul = (a, s) => V(a.x * s, a.y * s, a.z * s);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const len = a => Math.sqrt(dot(a, a));
const norm = a => { const l = len(a) || 1; return mul(a, 1 / l); };
const lerp = (a, b, t) => a + (b - a) * t;
const lerpV = (a, b, t) => V(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const DEG = Math.PI / 180;

// ---------------------------------------------------------------- PNG
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const l = Buffer.alloc(4); l.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td));
  return Buffer.concat([l, td, c]);
}
function writePNG(file, w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

// ---------------------------------------------------------------- textures
class Tex {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8Array(w * h * 4); }
  set(x, y, c) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = (y * this.w + x) * 4; this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = 255; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
}
const C = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

const PAL = {
  skin: C('#f7d9bd'), skinShade: C('#e9c2a2'), hair: C('#e2705e'), hairDark: C('#b5473f'), hairLight: C('#f39a84'),
  white: C('#f1f0ea'), navy: C('#1d2442'), teal: C('#4e9ab0'), tealLow: C('#5d6aa3'), red: C('#c9343c'),
  wood: C('#c99c63'), grip: C('#3b2f2c'), lash: C('#2a1717'), irisD: C('#2b4c7c'), irisM: C('#3f7fbd'),
  irisL: C('#86c6ea'), pupil: C('#15213a'), brow: C('#a43a36'), mouth: C('#7d2e2e'), blush: C('#f4a49c'), blushLine: C('#e2827c'),
};

const TS = 128, AT = new Tex(TS, TS);
const REG = { face: { x: 0, y: 0, w: 64, h: 64 }, torso: { x: 64, y: 0, w: 64, h: 64 }, hair: { x: 0, y: 64, w: 32, h: 32 }, rib: { x: 32, y: 64, w: 16, h: 16 } };
const regUV = (r, s, t) => [(r.x + 0.5 + clamp(s, 0, 1) * (r.w - 1)) / TS, 1 - (r.y + 0.5 + clamp(t, 0, 1) * (r.h - 1)) / TS];
const SW = {};
['skin', 'white', 'navy', 'teal', 'red', 'wood', 'grip', 'hairDark', 'hair'].forEach((n, i) => { SW[n] = { x: 48 + i * 8, y: 64, w: 8, h: 8 }; AT.rect(48 + i * 8, 64, 8, 8, PAL[n]); });
const sw = n => regUV(SW[n], 0.5, 0.5);
const hairUV = (s, t) => regUV(REG.hair, s, t);

// -- face (64x64, proyección plana frontal de la cabeza)
{
  const fset = (x, y, c) => AT.set(REG.face.x + x, REG.face.y + y, c);
  AT.rect(0, 0, 64, 64, PAL.skin); AT.rect(0, 0, 64, 15, PAL.skinShade);
  const eye = (cx, cy, o) => {
    for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
      const e = dx * dx / (6.2 * 6.2) + dy * dy / 49;
      if (e > 1) continue;
      fset(cx + dx, cy + dy, PAL.white);
      const ei = dx * dx / (4.8 * 4.8) + (dy - 0.6) * (dy - 0.6) / (6.2 * 6.2);
      if (ei <= 1) fset(cx + dx, cy + dy, dy < -2 ? PAL.irisD : dy < 3 ? PAL.irisM : PAL.irisL);
      const ep = dx * dx / (2 * 2) + (dy - 0.3) * (dy - 0.3) / (3 * 3);
      if (ep <= 1) fset(cx + dx, cy + dy, PAL.pupil);
    }
    for (let dx = -7; dx <= 7; dx++) { const y0 = -7 + (Math.abs(dx) >= 5 ? 1 : 0) + (Math.abs(dx) >= 7 ? 1 : 0); fset(cx + dx, cy + y0, PAL.lash); fset(cx + dx, cy + y0 - 1, PAL.lash); }
    fset(cx + o * 8, cy - 5, PAL.lash); fset(cx + o * 8, cy - 6, PAL.lash); fset(cx + o * 9, cy - 7, PAL.lash);
    for (let dx = -3; dx <= 4; dx++) fset(cx + o * dx, cy + 7, C('#a0605a'));
    for (const [hx, hy] of [[-3, -3], [-2, -3], [-3, -2], [-2, -2], [-3, -1], [-2, -1]]) fset(cx + o * hx, cy + hy, PAL.white);
    fset(cx + o * 2, cy + 3, PAL.white); fset(cx + o * 3, cy + 3, PAL.white);
    // ceja (interior más baja: gesto seguro)
    for (let dx = -6; dx <= 6; dx++) { const y = 29 + Math.round(-o * dx * 0.25); fset(cx + dx, y, PAL.brow); if (-o * dx > 1) fset(cx + dx, y - 1, PAL.brow); }
    // rubor con rayitas
    const bx = cx + o * 3, by = 49;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -4; dx <= 4; dx++) if (dx * dx / 10 + dy * dy / 2 <= 1) fset(bx + dx, by + dy, mix(PAL.skin, PAL.blush, 0.75));
    for (let k = -1; k <= 1; k++) { fset(bx + k * 2 + 1, by - 1, PAL.blushLine); fset(bx + k * 2, by, PAL.blushLine); }
  };
  eye(20, 39, -1); eye(44, 39, 1);
  for (const [x, y] of [[28, 53], [29, 54], [30, 55], [31, 55], [32, 55], [33, 55], [34, 54], [35, 53], [36, 52]]) fset(x, y, PAL.mouth);
  for (const [x, y] of [[30, 56], [31, 56], [32, 56]]) fset(x, y, mix(PAL.skin, PAL.mouth, 0.35));
  fset(32, 48, mix(PAL.skin, PAL.mouth, 0.3));
  for (const [x, y] of [[30, 45], [31, 44], [33, 45], [34, 44]]) fset(x, y, mix(PAL.skin, C('#c0705e'), 0.5)); // rasguño de la nariz
}
// -- torso (cilíndrica: u=0 frente, u=0.5 espalda; v=0 cuello, v=1 bajo)
for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
  const s = i / 63, t = j / 63, du = Math.min(s, 1 - s), half = 0.045 + 0.045 * t;
  let c;
  if (du < half) c = du > half - 0.014 ? mix(PAL.white, C('#b9bec6'), 0.6) : PAL.white;
  else {
    c = mix(PAL.teal, PAL.tealLow, Math.pow(t, 1.6));
    if (du < half + 0.02) c = mix(c, PAL.navy, 0.45);
    if (t > 0.87) { c = PAL.navy; if (t > 0.915 && t < 0.955) c = PAL.white; else if (i % 3 === 0) c = mix(PAL.navy, [0, 0, 0], 0.35); }
  }
  AT.set(64 + i, j, c);
}
{ // "Z" en la espalda
  const Z = ['#######', '     ##', '    ## ', '   ##  ', '  ##   ', ' ##    ', '#######'];
  for (const [ox, oy, col] of [[1, 1, PAL.navy], [0, 0, PAL.white]])
    Z.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') AT.set(64 + 29 + x + ox, 14 + y + oy, col); }));
}
// -- pelo (mechones verticales)
for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
  const h = hash(x * 3.1); let c = PAL.hair;
  if (h < 0.22) c = PAL.hairDark; else if (h > 0.82) c = PAL.hairLight;
  if (hash(x * 7 + Math.floor(y / 6) * 13) < 0.12) c = mix(c, PAL.hairDark, 0.5);
  AT.set(x, 64 + y, c);
}
// -- canalé (cuello, puños)
for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
  let c = PAL.navy; if (y >= 9 && y <= 11) c = PAL.white; else if (x % 3 === 0) c = mix(PAL.navy, [0, 0, 0], 0.35);
  AT.set(32 + x, 64 + y, c);
}

// ---------------------------------------------------------------- mesh builder
const tris = [];
function tri(a, b, c, ua, ub, uc, g) { if (len(cross(sub(b, a), sub(c, a))) < 1e-10) return; tris.push({ p: [a, b, c], uv: [ua, ub, uc], g }); }
function quad(a, b, c, d, ua, ub, uc, ud, g) { tri(a, b, c, ua, ub, uc, g); tri(a, c, d, ua, uc, ud, g); }
function quadOut(a, b, c, d, ua, ub, uc, ud, g, ref) {
  const ctr = mul(add(add(a, b), add(c, d)), 0.25), n = cross(sub(c, a), sub(d, b));
  if (dot(n, sub(ctr, ref)) < 0) quad(a, d, c, b, ua, ud, uc, ub, g); else quad(a, b, c, d, ua, ub, uc, ud, g);
}
function triOut(a, b, c, ua, ub, uc, g, ref) {
  const ctr = mul(add(add(a, b), c), 1 / 3), n = cross(sub(b, a), sub(c, a));
  if (dot(n, sub(ctr, ref)) < 0) tri(a, c, b, ua, uc, ub, g); else tri(a, b, c, ua, ub, uc, g);
}
function fan(ring, uv, g, inside) {
  const N = ring.pts.length;
  for (let j = 0; j < N; j++) triOut(ring.c, ring.pts[j], ring.pts[(j + 1) % N], uv, uv, uv, g, inside);
}
// rings: [{pts, c}]; uvf(ringIndex, j(0..N), segIndex)
function tube(rings, g, uvf, { capStart = null, capEnd = null, skip = null } = {}) {
  const N = rings[0].pts.length;
  for (let i = 0; i < rings.length - 1; i++) {
    const A = rings[i], B = rings[i + 1], ref = lerpV(A.c, B.c, 0.5);
    for (let j = 0; j < N; j++) {
      if (skip && skip(i, j)) continue;
      const j2 = (j + 1) % N;
      quadOut(A.pts[j], A.pts[j2], B.pts[j2], B.pts[j], uvf(i, j, i), uvf(i, j + 1, i), uvf(i + 1, j + 1, i), uvf(i + 1, j, i), g, ref);
    }
  }
  if (capStart) fan(rings[0], capStart, g, rings[1].c);
  if (capEnd) fan(rings[rings.length - 1], capEnd, g, rings[rings.length - 2].c);
}
function pathRings(P, R, N, { up = V(0, 0, 1), sy = 1, phase = 0 } = {}) {
  return P.map((p, k) => {
    const T = norm(sub(P[Math.min(k + 1, P.length - 1)], P[Math.max(k - 1, 0)]));
    let n1 = cross(T, up); if (len(n1) < 1e-6) n1 = cross(T, V(1, 0, 0)); n1 = norm(n1);
    const n2 = norm(cross(n1, T)), pts = [];
    for (let j = 0; j < N; j++) { const a = phase + 2 * Math.PI * j / N; pts.push(add(p, add(mul(n1, Math.cos(a) * R[k]), mul(n2, Math.sin(a) * R[k] * sy)))); }
    return { pts, c: p };
  });
}
// anillo horizontal; j=0 mira al frente (+Z)
function ellRing(y, rx, rz, N, f = null) {
  const pts = [];
  for (let j = 0; j < N; j++) { const th = 2 * Math.PI * j / N; let k = f ? f(j, th) : 1; pts.push(V(rx * k * Math.sin(th), y, rz * k * Math.cos(th))); }
  return { pts, c: V(0, y, 0) };
}
function boxPts(P, uv, g) { // P[ia*4+ib*2+ic] con ia,ib,ic en {0,1}
  const F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
  const c = mul(P.reduce((s, p) => add(s, p), V(0, 0, 0)), 1 / 8);
  for (const f of F) quadOut(P[f[0]], P[f[1]], P[f[2]], P[f[3]], uv, uv, uv, uv, g, c);
}
function box(c, ax, bx, cx, ea, eb, ec, taper, uv, g) {
  const P = [];
  for (const ia of [-1, 1]) for (const ib of [-1, 1]) for (const ic of [-1, 1]) {
    const tp = ia > 0 ? taper : 1;
    P.push(add(c, add(mul(ax, ia * ea), add(mul(bx, ib * eb * tp), mul(cx, ic * ec * tp)))));
  }
  boxPts(P, uv, g);
}

// ---------------------------------------------------------------- Zenith
const HY = 1.42, HR = { x: 0.135, y: 0.155, z: 0.14 };

// Cabeza
{
  const N = 12, lat = [-90, -62, -38, -16, 6, 28, 52, 72, 90].map(d => d * DEG);
  const P = (phi, th) => {
    let x = HR.x * Math.cos(phi) * Math.sin(th), y = HY + HR.y * Math.sin(phi), z = HR.z * Math.cos(phi) * Math.cos(th);
    const t = Math.max(0, -Math.sin(phi)); x *= 1 - 0.32 * t;
    return V(x, y, z);
  };
  const faceUV = p => regUV(REG.face, (p.x + 0.15) / 0.30, (HY + 0.16 - p.y) / 0.32);
  const ref = V(0, HY, 0);
  for (let i = 0; i < lat.length - 1; i++) for (let j = 0; j < N; j++) {
    const th0 = 2 * Math.PI * j / N, th1 = 2 * Math.PI * (j + 1) / N;
    const a = P(lat[i], th0), b = P(lat[i], th1), c = P(lat[i + 1], th1), d = P(lat[i + 1], th0);
    let n = cross(sub(c, a), sub(d, b)); const ctr = mul(add(add(a, b), add(c, d)), 0.25);
    if (dot(n, sub(ctr, ref)) < 0) n = mul(n, -1);
    const front = norm(n).z > 0.25;
    const uv = p => front ? faceUV(p) : sw('skin');
    quadOut(a, b, c, d, uv(a), uv(b), uv(c), uv(d), 'Head', ref);
  }
}
// Pelo: casquete
const SH = { x: HR.x * 1.13, y: HR.y * 1.1, z: HR.z * 1.13 }, SC = V(0, HY + 0.012, -0.01);
const shellPt = (yRel, th) => { const phi = Math.asin(clamp((yRel - 0.012) / SH.y, -1, 1)); return V(SH.x * Math.cos(phi) * Math.sin(th), SC.y + SH.y * Math.sin(phi), SC.z + SH.z * Math.cos(phi) * Math.cos(th)); };
const headSurf = (yRel, th, push) => { // punto sobre la cara + empuje hacia fuera
  const phi = Math.asin(clamp(yRel / HR.y, -1, 1));
  const p = V(HR.x * Math.cos(phi) * Math.sin(th), HY + yRel, HR.z * Math.cos(phi) * Math.cos(th));
  return add(p, mul(norm(V(p.x / (HR.x * HR.x), (p.y - HY) / (HR.y * HR.y), p.z / (HR.z * HR.z))), push));
};
{
  const N = 12, ys = [-0.14, -0.06, 0.0, 0.05, 0.10, 0.14, 0.165, 0.012 + SH.y];
  for (let i = 0; i < ys.length - 1; i++) for (let j = 0; j < N; j++) {
    let thc = 2 * Math.PI * (j + 0.5) / N; if (thc > Math.PI) thc -= 2 * Math.PI;
    const a = Math.abs(thc), lower = ys[i];
    const keep = a < 1.0 ? lower >= 0.10 : a < 1.9 ? lower >= 0.0 : true;
    if (!keep) continue;
    const th0 = 2 * Math.PI * j / N, th1 = 2 * Math.PI * (j + 1) / N;
    const uv = (jj, ii) => hairUV(jj / N, ii / (ys.length - 1));
    quadOut(shellPt(ys[i], th0), shellPt(ys[i], th1), shellPt(ys[i + 1], th1), shellPt(ys[i + 1], th0),
      uv(j, i), uv(j + 1, i), uv(j + 1, i + 1), uv(j, i + 1), 'Hair', SC);
  }
}
// Mechones (flequillo + laterales): pirámides finas
function strand(yBase, thA, thB, yTip, thTip, push, g) {
  const bA = shellPt(yBase, thA), bB = shellPt(yBase, thB);
  const bM = add(shellPt(yBase, (thA + thB) / 2), mul(norm(sub(shellPt(yBase, (thA + thB) / 2), SC)), 0.018));
  const tip = headSurf(yTip, thTip, push);
  const s = x => hairUV((x / Math.PI + 1) / 2, 0);
  const uA = hairUV(0.2, 0), uB = hairUV(0.8, 0), uM = hairUV(0.5, 0.1), uT = hairUV(0.5, 1);
  triOut(bA, bM, tip, uA, uM, uT, g, SC); triOut(bM, bB, tip, uM, uB, uT, g, SC); triOut(bA, tip, bB, uA, uT, uB, g, V(SC.x, SC.y, SC.z + 0.3));
}
{
  const lens = [0.07, 0.085, 0.05, 0.115, 0.11, 0.05, 0.085, 0.07], K = lens.length, span = 120 * DEG;
  for (let k = 0; k < K; k++) {
    const thA = -span / 2 + span * k / K - 2 * DEG, thB = -span / 2 + span * (k + 1) / K + 2 * DEG;
    strand(0.10, thA, thB, 0.10 - lens[k], (thA + thB) / 2 + (k % 2 ? 3 : -3) * DEG, 0.022, 'Hair');
  }
  for (const s of [-1, 1]) {
    strand(0.06, s * 52 * DEG, s * 80 * DEG, -0.15, s * 64 * DEG, 0.024, 'Hair');
    strand(0.05, s * 78 * DEG, s * 102 * DEG, -0.08, s * 92 * DEG, 0.02, 'Hair');
  }
}
// Ahoge
{
  const P = [V(0, HY + 0.175, 0.03), V(0.01, HY + 0.225, 0.06), V(0.03, HY + 0.255, 0.03), V(0.05, HY + 0.245, -0.01)];
  const W = [0.03, 0.022, 0.012, 0.0];
  const side = k => { const T = norm(sub(P[Math.min(k + 1, 3)], P[Math.max(k - 1, 0)])); return norm(cross(T, V(0, 0, 1))); };
  for (let k = 0; k < 3; k++) {
    const a0 = add(P[k], mul(side(k), W[k] / 2)), a1 = sub(P[k], mul(side(k), W[k] / 2));
    const b0 = add(P[k + 1], mul(side(k + 1), W[k + 1] / 2)), b1 = sub(P[k + 1], mul(side(k + 1), W[k + 1] / 2));
    quad(a0, b0, b1, a1, hairUV(0, k / 3), hairUV(0, (k + 1) / 3), hairUV(1, (k + 1) / 3), hairUV(1, k / 3), 'Hair');
  }
}
// Coletas
for (const s of [-1, 1]) {
  const P = [[0.125, 0.085, -0.03], [0.20, 0.115, -0.07], [0.275, 0.05, -0.11], [0.315, -0.12, -0.14], [0.33, -0.34, -0.15], [0.325, -0.56, -0.15], [0.30, -0.76, -0.13]]
    .map(([x, y, z]) => V(s * x, HY + y, z));
  const R = [0.035, 0.068, 0.074, 0.07, 0.062, 0.048, 0.0];
  tube(pathRings(P, R, 6, { sy: 0.75 }), 'Hair', (i, j) => hairUV(j / 6, i / (P.length - 1)), { capStart: sw('hairDark') });
}
// Cuello
tube([ellRing(1.19, 0.043, 0.043, 6), ellRing(1.31, 0.043, 0.043, 6)], 'Body', () => sw('skin'));
// Torso (chaqueta)
{
  const N = 12, Y0 = 0.78, Y1 = 1.23;
  const rows = [[0.78, 0.175, 0.13], [0.84, 0.165, 0.12], [0.95, 0.145, 0.10], [1.06, 0.155, 0.112], [1.15, 0.17, 0.10], [1.20, 0.12, 0.08], [1.23, 0.06, 0.05]];
  const rings = rows.map(([y, rx, rz]) => ellRing(y, rx, rz, N, (j, th) => (y === 1.06 ? 1 + 0.12 * Math.max(0, Math.cos(th)) ** 2 : 1)));
  tube(rings, 'Body', (i, j) => regUV(REG.torso, j / N, (Y1 - rows[i][0]) / (Y1 - Y0)), { capStart: sw('navy'), capEnd: sw('navy') });
}
// Cuello de la chaqueta (abierto delante)
tube([ellRing(1.185, 0.098, 0.083, 12), ellRing(1.25, 0.066, 0.06, 12)], 'Body',
  (i, j) => regUV(REG.rib, j / 12, i === 0 ? 1 : 0), { skip: (i, j) => j === 11 || j === 0 });
// Brazos + manos
const hands = {};
for (const s of [-1, 1]) {
  const S = V(s * 0.185, 1.155, 0), d1 = norm(V(s * 0.42, -0.9, 0)), E = add(S, mul(d1, 0.25)), d2 = norm(V(s * 0.25, -0.95, 0.12));
  const P = [S, add(S, mul(d1, 0.12)), E, add(E, mul(d2, 0.1)), add(E, mul(d2, 0.185)), add(E, mul(d2, 0.185)), add(E, mul(d2, 0.23))];
  const R = [0.058, 0.068, 0.064, 0.067, 0.063, 0.051, 0.049];
  tube(pathRings(P, R, 6), 'Body', (i, j, seg) => seg === 5 ? regUV(REG.rib, j / 6, i === 5 ? 0 : 1) : seg === 4 ? sw('navy') : sw('white'), { capStart: sw('white') });
  const Wr = P[6], H = add(Wr, mul(d2, 0.045)), b = norm(cross(d2, V(0, 0, 1)));
  let cf = norm(cross(d2, b)); if (cf.z < 0) cf = mul(cf, -1);
  box(H, d2, b, cf, 0.045, 0.017, 0.03, 0.85, sw('skin'), 'Body');
  box(add(H, add(mul(cf, 0.032), mul(d2, -0.012))), d2, b, cf, 0.02, 0.012, 0.012, 0.8, sw('skin'), 'Body');
  hands[s] = H;
}
// Falda con pliegues
{
  const N = 16, pleat = i => (j => (i > 0 && j % 2 ? 0.9 : 1));
  tube([ellRing(0.87, 0.14, 0.105, N), ellRing(0.74, 0.19, 0.158, N, pleat(1)), ellRing(0.585, 0.235, 0.2, N, pleat(2))], 'Body', () => sw('navy'));
}
// Piernas, calcetines, zapatillas
for (const s of [-1, 1]) {
  const x0 = s * 0.075;
  const P = [V(x0, 0.84, 0), V(x0, 0.62, 0.005), V(x0 * 1.04, 0.40, 0.012), V(x0 * 1.05, 0.27, 0), V(x0 * 1.05, 0.17, -0.005), V(x0 * 1.05, 0.17, -0.005), V(x0 * 1.05, 0.085, 0)];
  const R = [0.066, 0.06, 0.043, 0.049, 0.04, 0.045, 0.038];
  tube(pathRings(P, R, 6), 'Body', (i, j, seg) => seg >= 4 ? sw('white') : sw('skin'), { capEnd: sw('white') });
  const X = x0 * 1.05;
  box(V(X, 0.012, 0.0275), V(0, 0, 1), V(1, 0, 0), V(0, 1, 0), 0.0925, 0.047, 0.012, 0.85, sw('white'), 'Body');
  const U = [];
  for (const ia of [0, 1]) for (const ib of [-1, 1]) for (const ic of [0, 1]) {
    const z = ic === 0 ? (ia === 0 ? -0.06 : 0.115) : (ia === 0 ? -0.055 : 0.035);
    const y = ic === 0 ? 0.024 : (ia === 0 ? 0.095 : 0.078);
    U.push(V(X + ib * (ic === 0 ? 0.043 : 0.036), y, z));
  }
  boxPts(U, sw('red'), 'Body');
}
// Bate (mano derecha del personaje = -X)
{
  const H = hands[-1], F = V(H.x - 0.16, 0.0, H.z + 0.12), dir = norm(sub(F, H)), st = sub(H, mul(dir, 0.05)), L = len(sub(F, st));
  const prof = [[0, 0.024], [0.012, 0.024], [0.02, 0.013], [0.26, 0.015], [0.45, 0.022], [0.68, 0.032], [L - 0.012, 0.033], [L, 0.029]];
  const P = prof.map(([d]) => add(st, mul(dir, d))), R = prof.map(([, r]) => r);
  tube(pathRings(P, R, 8), 'Bat', (i, j, seg) => prof[seg + 1][0] <= 0.26 ? sw('grip') : sw('wood'), { capStart: sw('grip'), capEnd: sw('wood') });
}

// ---------------------------------------------------------------- OBJ export
{
  const vKey = new Map(), vtKey = new Map(), vs = [], vts = [], vns = [], groups = {};
  const idx = (map, arr, key, val) => { if (!map.has(key)) { arr.push(val); map.set(key, arr.length); } return map.get(key); };
  for (const t of tris) {
    const n = norm(cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0])));
    vns.push(`vn ${n.x.toFixed(4)} ${n.y.toFixed(4)} ${n.z.toFixed(4)}`);
    const ni = vns.length;
    const f = t.p.map((p, k) => {
      const pk = `${p.x.toFixed(5)} ${p.y.toFixed(5)} ${p.z.toFixed(5)}`, uk = `${t.uv[k][0].toFixed(5)} ${t.uv[k][1].toFixed(5)}`;
      return `${idx(vKey, vs, pk, 'v ' + pk)}/${idx(vtKey, vts, uk, 'vt ' + uk)}/${ni}`;
    });
    (groups[t.g] = groups[t.g] || []).push('f ' + f.join(' '));
  }
  const lines = ['# Zenith — low poly estilo PS1 (generado por build.js)', `# ${tris.length} triangulos`, 'mtllib zenith_lowpoly.mtl', ...vs, ...vts, ...vns];
  for (const g in groups) lines.push(`o ${g}`, 'usemtl zenith', 's off', ...groups[g]);
  fs.writeFileSync(path.join(MODEL, 'zenith_lowpoly.obj'), lines.join('\n') + '\n');
  fs.writeFileSync(path.join(MODEL, 'zenith_lowpoly.mtl'), 'newmtl zenith\nKa 1 1 1\nKd 1 1 1\nKs 0 0 0\nd 1\nillum 1\nmap_Kd zenith_tex.png\n');
  writePNG(path.join(MODEL, 'zenith_tex.png'), TS, TS, AT.d);
  console.log(`OBJ: ${tris.length} tris, ${vs.length} verts`, Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length])));
}

// ---------------------------------------------------------------- renderer PS1
const STONE = new Tex(32, 32), BRICK = new Tex(32, 32);
for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
  const row = y >> 3, off = (row % 2) * 4, cx = Math.floor((x + off) / 8) % 4, edge = (x + off) % 8 === 0 || y % 8 === 0;
  const v = edge ? 38 : 85 + hash(cx * 17 + row * 31) * 45 + hash(x * 13.1 + y * 7.7) * 28;
  STONE.set(x, y, [v, v * 0.97, v * 0.93]);
  const brow = y >> 3, boff = (brow % 2) * 8, bcx = Math.floor((x + boff) / 16) % 2, bedge = (x + boff) % 16 === 0 || y % 8 === 0;
  const b = bedge ? 40 : 105 + hash(bcx * 19 + brow * 7) * 35 + hash(x * 3.7 + y * 11.3) * 22;
  BRICK.set(x, y, [b, b * 0.98, b * 0.95]);
}
function roomTris(eye, target) {
  const out = [], T = 0.5;
  for (let x = -4; x < 4; x += T) for (let z = -4; z < 4; z += T) {
    const a = V(x, 0, z), b = V(x + T, 0, z), c = V(x + T, 0, z + T), d = V(x, 0, z + T);
    out.push({ p: [a, b, c], uv: [[0, 1], [1, 1], [1, 0]], tex: STONE, wrap: true }, { p: [a, c, d], uv: [[0, 1], [1, 0], [0, 0]], tex: STONE, wrap: true });
  }
  const fh = norm(V(target.x - eye.x, 0, target.z - eye.z)), rw = norm(cross(fh, V(0, 1, 0))), base = mul(fh, 1.5);
  for (let s = -4; s < 4; s += T) for (let y = 0; y < 3; y += T) {
    const P = (ss, yy) => add(add(base, mul(rw, ss)), V(0, yy, 0));
    const a = P(s, y), b = P(s + T, y), c = P(s + T, y + T), d = P(s, y + T);
    out.push({ p: [a, b, c], uv: [[0, 1], [1, 1], [1, 0]], tex: BRICK, wrap: true }, { p: [a, c, d], uv: [[0, 1], [1, 0], [0, 0]], tex: BRICK, wrap: true });
  }
  return out;
}
function sample(tex, u, v, wrap) {
  let x = Math.floor(u * tex.w), y = Math.floor((1 - v) * tex.h);
  if (wrap) { x = ((x % tex.w) + tex.w) % tex.w; y = ((y % tex.h) + tex.h) % tex.h; } else { x = clamp(x, 0, tex.w - 1); y = clamp(y, 0, tex.h - 1); }
  const i = (y * tex.w + x) * 4; return [tex.d[i], tex.d[i + 1], tex.d[i + 2]];
}
function clipNear(poly, near) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const A = poly[i], B = poly[(i + 1) % poly.length], ain = A.z >= near, bin = B.z >= near;
    if (ain) out.push(A);
    if (ain !== bin) { const t = (near - A.z) / (B.z - A.z), o = {}; for (const k in A) o[k] = A[k] + (B[k] - A[k]) * t; out.push(o); }
  }
  return out;
}
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
function render(o) {
  const { W = 320, H = 400, scale = 2, eye, target, fov = 32, mono = false, name } = o;
  const amb = 0.3, keyI = 0.5, ptI = 0.5, fog0 = 2.6, fog1 = 7.5, FOG = [0.016, 0.016, 0.02];
  const f = norm(sub(target, eye)), r = norm(cross(f, V(0, 1, 0))), u = cross(r, f);
  const focal = (H / 2) / Math.tan(fov * DEG / 2), near = 0.05;
  const col = new Float32Array(W * H * 3), depth = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) { col[i * 3] = FOG[0]; col[i * 3 + 1] = FOG[1]; col[i * 3 + 2] = FOG[2]; }
  const keyDir = norm(V(0.45, 0.75, 0.6)), plight = add(eye, V(0.25, 0.45, 0));
  const all = [...tris.map(t => ({ p: t.p, uv: t.uv, tex: AT, wrap: false, soft: t.g === 'Head' })), ...roomTris(eye, target)];
  const raster = (a, b, c, t) => {
    const area = (b.sx - a.sx) * (c.sy - a.sy) - (b.sy - a.sy) * (c.sx - a.sx); if (area === 0) return;
    const x0 = Math.max(0, Math.floor(Math.min(a.sx, b.sx, c.sx))), x1 = Math.min(W - 1, Math.ceil(Math.max(a.sx, b.sx, c.sx)));
    const y0 = Math.max(0, Math.floor(Math.min(a.sy, b.sy, c.sy))), y1 = Math.min(H - 1, Math.ceil(Math.max(a.sy, b.sy, c.sy)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((b.sx - px) * (c.sy - py) - (b.sy - py) * (c.sx - px)) / area;
      const w1 = ((c.sx - px) * (a.sy - py) - (c.sy - py) * (a.sx - px)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const iz = w0 * a.iz + w1 * b.iz + w2 * c.iz, id = y * W + x;
      if (iz <= depth[id]) continue; depth[id] = iz;
      // mapeo afín (sin corrección de perspectiva, como la PS1)
      const tu = w0 * a.u + w1 * b.u + w2 * c.u, tv = w0 * a.v + w1 * b.v + w2 * c.v;
      const L = w0 * a.L + w1 * b.L + w2 * c.L, fg = w0 * a.fog + w1 * b.fog + w2 * c.fog;
      const tc = sample(t.tex, tu, tv, t.wrap);
      for (let k = 0; k < 3; k++) col[id * 3 + k] = (tc[k] / 255) * L * (1 - fg) + FOG[k] * fg;
    }
  };
  for (const t of all) {
    let n = norm(cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0])));
    const ctr = mul(add(add(t.p[0], t.p[1]), t.p[2]), 1 / 3);
    if (dot(n, sub(eye, ctr)) < 0) n = mul(n, -1);
    const vs = t.p.map((p, k) => {
      const d = sub(p, eye), toL = sub(plight, p), dl = len(toL), att = 1 / (1 + 0.12 * dl * dl);
      let L = amb + keyI * Math.max(0, dot(n, keyDir)) + ptI * att * Math.max(0, dot(n, mul(toL, 1 / dl)));
      if (t.soft) L = 0.4 * L + 0.6 * 0.95;
      const fog = clamp((len(d) - fog0) / (fog1 - fog0), 0, 1);
      return { x: dot(d, r), y: dot(d, u), z: dot(d, f), u: t.uv[k][0], v: t.uv[k][1], L, fog };
    });
    let poly = vs;
    if (poly.some(q => q.z < near)) { poly = clipNear(poly, near); if (poly.length < 3) continue; }
    // snapping de vértices a píxel entero (el "temblor" PS1)
    const sp = poly.map(q => ({ sx: Math.round(W / 2 + q.x / q.z * focal), sy: Math.round(H / 2 - q.y / q.z * focal), iz: 1 / q.z, u: q.u, v: q.v, L: q.L, fog: q.fog }));
    for (let k = 1; k < sp.length - 1; k++) raster(sp[0], sp[k], sp[k + 1], t);
  }
  const OW = W * scale, OH = H * scale, img = new Uint8Array(OW * OH * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c = [col[(y * W + x) * 3], col[(y * W + x) * 3 + 1], col[(y * W + x) * 3 + 2]];
    if (mono) { const l = clamp((0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] - 0.45) * 1.25 + 0.45, 0, 1); c = [l, l, l]; }
    // color de 15 bits con dithering ordenado
    const q = c.map(v => Math.round(clamp(Math.floor(clamp(v, 0, 1) * 31 + BAYER[y & 3][x & 3] / 16), 0, 31) * 255 / 31));
    for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
      const i = ((y * scale + sy) * OW + x * scale + sx) * 4; img[i] = q[0]; img[i + 1] = q[1]; img[i + 2] = q[2]; img[i + 3] = 255;
    }
  }
  writePNG(path.join(RENDERS, name + '.png'), OW, OH, img);
  console.log('render', name);
}

const views = [
  { name: '01_hero_34', eye: V(1.45, 1.3, 2.8), target: V(0, 0.82, 0), fov: 34 },
  { name: '02_front', eye: V(0, 0.95, 3.3), target: V(0, 0.82, 0), fov: 31 },
  { name: '03_side', eye: V(3.3, 0.95, 0.15), target: V(0, 0.82, 0), fov: 31 },
  { name: '04_back_34', eye: V(-1.5, 1.3, -2.8), target: V(0, 0.85, 0), fov: 34 },
  { name: '05_portrait', W: 320, H: 320, eye: V(0.2, 1.53, 0.66), target: V(0, 1.40, 0), fov: 42 },
  { name: '06_portrait_mono', W: 320, H: 320, eye: V(0.2, 1.53, 0.66), target: V(0, 1.40, 0), fov: 42, mono: true },
  { name: '07_hero_mono', eye: V(1.45, 1.3, 2.8), target: V(0, 0.82, 0), fov: 34, mono: true },
];
const only = process.argv[2];
for (const v of views) if (!only || v.name.includes(only)) render(v);
