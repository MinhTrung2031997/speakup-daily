// Plays IELTS Listening transcript lines in order, each in its speaker's accent: natural voice from the
// `tts` Edge Function (cached per line; the next line is prefetched), browser speechSynthesis fallback
// (e.g. on 429 / 502). Pause = stop the current line; resume restarts that line.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { TranscriptLine } from './ieltsListening';
import { naturalSpeechUrl, speakNatural, stopVoice, type VoiceResult } from './tts';
import { getDemoMode } from './gemini';

export function useLinePlayer(lines: TranscriptLine[], rate = 1) {
  const [idx, setIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [played, setPlayed] = useState(0);
  const [finished, setFinished] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [via, setVia] = useState<VoiceResult | ''>('');
  const run = useRef(0);
  const rateRef = useRef(rate);
  rateRef.current = rate;

  const stop = useCallback(() => { run.current++; stopVoice(); setPlaying(false); setLoading(false); }, []);
  const reset = useCallback(() => { stop(); setIdx(-1); setPlayed(0); setFinished(false); setBlocked(false); }, [stop]);
  useEffect(() => () => { run.current++; stopVoice(); }, []);

  /** Plays from line i to the end (or just line i when single). */
  const playFrom = useCallback(async (i: number, single = false) => {
    const id = ++run.current;
    setPlaying(true); setBlocked(false);
    let k = i;
    for (; k < lines.length; k++) {
      if (run.current !== id) return;
      const l = lines[k];
      setIdx(k); setLoading(true);
      const next = lines[k + 1];
      if (next && !getDemoMode()) naturalSpeechUrl(next.text, next.accent).catch(() => {});
      const r = await speakNatural(l.text, { accent: l.accent, rate: rateRef.current, onStart: (how) => { if (run.current === id) { setLoading(false); setVia(how); } } });
      if (run.current !== id) return;
      setLoading(false);
      if (r === 'blocked') { setBlocked(true); setPlaying(false); return; }
      if (r === 'none') setVia('none');
      setPlayed((p) => Math.max(p, k + 1));
      if (single) break;
    }
    if (run.current !== id) return;
    setPlaying(false);
    if (!single && k >= lines.length) setFinished(true);
  }, [lines]);

  return { idx, playing, loading, played, finished, blocked, via, playFrom, stop, reset };
}
