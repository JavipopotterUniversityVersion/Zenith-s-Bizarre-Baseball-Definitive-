'use strict';
// Zenith — idle 3/4 (mirando a la izquierda) en 32x32, pixel art a mano basado en las ilustraciones.
// Uso: node build.js  ->  zenith_idle32.gif (x8), zenith_idle32_sheet.png (1x), zenith_idle32_sheet_x8.png
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const OUT = __dirname, S = 32;

const PAL = {
  L: '#1d1418',                                   // contorno
  h: '#f6a291', H: '#e77d72', j: '#b9616a',       // pelo: luz, base, sombra
  T: '#a24b58',                                   // coleta en sombra
  s: '#fde4c8', S: '#e9b8a2', b: '#f29a92',       // piel, sombra, rubor
  E: '#4f8fc0', W: '#ffffff', V: '#b8adc8',       // ojo, blanco, lavanda
  c: '#5a9aaf', d: '#41788f',                     // chaqueta
  k: '#252b45', K: '#39446a',                     // azul marino (cuello, puños, falda)
  B: '#d6bb92', A: '#a8885f',                     // bate
  g: '#f6f0fb', G: '#c9bed9',                     // calcetines
  r: '#d8434c', R: '#972c3a', z: '#f27b6f',       // zapatillas
};

// ---------------------------------------------------------------- frame base: [fila, x, trozo]
const BASE = [
  [1, 14, 'L'],
  [2, 13, 'LhL'], [2, 21, 'LLLL'],
  [3, 9, 'LLLLLHLLLL'], [3, 20, 'LhHHHL'],
  [4, 8, 'LhhHHHHHHHHkhHHHHHL'],
  [5, 7, 'LhHHHHHHHHHjkHHHHjHL'],
  [6, 5, 'LLHHHHHHHHHHjjLjHHjjHL'],
  [7, 4, 'LjLHHHjHHHjHHjjjLHHjjL'],
  [8, 4, 'LjLHjHHjHHHjHjjjLHjjTL'],
  [9, 4, 'LjLjHHjsHHsHjjjjLHjTTL'],
  [10, 4, 'LjLjLLssLLLLjjjjLHjTTL'],
  [11, 4, 'LTLjEWssELWLSjjL'], [11, 21, 'LjTTL'],
  [12, 4, 'LTLjEWssEEWsSLjL'], [12, 21, 'LjTTL'],
  [13, 4, 'LTLLbssssbbsLjL'], [13, 21, 'LjTTL'],
  [14, 4, 'LTLLssLsssSLjL'], [14, 21, 'LjTTL'],
  [15, 5, 'L..LssSSLjL'], [15, 21, 'LjTTL'],
  [16, 9, 'LLSSL'], [16, 21, 'LTTTL'],
  [17, 5, 'LWLkWkSSkWkLWWL'], [17, 21, 'LTTL'],
  [18, 4, 'LWVLcckkcccLWWVL'], [18, 21, 'LTTL'],
  [19, 4, 'LWVLcWWcccdLWWVL'], [19, 21, 'LTTL'],
  [20, 4, 'LWVLcWWccddLWWVL'], [20, 22, 'LTL'],
  [21, 4, 'LkkLcWWccddLkkkLL'], [21, 22, 'LTL'],
  [22, 4, 'LssLkWWkkkkLsssAL'], [22, 23, 'L'],
  [23, 5, 'LLKkKkKkKkKLLLL'], [23, 19, 'BL'],
  [24, 5, 'LKkKkKkKkKkKL'], [24, 19, 'LBL'],
  [25, 5, 'LLLLLLLLLLLLL'], [25, 19, 'LBL'],
  [26, 7, 'LsSL.LssSL'], [26, 20, 'LBBL'],
  [27, 7, 'LsSL.LssSL'], [27, 20, 'LBAL'],
  [28, 7, 'LgGL.LggGL'], [28, 20, 'LBBAL'],
  [29, 5, 'LzrRL'], [29, 12, 'LzrrRL'], [29, 21, 'LBBAL'],
  [30, 4, 'LWWWWL'], [30, 11, 'LWWWWWL'], [30, 21, 'LBAL'],
  [31, 4, 'LLLLLL'], [31, 11, 'LLLLLLL'], [31, 22, 'LL'],
];
const blank = () => Array.from({ length: S }, () => Array(S).fill('.'));
function stampRows(g, list, dy = 0, dx = 0) { for (const [y, x, str] of list) [...str].forEach((ch, i) => { const Y = y + dy, X = x + i + dx; if (Y >= 0 && Y < S && X >= 0 && X < S) g[Y][X] = ch; }); }

const base = blank(); stampRows(base, BASE);
// zonas animables
const isHead = (x, y) => y <= 16 && x <= 20 && !(y <= 2 && x >= 13 && x <= 15);
const isAhoge = (x, y) => y <= 2 && x >= 13 && x <= 15;
const isTail = (x, y) => x >= 20 && y >= 11 && y <= 22 && 'LTj'.includes(base[y][x]);

function frame(f) {
  const headDown = [0, 0, 0, 1, 1, 1, 0, 0][f];
  const tailDx = [0, 0, 0, 0, 1, 1, 1, 0][f];
  const ahogeDx = [0, 0, 0, 0, 0, 1, 1, 0][f];
  const g = blank();
  // cuerpo (todo lo que no se mueve)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const c = base[y][x]; if (c === '.' || isHead(x, y) || isAhoge(x, y) || isTail(x, y)) continue;
    g[y][x] = c;
  }
  // coleta (se mece, más abajo más)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (isTail(x, y)) g[y][x + (y >= 15 ? tailDx : 0)] = base[y][x];
  // cabeza (baja 1 px al respirar) y ahoge con retraso
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const c = base[y][x]; if (c === '.') continue;
    if (isHead(x, y)) g[y + headDown][x] = c;
    if (isAhoge(x, y)) g[y + headDown][x + ahogeDx] = c;
  }
  if (f === 7) { // parpadeo
    const y0 = 10 + headDown;
    for (const x of [8, 9, 12, 13, 14, 15]) { g[y0][x] = 's'; g[y0 + 1][x] = 'L'; g[y0 + 2][x] = 's'; }
    g[y0 + 2][15] = 's';
  }
  return g;
}

// ---------------------------------------------------------------- export
const rgb = ch => { const h = PAL[ch]; return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; };
function sheet(frames, scale, bg) {
  const W = S * frames.length * scale, H = S * scale, d = new Uint8Array(W * H * 4);
  frames.forEach((g, fi) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const ch = g[y][x]; let c = ch === '.' ? bg : rgb(ch); if (!c) continue;
      if (ch !== '.' && !PAL[ch]) throw new Error(`color '${ch}' en (${x},${y})`);
      for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) { const i = ((y * scale + sy) * W + (fi * S + x) * scale + sx) * 4; d.set(c, i); d[i + 3] = 255; }
    }
  });
  return { W, H, d };
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type, 'ascii'), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, c]); }
function writePNG(file, { W, H, d }) {
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) Buffer.from(d.buffer, d.byteOffset + y * W * 4, W * 4).copy(raw, y * (W * 4 + 1) + 1);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
function lzw(idx, minCode) {
  const clear = 1 << minCode, eoi = clear + 1, out = [];
  let size = minCode + 1, next = eoi + 1, dict = new Map(), cur = 0, bits = 0, clearing = false;
  const emit = code => { cur |= code << bits; bits += size; while (bits >= 8) { out.push(cur & 255); cur >>>= 8; bits -= 8; } if (clearing) { size = minCode + 1; clearing = false; } else if (next > (1 << size) - 1 && size < 12) size++; };
  emit(clear); let prefix = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const k = idx[i], key = prefix * 256 + k;
    if (dict.has(key)) { prefix = dict.get(key); continue; }
    emit(prefix);
    if (next < 4096) dict.set(key, next++); else { clearing = true; emit(clear); dict = new Map(); next = eoi + 1; }
    prefix = k;
  }
  emit(prefix); emit(eoi); if (bits > 0) out.push(cur & 255); return out;
}
function writeGIF(file, frames, scale, delayCs) {
  const keys = Object.keys(PAL), index = Object.fromEntries(keys.map((k, i) => [k, i + 1]));
  const W = S * scale, H = S * scale, bytes = [], u16 = v => [v & 255, v >> 8];
  bytes.push(...Buffer.from('GIF89a'), ...u16(W), ...u16(H), 0xf7, 0, 0);
  for (let i = 0; i < 256; i++) bytes.push(...(i >= 1 && i <= keys.length ? rgb(keys[i - 1]) : [0, 0, 0]));
  bytes.push(0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0);
  for (const g of frames) {
    bytes.push(0x21, 0xf9, 4, 0b00001001, ...u16(delayCs), 0, 0, 0x2c, 0, 0, 0, 0, ...u16(W), ...u16(H), 0);
    const idx = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const ch = g[(y / scale) | 0][(x / scale) | 0]; idx[y * W + x] = ch === '.' ? 0 : index[ch]; }
    const data = lzw(idx, 8); bytes.push(8);
    for (let i = 0; i < data.length; i += 255) { const blk = data.slice(i, i + 255); bytes.push(blk.length, ...blk); }
    bytes.push(0);
  }
  bytes.push(0x3b); fs.writeFileSync(file, Buffer.from(bytes));
}

const NF = 8, frames = [...Array(NF)].map((_, f) => frame(f));
writePNG(path.join(OUT, 'zenith_idle32_sheet.png'), sheet(frames, 1, null));
writePNG(path.join(OUT, 'zenith_idle32_sheet_x8.png'), sheet(frames, 8, [150, 150, 144]));
writeGIF(path.join(OUT, 'zenith_idle32.gif'), frames, 8, 15);
console.log(`${NF} frames de ${S}x${S}`);
