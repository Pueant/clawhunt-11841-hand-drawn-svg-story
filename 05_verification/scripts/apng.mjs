// Tiny PNG decoder (8-bit RGB/RGBA, non-interlaced) and APNG encoder on top of node:zlib — no image library.
// Used by demo_apng.mjs to turn headless-Chromium screenshots into one looping animated PNG.
import { deflateSync, inflateSync } from "node:zlib";

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
export const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function unfilter(type, line, prev, bpp) {
  for (let i = 0; i < line.length; i++) {
    const a = i >= bpp ? line[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
    let x = line[i];
    if (type === 1) x += a;
    else if (type === 2) x += b;
    else if (type === 3) x += (a + b) >> 1;
    else if (type === 4) {
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      x += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
    }
    line[i] = x & 255;
  }
}

/** @returns {{ width: number, height: number, data: Buffer }} RGBA pixels */
export function decodePng(buf) {
  if (!buf.subarray(0, 8).equals(SIG)) throw new Error("not a PNG");
  let off = 8, width = 0, height = 0, channels = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString("latin1", off + 4, off + 8), data = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      if (data[8] !== 8 || data[12] !== 0 || (data[9] !== 6 && data[9] !== 2)) throw new Error(`unsupported PNG: depth ${data[8]} type ${data[9]} interlace ${data[12]}`);
      channels = data[9] === 6 ? 4 : 3;
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels, out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride), p = 0;
  for (let y = 0; y < height; y++) {
    const line = Buffer.from(raw.subarray(p + 1, p + 1 + stride));
    unfilter(raw[p], line, prev, channels);
    p += 1 + stride;
    for (let x = 0; x < width; x++) {
      const s = x * channels, d = (y * width + x) * 4;
      out[d] = line[s]; out[d + 1] = line[s + 1]; out[d + 2] = line[s + 2]; out[d + 3] = channels === 4 ? line[s + 3] : 255;
    }
    prev = line;
  }
  return { width, height, data: out };
}

const chunk = (type, data) => {
  const len = Buffer.alloc(4), td = Buffer.concat([Buffer.from(type, "latin1"), data]), crc = Buffer.alloc(4);
  len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const fcTL = (seq, w, h, delayMs) => {
  const b = Buffer.alloc(26);
  b.writeUInt32BE(seq, 0); b.writeUInt32BE(w, 4); b.writeUInt32BE(h, 8); b.writeUInt32BE(0, 12); b.writeUInt32BE(0, 16);
  b.writeUInt16BE(Math.max(1, Math.round((delayMs / 1000) * 60)), 20); b.writeUInt16BE(60, 22);   // delay in 1/60 s
  b[24] = 0; b[25] = 0;                                                                         // dispose none, blend source
  return b;
};
// Rows are stored RGB with the best of the five PNG filters per scanline (minimum sum of absolute values).
const rawFrame = (f) => {
  const w = f.width, stride = w * 3, out = Buffer.alloc((stride + 1) * f.height);
  const cur = Buffer.alloc(stride), prev = Buffer.alloc(stride), best = Buffer.alloc(stride), cand = Buffer.alloc(stride);
  for (let y = 0; y < f.height; y++) {
    for (let x = 0; x < w; x++) f.data.copy(cur, x * 3, (y * w + x) * 4, (y * w + x) * 4 + 3);
    let bestSum = Infinity, bestType = 0;
    for (let t = 0; t < 5; t++) {
      let sum = 0;
      for (let i = 0; i < stride; i++) {
        const a = i >= 3 ? cur[i - 3] : 0, b = prev[i], c = i >= 3 ? prev[i - 3] : 0;
        let v = cur[i];
        if (t === 1) v -= a; else if (t === 2) v -= b; else if (t === 3) v -= (a + b) >> 1;
        else if (t === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v -= pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
        cand[i] = v & 255; sum += Math.min(v & 255, 256 - (v & 255));
      }
      if (sum < bestSum) { bestSum = sum; bestType = t; cand.copy(best); }
    }
    out[y * (stride + 1)] = bestType; best.copy(out, y * (stride + 1) + 1, 0, stride);
    cur.copy(prev);
  }
  return out;
};

/** frames: decodePng results of equal size; delayMs: per-frame display time; loops forever. */
export function encodeApng(frames, delayMs) {
  const { width, height } = frames[0];
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;            // 8-bit RGB
  const actl = Buffer.alloc(8);
  actl.writeUInt32BE(frames.length, 0); actl.writeUInt32BE(0, 4);
  const parts = [SIG, chunk("IHDR", ihdr), chunk("acTL", actl), chunk("fcTL", fcTL(0, width, height, delayMs[0])), chunk("IDAT", deflateSync(rawFrame(frames[0]), { level: 9 }))];
  let seq = 1;
  for (let i = 1; i < frames.length; i++) {
    parts.push(chunk("fcTL", fcTL(seq++, width, height, delayMs[i])));
    const seqBuf = Buffer.alloc(4);
    seqBuf.writeUInt32BE(seq++);
    parts.push(chunk("fdAT", Buffer.concat([seqBuf, deflateSync(rawFrame(frames[i]), { level: 9 })])));
  }
  parts.push(chunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(parts);
}
