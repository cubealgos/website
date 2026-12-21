// SPDX-License-Identifier: Apache-2.0
// Zip reading and SHA-256 for the viewer: the central directory is parsed here, DEFLATE is inflated with the
// browser's DecompressionStream, and hashes use Web Crypto (with a small fallback where it is unavailable).
(function (AP) {
  'use strict';

  class PackageError extends Error {
    constructor(rule, message, details) {
      super(message);
      this.rule = rule;          // Limits, Structure, Manifest, Hashes (section 6 of the format)
      this.details = details || [];
    }
  }
  AP.PackageError = PackageError;

  // Read the central directory. Names are kept as raw strings; the path rules are applied by the verifier.
  AP.readZipDirectory = function (buf) {
    const v = new DataView(buf);
    const n = buf.byteLength;
    let eocd = -1;
    for (let i = n - 22; i >= Math.max(0, n - 22 - 0xffff); i--) {
      if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new PackageError('Structure', 'not a zip file: no end of central directory');
    const count = v.getUint16(eocd + 10, true);
    const cdSize = v.getUint32(eocd + 12, true);
    const cdOff = v.getUint32(eocd + 16, true);
    if (v.getUint16(eocd + 4, true) !== 0 || v.getUint16(eocd + 6, true) !== 0 || count === 0xffff ||
        cdOff === 0xffffffff) {
      throw new PackageError('Structure', 'not a zip file this reader accepts (multi-disk or Zip64)');
    }
    if (cdOff + cdSize > eocd) throw new PackageError('Structure', 'not a zip file: central directory out of range');
    const dec = new TextDecoder('utf-8', { fatal: false });
    const entries = [];
    let p = cdOff;
    for (let k = 0; k < count; k++) {
      if (p + 46 > n || v.getUint32(p, true) !== 0x02014b50) {
        throw new PackageError('Structure', 'not a zip file: broken central directory');
      }
      const nameLen = v.getUint16(p + 28, true);
      const extraLen = v.getUint16(p + 30, true);
      const commentLen = v.getUint16(p + 32, true);
      const name = dec.decode(new Uint8Array(buf, p + 46, nameLen));
      entries.push({
        name: name,
        flags: v.getUint16(p + 8, true),
        method: v.getUint16(p + 10, true),
        compressedSize: v.getUint32(p + 20, true),
        size: v.getUint32(p + 24, true),
        localOffset: v.getUint32(p + 42, true),
        isDir: name.endsWith('/'),
      });
      p += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  };

  async function inflateRaw(bytes, limit) {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(bytes).catch(function () {});
    writer.close().catch(function () {});
    const reader = ds.readable.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const r = await reader.read();
      if (r.done) break;
      total += r.value.length;
      if (total > limit) {
        reader.cancel().catch(function () {});
        throw new Error('inflates beyond its stated size');
      }
      chunks.push(r.value);
    }
    const out = new Uint8Array(total);
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }

  // The uncompressed content of one entry; never more bytes than the directory states.
  AP.readZipEntry = async function (buf, e) {
    const v = new DataView(buf);
    const p = e.localOffset;
    if (p + 30 > buf.byteLength || v.getUint32(p, true) !== 0x04034b50) {
      throw new PackageError('Structure', e.name + ': broken local header');
    }
    const start = p + 30 + v.getUint16(p + 26, true) + v.getUint16(p + 28, true);
    if (start + e.compressedSize > buf.byteLength) throw new PackageError('Structure', e.name + ': truncated');
    const raw = new Uint8Array(buf, start, e.compressedSize);
    if (e.method === 0) return raw.slice();
    try {
      return await inflateRaw(raw, e.size);
    } catch (err) {
      throw new PackageError('Structure', e.name + ': cannot be inflated (' + err.message + ')');
    }
  };

  // ------------------------------------------------------------------ SHA-256

  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);

  // Plain SHA-256 for pages served without a secure context, where crypto.subtle is absent.
  function sha256Fallback(data) {
    const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const len = data.length;
    const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
    padded.set(data);
    padded[len] = 0x80;
    const dv = new DataView(padded.buffer);
    dv.setUint32(padded.length - 8, Math.floor(len / 0x20000000), false);
    dv.setUint32(padded.length - 4, (len << 3) >>> 0, false);
    const w = new Uint32Array(64);
    const rotr = function (x, r) { return (x >>> r) | (x << (32 - r)); };
    for (let off = 0; off < padded.length; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + 4 * i, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (let i = 0; i < 64; i++) {
        const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
        const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
    }
    return Array.from(h, function (x) { return x.toString(16).padStart(8, '0'); }).join('');
  }
  AP.sha256Fallback = sha256Fallback;

  AP.sha256hex = async function (data) {
    if (globalThis.crypto && crypto.subtle) {
      const d = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
      return Array.from(d, function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    }
    return sha256Fallback(data);
  };
})(window.AP = window.AP || {});
