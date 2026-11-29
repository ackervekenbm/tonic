// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { vi } from 'vitest';

/** Stubs OfflineAudioContext: decodeAudioData waits for `wait`, then gives `duration` seconds (or rejects); rendering gives a sine. Rates under `minRate` throw. */
export function stubDecoder({ duration = 3, fail = false, minRate = 0, wait = Promise.resolve() as Promise<unknown> } = {}) {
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
  return made;
}
