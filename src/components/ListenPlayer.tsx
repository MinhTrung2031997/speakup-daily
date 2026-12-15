import { useEffect, useMemo, useRef, useState } from 'react';
import { markPhrases, splitSentences } from '../lib/diff';
import { preferredAccent, ttsSupported } from '../lib/speech';
import { naturalSpeechUrl, speakNatural } from '../lib/tts';
import { getDemoMode } from '../lib/gemini';
import { buildQASteps, playSteps, readQAPref, writeQAPref } from '../lib/qaSequence';
import { examinerVoice } from '../lib/qaVoice';
import { Spinner } from './ui';
import { useStore } from '../lib/store';
import Icon from './Icon';
import RepeatToggle from './RepeatToggle';
import { cancellableWaitShared, useLoopRunner } from '../lib/useRepeatLoop';

/**
 * Reads text aloud sentence by sentence with the natural AI voice (cached per sentence; the browser voice
 * is only a fallback), highlighting the current sentence and the target phrases.
 */
export default function ListenPlayer({ text, phrases = [], hidden = false, question }: { text: string; phrases?: string[]; hidden?: boolean; question?: string }) {
  const { state, update } = useStore();
  const { rate, voiceURI } = state.settings;
  const [accent, setAccentState] = useState(preferredAccent());
  const [loading, setLoading] = useState(false);
  const sentences = useMemo(() => splitSentences(text), [text]);
  const [current, setCurrent] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [blockedAt, setBlockedAt] = useState(-1);
  // Q+A: with a question given, Listen reads the question (examiner voice), pauses ~1 s, then the answer.
  const hasQ = !!question?.trim();
  const [includeQ, setIncludeQState] = useState(readQAPref);
  const steps = useMemo(() => buildQASteps(question, sentences, hasQ && includeQ), [question, sentences, hasQ, includeQ]);
  const [part, setPart] = useState<'question' | 'pause' | 'answer' | null>(null);
  const alive = useRef(true);
  const genRef = useRef(0); // bumps on Stop: a pass still inside the Q→A pause must not go on


  // One shared, tap-unlocked audio element plays every sentence (iPad Safari refused a new one per
  // sentence and Listen stopped after sentence 1). If it is still refused, show "Tap to continue".
  // With Repeat on, it starts again from the first sentence after a short gap, until Stop.
  const stepsRef = useRef(steps);
  stepsRef.current = steps;
  const loop = useLoopRunner(async (from) => {
    const gen = genRef.current;
    const st = stepsRef.current;
    return playSteps(st, from, {
      cancelled: () => !alive.current || gen !== genRef.current,
      pause: (ms) => cancellableWaitShared(ms),
      prefetch: (n) => { if (n.part !== 'pause' && !getDemoMode()) naturalSpeechUrl(n.text, accent, n.part === 'question' ? examinerVoice(accent) : '').catch(() => {}); },
      onStep: (_i, s) => { setPart(s.part); setCurrent(s.part === 'answer' ? s.sentence : -1); setLoading(s.part !== 'pause'); },
      speak: async (t, s) => {
        const isQ = s.part === 'question';
        // The question in a different (examiner) voice of the same accent; the browser-voice fallback uses a lower pitch.
        const r = await speakNatural(t, { accent, voiceURI, rate, voice: isQ ? examinerVoice(accent) : '', pitch: isQ ? 0.7 : undefined, onStart: () => setLoading(false) });
        return r === 'blocked' ? 'blocked' : r === 'none' ? 'stopped' : 'done';
      },
    });
  });
  const runRef = useRef(0);
  const play = async (from = 0) => {
    const id = ++runRef.current;
    setPlaying(true);
    setBlockedAt(-1);
    setLoading(true);
    const r = await loop.start(from);
    if (runRef.current !== id) return;
    setPlaying(false);
    setLoading(false);
    setPart(null);
    if (r.status === 'blocked') { setBlockedAt(from + r.at); const st = stepsRef.current[from + r.at]; setCurrent(st?.part === 'answer' ? st.sentence : -1); } else setCurrent(-1);
  };
  const stop = () => {
    runRef.current++;
    genRef.current++;
    setBlockedAt(-1);
    loop.stop();
    setPlaying(false);
    setLoading(false);
    setCurrent(-1);
    setPart(null);
  };
  useEffect(() => { alive.current = true; return () => { alive.current = false; runRef.current++; }; }, []);
  const stopRef = useRef(stop);
  stopRef.current = stop;
  useEffect(() => { stopRef.current(); }, [text]);

  const pickAccent = (a: 'US' | 'UK') => {
    try { localStorage.setItem('speakup.listen', JSON.stringify({ ...JSON.parse(localStorage.getItem('speakup.listen') || '{}'), accent: a })); } catch { /* ignore */ }
    setAccentState(a);
    stop();
  };
  const setSetting = (patch: Partial<typeof state.settings>) => update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));

  return (
    <div className="space-y-3">
      {hasQ && includeQ && (
        <p className={`rounded-xl border px-3 py-2 text-[15px] transition ${part === 'question' || (blockedAt >= 0 && steps[blockedAt]?.part === 'question') ? 'border-amber-300 bg-amber-50 ring-2 ring-amber-300 dark:border-amber-700 dark:bg-amber-950/40' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'}`} data-testid="qa-question" data-active={part === 'question' ? '1' : '0'}>
          <span className="mr-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">❓ Question</span>{question}
        </p>
      )}
      {!hidden && (
        <p className="text-[15px] leading-8">
          {sentences.map((s, i) => (
            <span
              key={i}
              onClick={() => play(Math.max(0, stepsRef.current.findIndex((s) => s.part === 'answer' && s.sentence === i)))}
              title="Click to play from here"
              className={`cursor-pointer rounded px-0.5 transition ${current === i ? 'bg-blue-100 ring-2 ring-blue-300 dark:bg-blue-900/50 dark:ring-blue-700' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
            >
              {markPhrases(s, phrases).map((c, j) => (c.hit ? <mark key={j} className="mark-phrase">{c.text}</mark> : <span key={j}>{c.text}</span>))}{' '}
            </span>
          ))}
        </p>
      )}
      {ttsSupported() || typeof Audio !== 'undefined' ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
          {playing ? (
            <button className="btn-primary !px-3" onClick={stop} data-testid="listen-stop">{loading ? <Spinner /> : <Icon name="stop" className="h-4 w-4" />} {loading ? 'Loading voice…' : 'Stop'}</button>
          ) : blockedAt >= 0 ? (
            <button className="btn-primary !px-3" onClick={() => play(blockedAt)} data-testid="listen-continue"><Icon name="play" className="h-4 w-4" /> Tap to continue</button>
          ) : (
            <button className="btn-primary !px-3" onClick={() => play(0)} data-testid="listen-play" data-state={playing ? 'playing' : 'idle'}><Icon name="play" className="h-4 w-4" /> Listen</button>
          )}
          <RepeatToggle />
          {hasQ && (
            <button type="button" onClick={() => { stop(); setIncludeQState(!includeQ); writeQAPref(!includeQ); }} aria-pressed={includeQ} data-testid="qa-toggle" data-on={includeQ ? '1' : '0'}
              title={includeQ ? 'Listen reads the question, then the answer. Tap to hear only the answer.' : 'Tap to hear the question before the answer.'}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition ${includeQ ? 'bg-amber-500 text-white dark:bg-amber-400 dark:text-slate-950' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'}`}>
              Q+A{includeQ ? ' on' : ''}
            </button>
          )}
          {playing && part && <span className="text-xs font-medium text-slate-600 dark:text-slate-300" data-testid="qa-part" data-part={part}>{part === 'question' ? '❓ Question' : part === 'pause' ? '…' : hasQ && includeQ ? '💬 Answer' : ''}</span>}
          {playing && loop.plays > 0 && <span className="text-xs font-medium text-violet-700 dark:text-violet-300" data-testid="play-count">Played {loop.plays}×</span>}
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            Speed
            <input type="range" min={0.75} max={1.25} step={0.05} value={rate} onChange={(e) => setSetting({ rate: Number(e.target.value) })} className="w-24 accent-blue-600" />
            <span className="w-10 font-mono">{rate.toFixed(2)}x</span>
          </label>
          <div className="inline-flex rounded-lg bg-white p-0.5 text-xs dark:bg-slate-900" role="group" aria-label="Accent">
            {(['US', 'UK'] as const).map((a) => (
              <button key={a} type="button" onClick={() => pickAccent(a)} aria-pressed={accent === a}
                className={`rounded-md px-2.5 py-1 font-medium ${accent === a ? 'bg-blue-600 text-white dark:bg-blue-500 dark:text-slate-950' : 'text-slate-600 dark:text-slate-300'}`}>{a === 'US' ? '🇺🇸 US' : '🇬🇧 UK'}</button>
            ))}
          </div>
        </div>
      ) : (
        <p className="muted">Read-aloud isn't supported in this browser.</p>
      )}
    </div>
  );
}
