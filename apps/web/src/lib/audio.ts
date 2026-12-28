// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { createAudioEngine } from '@tonic/engine';
import { useSyncExternalStore } from 'react';

export const audio = createAudioEngine({
  contextFactory: () => new AudioContext({ latencyHint: 'interactive' }),
  fetchBuffer: async (url) => {
    // A hung request would leave practice on "Loading sounds…". The limit covers the body too. The 30 files (2.0 MB)
    // are fetched at once, so 60 s lets through any connection from about 270 kbit/s.
    const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    return res.arrayBuffer();
  },
});

export const useAudioState = () => useSyncExternalStore(audio.subscribe, audio.getState);
