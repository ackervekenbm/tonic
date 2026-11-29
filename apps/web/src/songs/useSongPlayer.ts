// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { useCallback, useEffect, useRef, useState } from 'react';
import { audio } from '../lib/audio';

export type Loop = { start: number; end: number };

/**
 * Streams a stored song through an <audio> element routed into the app's AudioContext, so a long song is
 * never decoded in full. Play from a user gesture after SoundGate unlocked the context (iOS). Unmounting
 * (leaving the page) stops it, detaches it and frees the object URL.
 */
export function useSongPlayer(file: Blob) {
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const el = useRef<HTMLAudioElement | null>(null);
  const loop = useRef<Loop | null>(null);

  useEffect(() => {
    const a = new Audio();
    const url = URL.createObjectURL(file);
    // Slowing down (playbackRate) keeps the pitch.
    a.preservesPitch = true;
    (a as { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
    a.onplay = () => setPlaying(true);
    a.onpause = () => setPlaying(false);
    a.onended = () => {
      a.currentTime = 0;
      setPosition(0);
    };
    a.onerror = () => setFailed(true);
    a.src = url;
    const link = audio.attachMedia(a);
    el.current = a;
    setFailed(false);
    setPosition(0);
    return () => {
      a.pause();
      link.detach();
      a.removeAttribute('src');
      a.load(); // drops the old source's buffered data
      URL.revokeObjectURL(url);
      el.current = null;
    };
  }, [file]);

  // Called from the click or key handler: the user gesture iOS needs for play().
  const toggle = useCallback(() => {
    const a = el.current;
    if (!a) return;
    if (a.paused) a.play()?.catch((err: unknown) => console.error('song play failed', err));
    else a.pause();
  }, []);
  const seek = useCallback((sec: number) => {
    const a = el.current;
    if (!a) return;
    a.currentTime = Math.max(0, sec);
    setPosition(a.currentTime);
  }, []);
  const setLoop = useCallback((l: Loop | null) => void (loop.current = l), []);
  const setRate = useCallback((r: number) => void (el.current && (el.current.playbackRate = r)), []);

  // The playhead follows the element, one read per frame; a loop jumps back here.
  useEffect(() => {
    if (!playing) return;
    let id = 0;
    const tick = () => {
      const a = el.current;
      if (!a) return;
      const l = loop.current;
      if (l && a.currentTime >= l.end) a.currentTime = l.start;
      setPosition(a.currentTime);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing]);

  return { failed, playing, position, toggle, seek, setLoop, setRate };
}
