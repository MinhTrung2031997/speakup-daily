// Play one or more sentences in a row with the natural voice (US/UK from Settings), with a play/stop toggle per `tag`.
// If the browser refuses to play (iOS without a recent tap), `blocked` names the tag: the button turns into
// "Tap to continue" and the next tap resumes from the sentence that was refused.
import { useEffect, useRef, useState } from 'react';
import { useStore } from './store';
import { preferredAccent } from './speech';
import { speakTexts, stopVoice } from './tts';

export function useVoicePlayer() {
  const { state } = useStore();
  const [playing, setPlaying] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<{ tag: string; at: number } | null>(null);
  const run = useRef(0);
  const play = async (texts: string[], tag: string) => {
    const id = ++run.current;
    const from = blocked?.tag === tag ? blocked.at : 0;
    setBlocked(null);
    if (playing === tag) { stopVoice(); setPlaying(null); return; }
    setPlaying(tag);
    const accent = preferredAccent();
    const r = await speakTexts(texts.slice(from).map((text) => ({ text, accent, voiceURI: state.settings.voiceURI, rate: state.settings.rate })));
    if (run.current !== id) return;
    setPlaying(null);
    if (r.status === 'blocked') setBlocked({ tag, at: from + r.at });
  };
  useEffect(() => () => { run.current++; stopVoice(); }, []);
  return { play, playing, blocked: blocked?.tag ?? null };
}
