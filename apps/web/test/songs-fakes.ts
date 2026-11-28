import { vi } from 'vitest';

/** Stubs OfflineAudioContext: decodeAudioData gives `duration` seconds (or rejects), rendering a sine. */
export function stubDecoder({ duration = 3, fail = false } = {}) {
  const made: Fake[] = [];
  class Fake {
    destination = {};
    constructor(
      readonly channels: number,
      readonly length: number,
      readonly sampleRate: number,
    ) {
      made.push(this);
    }
    async decodeAudioData() {
      if (fail) throw new DOMException('Unable to decode audio data', 'EncodingError');
      return { duration, length: Math.round(duration * this.sampleRate), numberOfChannels: 2 };
    }
    createBufferSource = () => ({ buffer: null, connect() {}, start() {} });
    startRendering = async () => ({ getChannelData: () => Float32Array.from({ length: this.length }, (_, i) => Math.sin(i / 10)) });
  }
  vi.stubGlobal('OfflineAudioContext', Fake);
  return made;
}
