// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { createAudioEngine } from '@tonic/engine';
import { useSyncExternalStore } from 'react';

export const audio = createAudioEngine({
  contextFactory: () => new AudioContext({ latencyHint: 'interactive' }),
  fetchBuffer: async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    return res.arrayBuffer();
  },
});

export const useAudioState = () => useSyncExternalStore(audio.subscribe, audio.getState);
