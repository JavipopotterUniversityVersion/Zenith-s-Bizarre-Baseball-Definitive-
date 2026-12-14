'use strict';
// Zenith sentada (pixel art, escala del sprite del juego). Uso: node build.js
// Salida: zenith_sitting.gif (x6), zenith_sitting_sheet.png (1x, con caja), zenith_sitting_sheet_nocrate.png, zenith_sitting_sheet_x6.png
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const OUT = __dirname;
const SRC = path.join(__dirname, '..', '..', 'Assets', 'Sprites', 'Entities', 'Zenith_Original.png');

// ---------------------------------------------------------------- PNG io
function readPNG(f) {
  const b = fs.readFileSync(f); let p = 8, w, h, ct, idat = [], plte, trns;
  while (p < b.length) {
    const l = b.readUInt32BE(p), t = b.toString('ascii', p + 4, p + 8), d = b.slice(p + 8, p + 8 + l);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8) throw new Error('bit depth'); }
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
function writePNG(file, w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

// ---------------------------------------------------------------- paleta (la del sprite original)
const PAL = {
  A: '453830', B: 'b9a581', C: 'a07365', D: 'bba27f', E: '6a2b35', F: 'e67569', G: '284864', H: 'ba5876', I: 'ffe1be', J: '000000',
  K: '71b3d1', L: 'ddaa93', M: '36211d', N: '533833', O: '182538', P: '3f3b3c', Q: '51483b', R: '5a9aaf', S: '517ca0', T: 'ffffff',
  U: 'afa2b7', V: '273a57', W: '0d141f', X: '161e29', Y: '233040', Z: '232637', a: '615849', b: '625949', c: 'f3d8ff', d: '501d2d',
  e: 'c44b4b', f: '92315e', g: '3c1628',
};
const HEX2CH = Object.fromEntries(Object.entries(PAL).map(([k, v]) => [v, k]));

// ---------------------------------------------------------------- canvas de caracteres
const CW = 40, CH = 62;
const blank = () => Array.from({ length: CH }, () => Array(CW).fill('.'));
function stamp(cv, x, y, rows) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.' && cv[y + j] && x + i >= 0 && x + i < CW) cv[y + j][x + i] = ch; })); }

// -- cabeza y coletas sacadas del Idle_0 del juego (sin el bate)
const src = readPNG(SRC);
const IX = 146, IY = 0, IW = 30, IH = 61; // Zenith_Idle_0
const idle = [];
for (let y = 0; y < IH; y++) {
  let s = '';
  for (let x = 0; x < IW; x++) {
    const i = ((IY + y) * src.w + IX + x) * 4;
    if (src.d[i + 3] < 128) { s += '.'; continue; }
    const hx = [...src.d.slice(i, i + 3)].map(v => v.toString(16).padStart(2, '0')).join('');
    s += HEX2CH[hx] || '?';
  }
  idle.push(s);
}
const BAT = new Set(['A', 'B', 'C', 'D']);
const HEAD = idle.slice(5, 20).map(r => [...r].map(ch => (BAT.has(ch) ? '.' : ch)).join(''));      // filas 5..19
const TAIL_R = idle.slice(20, 37).map(r => r.slice(25, 30));                                       // coleta derecha, limpia
const TAIL_L = TAIL_R.map(r => [...r].reverse().join(''));                                          // la izquierda tenía el bate encima
const HX = 5, HY = 2; // idle (c, r) -> canvas (c+5, r-3)

// -- caja de madera (asiento)
const CRATE = (() => {
  const W = 34, rows = [];
  rows.push('.' + 'A'.repeat(W - 2) + '.');
  rows.push('A' + 'B'.repeat(W - 2) + 'A');
  rows.push('A' + [...Array(W - 2)].map((_, i) => (i % 12 === 1 ? 'D' : 'B')).join('') + 'A');
  rows.push('A' + 'C'.repeat(W - 2) + 'A');
  rows.push('A'.repeat(W));
  for (let r = 0; r < 20; r++) {
    let mid;
    if (r === 19) { rows.push('A'.repeat(W)); continue; }
    if (r % 5 === 4) mid = 'A'.repeat(W - 8);
    else mid = [...Array(W - 8)].map((_, i) => ((r % 5 === 1 && (i === 1 || i === W - 10)) ? 'A' : ((i * 7 + r * 3) % 23 === 0 ? 'Q' : 'C'))).join('');
    rows.push('ABCA' + mid + 'ACQA');
  }
  return rows;
})();
const CRATE_X = 3, CRATE_Y = 35;

// -- torso + brazos (24 de ancho, centro en x=19.5 del canvas)
const TORSO = [
  '..........NIIN..........', // 17
  '........OOTIITOO........',
  '....PPPGOTOIIOTOGPPP....',
  '...PTTTGRRGTTGRRGTTTP...', // 20
  '..PTTTUGRRGTTGRRGUTTTP..',
  '..PTTUPGSRGTTGRSGPUTTP..',
  '..PTTUPGSRGTTGRSGPUTTP..',
  '..PTTUPGSRGTTGRSGPUTTP..',
  '..PTTUPGSRGTTGRSGPUTTP..', // 25
  '..PTTUPGSRGTTGRSGPUTTP..',
  '..PTTUPGSSGTTGSSGPUTTP..',
  '..PUTUPGSSGTTGSSGPUTUP..',
  '..PUTUPVSSGTTGSSVPUTUP..',
  '..PUUUPVVVGTTGVVVPUUUP..', // 30
  '..POOOPOOOOOOOOOOPOOOP..',
  '..PTTTPOTTTTTTTTOPTTTP..',
  '..QIIQ.OOOOOOOOOO.QIIQ..',
];
const HANDS = [ // encima de la falda
  '..QIIQ............QIIQ..', // 33
  '.QIIIIQ..........QIIIIQ.',
  '..QQQQ............QQQQ..',
];
const SKIRT = [
  '......XYYZYYYYZYYX......', // 33
  '.....XYZYYZYYZYYZYX.....',
  '....XYZYYZYYYYZYYZYX....',
  '....XZYZZYZZZZYZZYZX....',
  '.....XXXXXXXXXXXXXX.....', // 37
];
// pierna apoyada en la caja (rodilla arriba, pie sobre la tapa)
const RAISED = [
  '..............bbbbb.....', // 24
  '.............bIIIIIb....',
  '............bLIIIIIIb...',
  '............bLIIIIIIb...',
  '............bLLIIIILb...',
  '.............bLIIILb....',
  '.............bLIIILb....', // 30
  '.............bLIIILb....',
  '.............PcccccP....',
  '.............PTTTTTP....',
  '.............PTTTTTP....',
  '.............ddddddd....', // 35
  '............deTeeeTed...',
  '............deeeeeeed...',
  '............dfffffffd...',
  '.............ggggggg....', // 39
];
const BX = 8; // x del canvas para TORSO/SKIRT/RAISED

// zapatilla colgando (la del sprite original)
const SHOE = idle.slice(54, 61).map(r => r.slice(6, 13));

function drawDangle(cv, sway) {
  const top = 38, bottom = 55, dx = r => Math.round(sway * (r - top) / (bottom - top));
  for (let r = top; r <= 48; r++) {
    const knee = r <= 39, w = knee ? 6 : 5, cx = 16.5 + dx(r);
    const x0 = Math.round(cx - w / 2), row = [];
    for (let i = 0; i < w; i++) {
      let ch;
      if (r <= 45) ch = i === 0 || i === w - 1 ? 'b' : (i === w - 2 ? 'L' : 'I');
      else ch = i === 0 || i === w - 1 ? 'P' : (r === 48 ? 'c' : 'T');
      row.push(ch);
    }
    stamp(cv, x0, r, [row.join('')]);
  }
  stamp(cv, Math.round(16.5 + dx(52) - 2.5), 49, SHOE);
}

// ---------------------------------------------------------------- frames
const NF = 12;
function frame(f, withCrate) {
  const cv = blank(), ph = 2 * Math.PI * f / NF;
  const sway = Math.round(2.5 * Math.sin(ph));
  const bob = [2, 3, 4, 8, 9, 10].includes(f) ? 1 : 0;      // cabeceo al ritmo de la pierna
  const tailDx = Math.round(Math.sin(ph - 1.2) * 0.9);
  if (withCrate) stamp(cv, CRATE_X, CRATE_Y, CRATE);
  // coletas (la punta se mece)
  TAIL_R.forEach((r, j) => { const y = HY + 15 + j + bob, k = j >= 7 ? tailDx : 0; stamp(cv, HX + 25 + k, y, [r]); });
  TAIL_L.forEach((r, j) => { const y = HY + 15 + j + bob, k = j >= 7 ? tailDx : 0; stamp(cv, HX + k, y, [r]); });
  stamp(cv, BX, 17, TORSO);
  stamp(cv, BX, 33, SKIRT);
  stamp(cv, BX, 33, HANDS);
  drawDangle(cv, sway);
  stamp(cv, BX, 24, RAISED);
  // cabeza (+ parpadeo)
  let head = HEAD.map(r => r);
  if (f === 6) {
    head = head.map((r, j) => {
      const a = [...r];
      if (j === 9) { a[12] = 'I'; a[17] = 'I'; }
      if (j === 10) for (const c of [11, 12, 13, 16, 17, 18]) a[c] = 'N';
      return a.join('');
    });
  }
  stamp(cv, HX, HY + bob, head);
  return cv;
}

// ---------------------------------------------------------------- export
const rgbOf = ch => { const h = PAL[ch]; return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
function sheet(frames, scale) {
  const W = CW * frames.length * scale, H = CH * scale, img = new Uint8Array(W * H * 4);
  frames.forEach((cv, fi) => {
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const ch = cv[y][x]; if (ch === '.') continue;
      if (!PAL[ch]) throw new Error(`color desconocido '${ch}' en (${x},${y})`);
      const c = rgbOf(ch);
      for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
        const i = ((y * scale + sy) * W + (fi * CW + x) * scale + sx) * 4; img[i] = c[0]; img[i + 1] = c[1]; img[i + 2] = c[2]; img[i + 3] = 255;
      }
    }
  });
  return { W, H, img };
}
// GIF89a con LZW propio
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
    if (next < 4096) dict.set(key, next++);
    else { clearing = true; emit(clear); dict = new Map(); next = eoi + 1; }
    prefix = k;
  }
  emit(prefix); emit(eoi);
  if (bits > 0) out.push(cur & 255);
  return out;
}
function writeGIF(file, frames, scale, delayCs) {
  const keys = Object.keys(PAL), index = Object.fromEntries(keys.map((k, i) => [k, i + 1])); // 0 = transparente
  const W = CW * scale, H = CH * scale, bytes = [];
  const u16 = v => [v & 255, v >> 8];
  bytes.push(...Buffer.from('GIF89a'), ...u16(W), ...u16(H), 0xf7, 0, 0); // tabla global de 256
  for (let i = 0; i < 256; i++) bytes.push(...(i >= 1 && i <= keys.length ? rgbOf(keys[i - 1]) : [0, 0, 0]));
  bytes.push(0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0);
  for (const cv of frames) {
    bytes.push(0x21, 0xf9, 4, 0b00001001, ...u16(delayCs), 0, 0); // disposal 2, transparente idx 0
    bytes.push(0x2c, 0, 0, 0, 0, ...u16(W), ...u16(H), 0);
    const idx = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const ch = cv[(y / scale) | 0][(x / scale) | 0]; idx[y * W + x] = ch === '.' ? 0 : index[ch]; }
    const data = lzw(idx, 8);
    bytes.push(8);
    for (let i = 0; i < data.length; i += 255) { const blk = data.slice(i, i + 255); bytes.push(blk.length, ...blk); }
    bytes.push(0);
  }
  bytes.push(0x3b);
  fs.writeFileSync(file, Buffer.from(bytes));
}

const frames = [...Array(NF)].map((_, f) => frame(f, true));
const framesNC = [...Array(NF)].map((_, f) => frame(f, false));
let s = sheet(frames, 1); writePNG(path.join(OUT, 'zenith_sitting_sheet.png'), s.W, s.H, s.img);
s = sheet(framesNC, 1); writePNG(path.join(OUT, 'zenith_sitting_sheet_nocrate.png'), s.W, s.H, s.img);
s = sheet(frames, 6); writePNG(path.join(OUT, 'zenith_sitting_sheet_x6.png'), s.W, s.H, s.img);
writeGIF(path.join(OUT, 'zenith_sitting.gif'), frames, 6, 11);
console.log(`${NF} frames de ${CW}x${CH} px`);
