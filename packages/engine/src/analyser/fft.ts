// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

/** Twiddles, window, bit reversal and work buffers per size, reused across calls (one analysis runs at a time per worker). */
interface Plan { cos: Float64Array; sin: Float64Array; hann: Float64Array; rev: Uint32Array; re: Float64Array; im: Float64Array }
const plans = new Map<number, Plan>();

function plan(n: number): Plan {
  let p = plans.get(n);
  if (p) return p;
  if (n < 2 || (n & (n - 1)) !== 0) throw new RangeError('FFT size must be a power of two');
  const bits = Math.log2(n);
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r = (r << 1) | ((i >> b) & 1);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = -Math.sin((2 * Math.PI * i) / n);
  }
  const hann = Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  p = { cos, sin, hann, rev, re: new Float64Array(n), im: new Float64Array(n) };
  plans.set(n, p);
  return p;
}

/** Hann-windowed radix-2 FFT; returns |X[k]| for k = 0..N/2, scaled so a full-scale sine reads about 1. */
export function fftMagnitudes(frame: Float32Array): Float32Array {
  const n = frame.length;
  const { cos, sin, hann, rev, re, im } = plan(n);
  im.fill(0); // re is fully rewritten below: rev is a permutation
  for (let i = 0; i < n; i++) re[rev[i]!] = frame[i]! * hann[i]!;
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let j = 0; j < half; j++) {
        const wr = cos[j * step]!, wi = sin[j * step]!;
        const a = start + j, b = a + half;
        const tr = re[b]! * wr - im[b]! * wi, ti = re[b]! * wi + im[b]! * wr;
        re[b] = re[a]! - tr; im[b] = im[a]! - ti;
        re[a] = re[a]! + tr; im[a] = im[a]! + ti;
      }
    }
  }
  const out = new Float32Array(n / 2 + 1), scale = 4 / n; // Hann coherent gain is 1/2
  for (let k = 0; k <= n / 2; k++) out[k] = Math.sqrt(re[k]! * re[k]! + im[k]! * im[k]!) * scale;
  return out;
}
