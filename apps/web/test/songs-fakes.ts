// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { vi } from 'vitest';

/** Stubs what decodeSong uses. An audio element's header says `header` seconds (null: it never answers). OfflineAudioContext: decodeAudioData waits for `wait`, then gives `duration` seconds (or rejects); rendering gives a sine. Rates under `minRate` throw. */
export function stubDecoder({ duration = 3, header = duration as number | null, fail = false, minRate = 0, wait = Promise.resolve() as Promise<unknown> } = {}) {
  const made: Fake[] = [];
  class Fake {
    destination = {};
    constructor(
      readonly channels: number,
      readonly length: number,
      readonly sampleRate: number,
    ) {
      if (sampleRate < minRate) throw new DOMException('sample rate not supported', 'NotSupportedError');
      made.push(this);
    }
    async decodeAudioData() {
      await wait;
      if (fail) throw new DOMException('Unable to decode audio data', 'EncodingError');
      return { duration, length: Math.round(duration * this.sampleRate), numberOfChannels: 2 };
    }
    createBufferSource = () => ({ buffer: null, connect() {}, start() {} });
    startRendering = async () => ({ getChannelData: () => Float32Array.from({ length: this.length }, (_, i) => Math.sin(i / 10)) });
  }
  vi.stubGlobal('OfflineAudioContext', Fake);
  // jsdom loads no media: setting src answers with the header's length.
  Object.assign(URL, { createObjectURL: () => 'blob:song', revokeObjectURL() {} });
  Object.defineProperty(HTMLMediaElement.prototype, 'duration', { get: () => header ?? NaN, configurable: true });
  Object.defineProperty(HTMLMediaElement.prototype, 'src', {
    get(this: HTMLMediaElement) {
      return this.getAttribute('src') ?? '';
    },
    set(this: HTMLMediaElement, url: string) {
      this.setAttribute('src', url);
      if (header !== null) queueMicrotask(() => this.dispatchEvent(new Event('loadedmetadata')));
    },
    configurable: true,
  });
  return made;
}
