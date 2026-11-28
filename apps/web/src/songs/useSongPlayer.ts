import { useCallback, useEffect, useRef, useState } from 'react';
import { audio } from '../lib/audio';

type Handle = ReturnType<typeof audio.playBuffer>;

/** Plays a stored song at the device's rate. Unmounting (leaving the page) stops it. */
export function useSongPlayer(file: Blob) {
  const [buffer, setBuffer] = useState<AudioBuffer | null>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const handle = useRef<Handle | null>(null);
  const offset = useRef(0); // where the next play starts

  useEffect(() => {
    let live = true;
    file
      .arrayBuffer()
      .then((data) => audio.loadBuffer(data))
      .then(
        (b) => live && setBuffer(b),
        (err: unknown) => (console.error('song decode failed', err), live && setFailed(true)),
      );
    return () => void (live = false);
  }, [file]);

  const start = useCallback(
    (from: number) => {
      if (!buffer) return;
      handle.current?.stop();
      handle.current = audio.playBuffer(buffer, { offset: from });
      setPlaying(true);
    },
    [buffer],
  );
  const pause = useCallback(() => {
    if (handle.current) offset.current = handle.current.position();
    handle.current?.stop();
    handle.current = null;
    setPlaying(false);
    setPosition(offset.current);
  }, []);
  const toggle = useCallback(() => (handle.current ? pause() : start(offset.current)), [pause, start]);
  const seek = useCallback(
    (sec: number) => {
      offset.current = Math.min(Math.max(0, sec), buffer?.duration ?? 0);
      setPosition(offset.current);
      if (handle.current) start(offset.current);
    },
    [buffer, start],
  );

  // The playhead follows the audio clock, one read per frame.
  useEffect(() => {
    if (!playing || !buffer) return;
    let id = 0;
    const tick = () => {
      const p = handle.current?.position() ?? 0;
      if (p >= buffer.duration) {
        handle.current?.stop();
        handle.current = null;
        offset.current = 0; // the next Play starts over
        setPlaying(false);
        setPosition(0);
        return;
      }
      setPosition(p);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, buffer]);

  useEffect(() => () => handle.current?.stop(), []);

  return { ready: !!buffer, failed, playing, position, toggle, seek };
}
