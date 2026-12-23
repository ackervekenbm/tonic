// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

export const MAX_BYTES = 50 * 1024 * 1024;
export const MAX_SECONDS = 600;
export const SR = 11025;
const COLUMNS = 600;

export type SongErrorCode = 'too-big' | 'too-long' | 'unreadable';
export class SongError extends Error {
  constructor(readonly code: SongErrorCode) {
    super(code);
  }
}

// WAV, FLAC and MP4 store their length. For an MP3 (or raw AAC) the browser may only guess it from the first frames: a
// 5-minute file read as 49. No such file under 10 minutes passes this size, at 320 kbps.
const STORES_LENGTH = /wav|flac|mp4|m4a/;
const MAX_MP3_BYTES = (MAX_SECONDS * 320_000) / 8;
const HEADER_MS = 2000;

/** The length the file's header gives, in seconds; NaN when the browser has none to give in time. */
function headerSeconds(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const el = document.createElement('audio');
    const url = URL.createObjectURL(file);
    const done = () => {
      clearTimeout(timer);
      resolve(el.duration);
      el.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
    const timer = setTimeout(done, HEADER_MS);
    el.onloadedmetadata = el.onerror = done;
    el.preload = 'metadata';
    el.src = url;
  });
}

/** The file as mono at 11025 Hz, for the waveform now and the analyser later. Playback streams the file itself. */
export async function decodeSong(file: Blob): Promise<{ samples: Float32Array; sr: typeof SR; durationSec: number }> {
  if (file.size > MAX_BYTES) throw new SongError('too-big');
  // Decoding an hour of audio takes hundreds of MB, so a song surely too long stops here; near the limit the exact check below decides.
  if ((await headerSeconds(file)) > MAX_SECONDS + 5 && (STORES_LENGTH.test(file.type) || file.size > MAX_MP3_BYTES)) throw new SongError('too-long');
  // Older WebKit refuses offline contexts under 22050 Hz: decode at twice the rate and halve it below.
  let rate: number = SR;
  let probe: OfflineAudioContext;
  try {
    probe = new OfflineAudioContext(1, 1, SR);
  } catch {
    rate = SR * 2;
    probe = new OfflineAudioContext(1, 1, rate);
  }
  let decoded: AudioBuffer;
  try {
    // decodeAudioData returns the audio at the context's rate. The browser may decode at the file's rate and
    // resample, so a full-rate copy can exist while this runs, but only the low-rate result is kept.
    decoded = await probe.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new SongError('unreadable');
  }
  if (!(decoded.length > 0)) throw new SongError('unreadable');
  if (decoded.duration > MAX_SECONDS) throw new SongError('too-long');
  // Rendering into one channel downmixes (the speaker rules average the channels).
  const ctx = new OfflineAudioContext(1, decoded.length, rate);
  const src = ctx.createBufferSource();
  src.buffer = decoded;
  src.connect(ctx.destination);
  src.start();
  const mono = (await ctx.startRendering()).getChannelData(0);
  return { samples: rate === SR ? mono : halve(mono), sr: SR, durationSec: decoded.duration };
}

/** 22050 to 11025 Hz: the mean of each pair, a plain low-pass before dropping every other sample. */
function halve(x: Float32Array): Float32Array {
  const out = new Float32Array(Math.floor(x.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = (x[2 * i]! + x[2 * i + 1]!) / 2;
  return out;
}

/** Min/max pairs over 600 columns (1200 values), stored with the song so the waveform never re-decodes. */
export function peaks(samples: Float32Array, columns = COLUMNS): Float32Array {
  const out = new Float32Array(columns * 2);
  for (let c = 0; c < columns; c++) {
    const from = Math.floor((c * samples.length) / columns);
    const to = Math.max(from + 1, Math.floor(((c + 1) * samples.length) / columns));
    let min = 0;
    let max = 0;
    for (let i = from; i < to && i < samples.length; i++) {
      const v = samples[i]!;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    out[c * 2] = min;
    out[c * 2 + 1] = max;
  }
  return out;
}
