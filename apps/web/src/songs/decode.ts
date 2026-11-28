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

/** The file as mono at 11025 Hz, for the waveform now and the analyser later. Playback decodes its own full-rate copy. */
export async function decodeSong(file: Blob): Promise<{ samples: Float32Array; sr: typeof SR; durationSec: number }> {
  if (file.size > MAX_BYTES) throw new SongError('too-big');
  let decoded: AudioBuffer;
  try {
    // decodeAudioData resamples to its context's rate, so decoding in an 11025 Hz context never holds a
    // full-rate copy: a 10-minute 44.1 kHz stereo song would be ~210 MB, here it is ~53 MB.
    decoded = await new OfflineAudioContext(1, 1, SR).decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new SongError('unreadable');
  }
  if (!(decoded.length > 0)) throw new SongError('unreadable');
  if (decoded.duration > MAX_SECONDS) throw new SongError('too-long');
  // Rendering into one channel downmixes (the speaker rules average the channels).
  const ctx = new OfflineAudioContext(1, decoded.length, SR);
  const src = ctx.createBufferSource();
  src.buffer = decoded;
  src.connect(ctx.destination);
  src.start();
  const out = await ctx.startRendering();
  return { samples: out.getChannelData(0), sr: SR, durationSec: decoded.duration };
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
