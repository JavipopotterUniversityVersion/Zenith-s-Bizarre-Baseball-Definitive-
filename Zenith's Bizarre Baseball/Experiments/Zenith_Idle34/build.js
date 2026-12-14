'use strict';
// Zenith — idle en vista 3/4 a partir de la ilustración de la portada (Zbb-Portada).
// Uso: node build.js   ->  zenith_idle34.gif, zenith_idle34_sheet.png (1x), zenith_idle34_sheet_x4.png, base_x6.png
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const OUT = __dirname;
const COVER = path.join(__dirname, '..', '..', 'Assets', 'Sprites', 'UIImages', 'Zbb-Portada (1).png');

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
function writePNG(file, w, h, d) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(d.buffer, d.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

// ---------------------------------------------------------------- paleta (sacada de la portada)
const PAL = {
  L: '#1d1418',                                     // línea
  h: '#f39a8c', H: '#e77d72', j: '#ba666a',         // pelo: luz, base, sombra
  t: '#b85a63', T: '#a8515c', u: '#843f4c',         // coleta: luz, base, sombra
  s: '#fde4c8', S: '#ebbcaa', b: '#f2a49a',         // piel, sombra, rubor
  W: '#ffffff', w: '#e4e3ec', v: '#c5bccf', V: '#b5aabd', q: '#8f88a2', // blancos / lavanda
  C: '#6fb0c2', c: '#5a9aaf', d: '#4a7f98',         // verde azulado
  N: '#486889', n: '#3a5677',                       // pizarra (sombra chaqueta)
  k: '#262a3c',                                     // forro / azul marino
  K: '#2e3552', m: '#3c4669', M: '#1c2133',         // falda
  B: '#d2b998', A: '#bca291', a: '#8f7572',         // bate
  e: '#a9c8d9', E: '#6d8fa6',                       // ojos
  r: '#d4454d', R: '#9e2f3c', z: '#ef7b71',         // zapatillas
  g: '#f6eefb', G: '#cfc4dd',                       // calcetines
};
const RGB = Object.fromEntries(Object.entries(PAL).map(([k, v]) => [k, [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)]]));
// colores a los que puede ir la parte convertida de la ilustración
const UPPER_KEYS = 'hHjtTusSbWwvVqCcdNnkBAaeE'.split('');
const nearest = c => { let bk = null, bd = 1e9; for (const k of UPPER_KEYS) { const p = RGB[k], d = 2 * (p[0] - c[0]) ** 2 + 4 * (p[1] - c[1]) ** 2 + 3 * (p[2] - c[2]) ** 2; if (d < bd) { bd = d; bk = k; } } return bk; };

// ---------------------------------------------------------------- 1) parte superior: portada -> píxeles
const F = 50, X0 = 830, Y0 = 500, UW = 82, UH = 99, LINE_T = 0.28;
// contorno de Zenith en la rejilla de salida (excluye el fondo, la silueta negra y la pelota)
const POLY = [[11, 20], [14, 15], [19, 10], [27, 8], [28, 1], [34, 1], [33, 9], [39, 10], [44, 12], [52, 11], [58, 13], [62, 19], [61, 30], [61, 42],
  [66, 47], [80, 52], [80, 57.5], [64, 57.5], [65, 62], [64, 71], [66, 73], [66.5, 99], [15.5, 99], [15.5, 75], [15, 50], [15.5, 47], [18, 45], [17, 42], [16, 30], [14, 25]];
const inPoly = (x, y) => { let c = false; for (let i = 0, j = POLY.length - 1; i < POLY.length; j = i++) { const [xi, yi] = POLY[i], [xj, yj] = POLY[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };

function buildUpper() {
  const img = readPNG(COVER), D = img.d, w = img.w;
  const g = Array.from({ length: UH }, () => Array(UW).fill('.'));
  for (let by = 0; by < UH; by++) for (let bx = 0; bx < UW; bx++) {
    if (!inPoly(bx + 0.5, by + 0.5)) continue;
    let n = 0, nl = 0, r = 0, gg = 0, b = 0;
    for (let y = Y0 + by * F; y < Y0 + (by + 1) * F; y += 2) for (let x = X0 + bx * F; x < X0 + (bx + 1) * F; x += 2) {
      const i = (y * w + x) * 4; n++;
      if (0.3 * D[i] + 0.59 * D[i + 1] + 0.11 * D[i + 2] < 55) { nl++; continue; }
      r += D[i]; gg += D[i + 1]; b += D[i + 2];
    }
    const nc = n - nl, c = nc ? [r / nc, gg / nc, b / nc] : null;
    if (nl > n * LINE_T || !nc) { g[by][bx] = 'L'; continue; }
    if (c[0] > 190 && c[1] < 80 && c[2] < 80) continue;                                   // fondo rojo
    if (c[0] > 165 && c[1] > 190 && c[2] > 205 && c[2] - c[0] > 25) continue;              // fondo azul claro
    g[by][bx] = nearest(c);
  }
  // negro grueso = forro oscuro de la chaqueta (las líneas finas se quedan negras)
  const g2 = g.map(r => r.slice());
  for (let y = 0; y < UH; y++) for (let x = 0; x < UW; x++) {
    if (g[y][x] !== 'L' || y < 44) continue;
    let k = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((g[y + dy] || [])[x + dx] === 'L') k++;
    if (k >= 8) g2[y][x] = 'k';
  }
  // limpieza: píxeles sueltos de color -> color mayoritario vecino
  const g3 = g2.map(r => r.slice());
  for (let y = 1; y < UH - 1; y++) for (let x = 1; x < UW - 1; x++) {
    const c = g2[y][x]; if (c === '.' || c === 'L') continue;
    const cnt = {}; let same = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = g2[y + dy][x + dx]; if (q === c) same++; else if (q !== '.' && q !== 'L') cnt[q] = (cnt[q] || 0) + 1; }
    if (same === 0) { const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]; if (best && best[1] >= 2) g3[y][x] = best[0]; }
  }
  retouch(g3);
  return g3;
}
// ojos redibujados al estilo de la ilustración (mirando a la izquierda), coords del lienzo superior
const EYES_OPEN = [
  // ojo cercano: x 27..38, filas 26..33
  [27, 26, ['...........L',
            '...LLLLLLLL.',
            '.LLLLLLLLL..',
            '.LWEEEEWWL..',
            '.LWELLEWWL..',
            '.LWeLLeWWL..',
            '..LeeeeWL...',
            '...SLLLS....']],
  // ojo lejano (más estrecho): x 16..23
  [16, 26, ['L.......',
            '.LLLLLL.',
            '..LLLLL.',
            '..EEWWL.',
            '..LEWWL.',
            '..eeWL..',
            '...SSS..']],
];
const EYES_CLOSED = [
  [27, 26, ['............', '............', '............', '.L.......L..', '..LLLLLLL...', '............', '............', '............']],
  [16, 26, ['........', '........', '........', '..L...L.', '...LLL..', '........', '........']],
];
function stampEyes(g, set, oy = 0, ox = 0) {
  for (const [x0, y0, rows] of set) {
    // fondo de piel en la zona del ojo
    rows.forEach((r, j) => [...r].forEach((ch, i) => { const y = y0 + j + oy, x = x0 + i + ox; if (j >= 2 && j <= rows.length - 1 && g[y] && g[y][x] !== '.' && i > 0 && i < r.length - 1) g[y][x] = 's'; }));
    rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.' && g[y0 + j + oy]) g[y0 + j + oy][x0 + i + ox] = ch; }));
  }
}
function retouch(g) {
  stampEyes(g, EYES_OPEN);
  // boca (media sonrisa) y rubor
  g[40][24] = 'L'; g[40][25] = 'L'; g[41][26] = 'S';
  for (const [x, y] of [[31, 35], [32, 35], [33, 35], [32, 36], [18, 35], [19, 35]]) if (g[y][x] === 's' || g[y][x] === 'S') g[y][x] = 'b';
  // restos de fondo azul pegados a la cara y al costado
  for (let y = 0; y < UH; y++) for (let x = 0; x < UW; x++) {
    const c = g[y][x];
    if ((c === 'C' || c === 'c' || c === 'E' || c === 'e' || c === 'N') && x <= 19 && y >= 36) g[y][x] = x <= 17 ? 'L' : 'S';
    if ((c === 'E' || c === 'N' || c === 'C') && x <= 17 && y >= 50 && y <= 70) g[y][x] = 'V';
  }
}

// ---------------------------------------------------------------- 2) lienzo y utilidades de dibujo
const CW = 84, CH = 202, GROUND = 197;
const blank = () => Array.from({ length: CH }, () => Array(CW).fill('.'));
const put = (cv, x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < CW && y < CH) cv[y][x] = c; };
// relleno de polígono con función de color por píxel; devuelve la máscara para contornear
function poly(cv, pts, colorFn, mask) {
  const ys = pts.map(p => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
    const py = y + 0.5, xs = [];
    for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; if ((y1 <= py && y2 > py) || (y2 <= py && y1 > py)) xs.push(x1 + (py - y1) * (x2 - x1) / (y2 - y1)); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k] - 0.5); x + 0.5 <= xs[k + 1]; x++) {
      const c = colorFn(x, y, xs[k], xs[k + 1]); if (c) { put(cv, x, y, c); if (mask) mask.add(y * CW + x); }
    }
  }
}
// contorno negro alrededor de una pieza (solo por fuera, sobre lo que haya detrás)
function outline(cv, mask, skipUp = false) {
  const add = [];
  for (const id of mask) {
    const x = id % CW, y = (id / CW) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (skipUp && dy === -1) continue;
      const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= CW || Y >= CH) continue;
      if (!mask.has(Y * CW + X)) add.push([X, Y]);
    }
  }
  add.forEach(([x, y]) => put(cv, x, y, 'L'));
}
// pierna: polígono por perfil (lista de [y, xCentro, medioAncho]) con sombra a la derecha
function limb(cv, prof, light, base, shade, shadeW) {
  const L = [], R = [];
  for (const [y, xc, hw] of prof) { L.push([xc - hw, y]); R.push([xc + hw, y]); }
  const m = new Set();
  poly(cv, [...L, ...R.reverse()], (x, y, xl, xr) => (x + 0.5 > xr - shadeW ? shade : (light && x + 0.5 < xl + 1.6 ? light : base)), m);
  return m;
}

// ---------------------------------------------------------------- 3) mitad inferior (dibujada al estilo de la ilustración)
function drawTailEnd(cv, dx) {
  // continuación de la coleta por detrás (se mece)
  const m = new Set(), sh = y => Math.round(dx * Math.max(0, (y - 98) / 20));
  const pts = [[52, 97], [66.5, 97], [66, 105], [63.5, 112], [60.5, 118], [58.5, 121], [57, 113], [54, 104]].map(([x, y]) => [x + sh(y), y]);
  poly(cv, pts, (x, y, xl, xr) => (x + 0.5 > xr - 3 ? 'u' : x + 0.5 < xl + 2 ? 't' : 'T'), m);
  outline(cv, m, true);
}
function drawLegs(cv) {
  // pierna lejana (derecha de Zenith, a la izquierda de la pantalla), un poco adelantada
  let m = limb(cv, [[118, 27, 8.2], [134, 26.4, 7.0], [150, 25.5, 4.8], [156, 25.3, 5.4], [166, 25, 5.6], [178, 24.6, 3.6], [184, 24.5, 3.2]], 's', 's', 'S', 2.6);
  outline(cv, m);
  m = limb(cv, [[176, 24.6, 4.0], [186, 24.5, 3.6]], 'g', 'g', 'G', 1.8); outline(cv, m);
  put(cv, 22, 176, 'G'); for (let x = 21; x <= 28; x++) if (cv[176][x] === 'g') cv[176][x] = 'G';
  // zapatilla lejana (punta hacia la izquierda)
  m = new Set();
  poly(cv, [[29, 186], [29, 191], [30, 194], [14, 194], [13, 192], [15, 189], [20, 187]], (x, y) => (y >= 193 ? 'w' : y >= 192 ? 'W' : (x < 18 && y < 191 ? 'z' : 'r')), m);
  outline(cv, m);
  put(cv, 21, 189, 'W'); put(cv, 23, 188, 'W'); put(cv, 25, 188, 'W');
  // pierna cercana (izquierda de Zenith), recta y con el peso
  m = limb(cv, [[118, 42, 8.6], [134, 41.5, 7.4], [150, 40, 5.2], [156, 39.8, 5.8], [167, 39.3, 6.0], [180, 38.8, 3.8], [188, 38.6, 3.4]], 's', 's', 'S', 3);
  outline(cv, m);
  m = limb(cv, [[180, 38.8, 4.2], [190, 38.6, 3.8]], 'g', 'g', 'G', 2); outline(cv, m);
  for (let x = 34; x <= 43; x++) if (cv[180][x] === 'g') cv[180][x] = 'G';
  // zapatilla cercana
  m = new Set();
  poly(cv, [[43, 189], [43.5, 194], [44, 197], [26, 197], [25, 195], [27, 192], [33, 190]], (x, y) => (y >= 196 ? 'w' : y >= 195 ? 'W' : (x < 31 && y < 194 ? 'z' : 'r')), m);
  outline(cv, m);
  put(cv, 34, 192, 'W'); put(cv, 36, 191, 'W'); put(cv, 38, 191, 'W'); put(cv, 41, 193, 'R'); put(cv, 42, 194, 'R');
  // rodillas y luz
  for (const [x, y] of [[25, 151], [39, 151], [40, 152]]) put(cv, x, y, 'S');
}
function drawSkirt(cv) {
  const m = new Set();
  const top = 103, bot = 125;
  poly(cv, [[18, top], [52, top], [58, bot - 2], [55, bot], [51, bot - 1], [47, bot + 1], [43, bot], [39, bot + 1], [35, bot], [31, bot + 1], [27, bot], [23, bot + 1], [18, bot - 1], [13, bot - 2]],
    (x, y, xl, xr) => {
      const f = (x + 0.5 - xl) / (xr - xl), k = (x + (y - top) * 0.12) % 5;
      if (k < 1 && f > 0.08 && f < 0.95) return 'M';            // pliegues
      return f < 0.22 ? 'm' : f > 0.78 ? 'M' : 'K';
    }, m);
  outline(cv, m, true);
}
function drawHem(cv) {
  // bajo de canalé de la chaqueta (azul marino con raya blanca) + camisa asomando
  const m = new Set();
  poly(cv, [[15.5, 98], [53, 98], [52, 104], [15, 104]], (x, y, xl, xr) => (y === 101 ? (x + 0.5 > xr - 6 ? 'w' : 'W') : (x % 2 ? 'k' : 'M')), m);
  outline(cv, m, true);
}

// ---------------------------------------------------------------- 4) frames
const UPPER = buildUpper();
// localiza el ahoge (filas 0..9) para moverlo
function frame(f) {
  const cv = blank();
  const bob = [0, 0, 0, 1, 1, 1, 1, 0][f];         // respiración: hombros/cabeza suben 1 px
  const tailDx = [0, 0, 1, 1, 1, 0, 0, -1][f];      // la coleta se mece con retraso
  const ahoge = [0, 0, 0, 0, 1, 1, 1, 0][f];
  drawTailEnd(cv, tailDx);
  drawLegs(cv);
  drawSkirt(cv);
  // parte superior convertida
  for (let y = 0; y < UH; y++) for (let x = 0; x < UW; x++) {
    let c = UPPER[y][x]; if (c === '.') continue;
    let X = x, Y = y + 1 - bob;
    if (y <= 9 && x >= 26 && x <= 35) X += ahoge;
    put(cv, X, Y, c);
  }
  drawHem(cv);
  if (f === 6) blink(cv, -bob);
  // contorno exterior general
  const add = [];
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    if (cv[y][x] !== '.') continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = (cv[y + dy] || [])[x + dx]; if (q && q !== '.' && q !== 'L') { add.push([x, y]); break; } }
  }
  add.forEach(([x, y]) => put(cv, x, y, 'L'));
  return cv;
}
function blink(cv, oy) { stampEyes(cv, EYES_CLOSED, 1 + oy); }

// ---------------------------------------------------------------- 5) export
const NF = 8;
function toRGBA(frames, scale, bg) {
  const W = CW * frames.length * scale, H = CH * scale, d = new Uint8Array(W * H * 4);
  frames.forEach((cv, fi) => {
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const ch = cv[y][x];
      let c = ch === '.' ? bg : RGB[ch]; if (!c) continue;
      // sombra en el suelo
      if (ch === '.' && bg) { const ex = (x + 0.5 - 34) / 22, ey = (y + 0.5 - GROUND) / 2.6; if (ex * ex + ey * ey <= 1) c = bg.map(v => v * 0.78); }
      for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
        const i = ((y * scale + sy) * W + (fi * CW + x) * scale + sx) * 4; d.set(c, i); d[i + 3] = 255;
      }
    }
  });
  return { W, H, d };
}
function lzw(idx, minCode) {
  const clear = 1 << minCode, eoi = clear + 1, out = [];
  let size = minCode + 1, next = eoi + 1, dict = new Map(), cur = 0, bits = 0, clearing = false;
  const emit = code => {
    cur |= code << bits; bits += size;
    while (bits >= 8) { out.push(cur & 255); cur >>>= 8; bits -= 8; }
    if (clearing) { size = minCode + 1; clearing = false; } else if (next > (1 << size) - 1 && size < 12) size++;
  };
  emit(clear);
  let prefix = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const k = idx[i], key = prefix * 256 + k;
    if (dict.has(key)) { prefix = dict.get(key); continue; }
    emit(prefix);
    if (next < 4096) dict.set(key, next++); else { clearing = true; emit(clear); dict = new Map(); next = eoi + 1; }
    prefix = k;
  }
  emit(prefix); emit(eoi); if (bits > 0) out.push(cur & 255);
  return out;
}
function writeGIF(file, frames, scale, delayCs, bg) {
  const rgba = frames.map(cv => toRGBA([cv], scale, bg));
  const W = rgba[0].W, H = rgba[0].H, colors = new Map(), bytes = [], u16 = v => [v & 255, v >> 8];
  const key = (d, i) => (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
  for (const f of rgba) for (let i = 0; i < f.d.length; i += 4) if (f.d[i + 3]) { const k = key(f.d, i); if (!colors.has(k)) colors.set(k, colors.size + 1); }
  bytes.push(...Buffer.from('GIF89a'), ...u16(W), ...u16(H), 0xf7, 0, 0);
  const tbl = [...colors.keys()];
  for (let i = 0; i < 256; i++) { const k = i >= 1 && i <= tbl.length ? tbl[i - 1] : 0; bytes.push((k >> 16) & 255, (k >> 8) & 255, k & 255); }
  bytes.push(0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0);
  for (const f of rgba) {
    bytes.push(0x21, 0xf9, 4, 0b00001001, ...u16(delayCs), 0, 0, 0x2c, 0, 0, 0, 0, ...u16(W), ...u16(H), 0);
    const idx = new Uint8Array(W * H); for (let p = 0; p < W * H; p++) idx[p] = f.d[p * 4 + 3] ? colors.get(key(f.d, p * 4)) : 0;
    const data = lzw(idx, 8); bytes.push(8);
    for (let i = 0; i < data.length; i += 255) { const blk = data.slice(i, i + 255); bytes.push(blk.length, ...blk); }
    bytes.push(0);
  }
  bytes.push(0x3b); fs.writeFileSync(file, Buffer.from(bytes));
  return colors.size;
}

const frames = [...Array(NF)].map((_, f) => frame(f));
let r = toRGBA(frames, 1, null); writePNG(path.join(OUT, 'zenith_idle34_sheet.png'), r.W, r.H, r.d);
r = toRGBA(frames, 4, [138, 138, 132]); writePNG(path.join(OUT, 'zenith_idle34_sheet_x4.png'), r.W, r.H, r.d);
r = toRGBA([frames[0]], 6, [138, 138, 132]); writePNG(path.join(OUT, 'base_x6.png'), r.W, r.H, r.d);
const nc = writeGIF(path.join(OUT, 'zenith_idle34.gif'), frames, 4, 12, [138, 138, 132]);
fs.writeFileSync(path.join(OUT, 'frame0.txt'), frames[0].map(r => r.join('')).join('\n'));
console.log(`${NF} frames ${CW}x${CH}, ${nc} colores en el GIF`);
