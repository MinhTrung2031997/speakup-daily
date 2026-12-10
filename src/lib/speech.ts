import { useCallback, useEffect, useRef, useState } from 'react';
import { speechWatchdogMs } from './audioSeq';

/* ---------------- Speech-to-text (Web Speech API) ---------------- */

// Minimal typings for the (still prefixed) Web Speech API.
interface SRAlternative { transcript: string }
interface SRResult { isFinal: boolean; 0: SRAlternative; length: number }
interface SREvent { resultIndex: number; results: { length: number; [i: number]: SRResult } }
interface SRErrorEvent { error: string }
export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SRCtor = new () => SpeechRecognitionLike;

function getSR(): SRCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export const speechRecognitionSupported = (): boolean => !!getSR();

/** A fresh continuous en-US recogniser with interim results, or null if unsupported. */
export function createRecognition(): SpeechRecognitionLike | null {
  const SR = getSR();
  if (!SR) return null;
  const rec = new SR();
  rec.lang = 'en-US';
  rec.continuous = true;
  rec.interimResults = true;
  return rec;
}

/** One mic session: what was heard plus timing, used for fluency stats. */
export interface SpeechSample {
  transcript: string;
  startedAt: number;
  endedAt: number;
  /** Time of the first / last recognition result (0 if nothing was heard). */
  firstResultAt: number;
  lastResultAt: number;
  /** Silent gaps (ms) longer than PAUSE_MS between recognition results. */
  pauses: number[];
}

export const PAUSE_MS = 2000;

export interface RecognitionHandlers {
  /** Called with final text chunks as they are recognised. */
  onFinal: (text: string) => void;
  /** Called when a recording session ends, with its length in seconds. */
  onSession?: (seconds: number) => void;
  /** Called when a recording session ends, with its transcript and timing. */
  onSample?: (sample: SpeechSample) => void;
}

export function useSpeechRecognition({ onFinal, onSession, onSample }: RecognitionHandlers, lang = 'en-US') {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const wantRef = useRef(false);
  const startedAt = useRef(0);
  const langRef = useRef(lang);
  langRef.current = lang;
  const handlers = useRef({ onFinal, onSession, onSample });
  handlers.current = { onFinal, onSession, onSample };
  const timing = useRef({ first: 0, last: 0, pauses: [] as number[], finals: [] as string[] });
  const supported = speechRecognitionSupported();

  const finish = useCallback(() => {
    if (startedAt.current) {
      const now = Date.now();
      handlers.current.onSession?.((now - startedAt.current) / 1000);
      const t = timing.current;
      handlers.current.onSample?.({
        transcript: t.finals.join(' ').trim(),
        startedAt: startedAt.current,
        endedAt: now,
        firstResultAt: t.first,
        lastResultAt: t.last,
        pauses: t.pauses,
      });
      startedAt.current = 0;
    }
    setListening(false);
    setInterim('');
  }, []);

  const start = useCallback(() => {
    const SR = getSR();
    if (!SR) {
      setError("Voice input isn't supported in this browser. Try Chrome, Edge or Safari, or just type your answer.");
      return;
    }
    setError('');
    const rec = new SR();
    rec.lang = langRef.current;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      const now = Date.now();
      const t = timing.current;
      if (t.last && now - t.last > PAUSE_MS) t.pauses.push(now - t.last);
      if (!t.first) t.first = now;
      t.last = now;
      let interimText = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          t.finals.push(r[0].transcript.trim());
          handlers.current.onFinal(r[0].transcript.trim());
        }
        else interimText += r[0].transcript;
      }
      setInterim(interimText);
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      wantRef.current = false;
      const map: Record<string, string> = {
        'not-allowed': 'Microphone permission was blocked. Allow mic access in your browser settings, or type instead.',
        'service-not-allowed': 'Speech recognition is not allowed here. Try Chrome or Edge, or type instead.',
        network: 'Speech recognition needs an internet connection. Please try again.',
        'audio-capture': 'No microphone was found.',
      };
      setError(map[e.error] || `Voice input error: ${e.error}`);
    };
    rec.onend = () => {
      // Chrome stops after a pause; keep going until the user presses stop.
      if (wantRef.current) {
        try {
          rec.start();
          return;
        } catch {
          /* fall through */
        }
      }
      finish();
    };
    recRef.current = rec;
    wantRef.current = true;
    timing.current = { first: 0, last: 0, pauses: [], finals: [] };
    try {
      rec.start();
      startedAt.current = Date.now();
      setListening(true);
    } catch {
      wantRef.current = false;
      setError('Could not start the microphone. Please try again.');
    }
  }, [finish]);

  const stop = useCallback(() => {
    wantRef.current = false;
    recRef.current?.stop();
  }, []);

  useEffect(() => () => {
    wantRef.current = false;
    recRef.current?.abort();
  }, []);

  return { supported, listening, interim, error, start, stop, toggle: listening ? stop : start };
}

/* ---------------- Text-to-speech (speechSynthesis) ---------------- */

export const ttsSupported = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function useEnglishVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!ttsSupported()) return;
    const load = () => {
      const all = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
      all.sort((a, b) => Number(b.lang === 'en-US') - Number(a.lang === 'en-US') || a.name.localeCompare(b.name));
      setVoices(all);
    };
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load);
  }, []);
  return voices;
}

export function pickVoice(voiceURI: string): SpeechSynthesisVoice | undefined {
  if (!ttsSupported()) return undefined;
  const all = window.speechSynthesis.getVoices();
  return all.find((v) => v.voiceURI === voiceURI) || all.find((v) => v.lang === 'en-US') || all.find((v) => v.lang.startsWith('en'));
}

// iOS Safari garbage-collects an utterance nobody references, and then `onend` never fires: keep refs to
// the ones being spoken, and give every wait a watchdog so a player can't hang.
const live = new Set<SpeechSynthesisUtterance>();
let lastCancel = 0;

function say(u: SpeechSynthesisUtterance) {
  const ss = window.speechSynthesis;
  const go = () => { try { if (ss.paused) ss.resume(); } catch { /* ignore */ } ss.speak(u); };
  // iOS drops an utterance spoken right after cancel(): leave it a moment.
  const wait = 250 - (Date.now() - lastCancel);
  if (wait > 0) setTimeout(go, wait); else go();
}

/** Speak one utterance; resolves on end / error / watchdog (never hangs). */
function utter(text: string, set: (u: SpeechSynthesisUtterance) => void, rate: number, onStart?: () => void): Promise<void> {
  return new Promise((resolve) => {
    if (!ttsSupported()) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    set(u);
    live.add(u);
    let done = false;
    const finish = () => { if (!done) { done = true; clearTimeout(timer); live.delete(u); resolve(); } };
    const timer = setTimeout(finish, speechWatchdogMs(text, rate));
    u.onstart = () => onStart?.();
    u.onend = finish;
    u.onerror = finish;
    say(u);
  });
}

/** Speak one piece of text. Resolves when finished, cancelled, or after a safety timeout. */
export function speak(text: string, opts: { voiceURI: string; rate: number }): Promise<void> {
  return utter(text, (u) => {
    const v = pickVoice(opts.voiceURI);
    if (v) u.voice = v;
    u.lang = v?.lang || 'en-US';
    u.rate = opts.rate;
  }, opts.rate);
}

export function stopSpeaking() {
  if (!ttsSupported()) return;
  const ss = window.speechSynthesis;
  // Only cancel when something is queued: a needless cancel() makes iOS drop the next speak().
  if (ss.speaking || ss.pending || live.size) { ss.cancel(); lastCancel = Date.now(); }
  live.clear();
}

/**
 * Queue several texts at once (one speechSynthesis queue, no waits between them, which iOS handles
 * better than chaining). `onStart(j)` when item j starts. Resolves when the last one ends or on a watchdog.
 */
export function speakQueue(items: { text: string; voice?: SpeechSynthesisVoice; rate: number; pitch?: number; lang?: string }[], onStart?: (j: number) => void): Promise<void> {
  if (!ttsSupported() || !items.length) return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const us: SpeechSynthesisUtterance[] = [];
    const finish = () => { if (!done) { done = true; clearTimeout(timer); us.forEach((u) => live.delete(u)); resolve(); } };
    const total = items.reduce((n, it) => n + speechWatchdogMs(it.text, it.rate), 0);
    const timer = setTimeout(finish, total);
    items.forEach((it, j) => {
      const u = new SpeechSynthesisUtterance(it.text);
      if (it.voice) u.voice = it.voice;
      u.lang = it.voice?.lang || it.lang || 'en-US';
      u.rate = it.rate;
      u.pitch = it.pitch ?? 1;
      u.onstart = () => onStart?.(j);
      if (j === items.length - 1) { u.onend = finish; u.onerror = finish; } else u.onerror = (e) => { if ((e as SpeechSynthesisErrorEvent).error === 'canceled' || (e as SpeechSynthesisErrorEvent).error === 'interrupted') finish(); };
      us.push(u);
      live.add(u);
    });
    const ss = window.speechSynthesis;
    const go = () => { try { if (ss.paused) ss.resume(); } catch { /* ignore */ } us.forEach((u) => ss.speak(u)); };
    const wait = 250 - (Date.now() - lastCancel);
    if (wait > 0) setTimeout(go, wait); else go();
  });
}

/* ---------------- Two-voice dialogue playback (Listen tab) ---------------- */

const langOf = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();

/**
 * Two different voices for a dialogue in the chosen accent (en-US or en-GB). Falls back to the
 * closest English voices when the device lacks one; `pitch` separates the speakers if both
 * end up on the same voice.
 */
export function dialogueVoices(accent: 'US' | 'UK'): { voice?: SpeechSynthesisVoice; pitch: number; fallback: boolean }[] {
  if (!ttsSupported()) return [{ pitch: 1, fallback: true }, { pitch: 1, fallback: true }];
  const all = window.speechSynthesis.getVoices().filter((v) => langOf(v).startsWith('en'));
  const want = accent === 'UK' ? 'en-gb' : 'en-us';
  const exact = all.filter((v) => langOf(v) === want);
  // Prefer the accent, then other English voices (en-AU, en-IE... sound closer than a US/UK swap), then anything English.
  const near = all.filter((v) => !exact.includes(v) && !['en-us', 'en-gb'].includes(langOf(v)));
  const rest = all.filter((v) => !exact.includes(v) && !near.includes(v));
  const ordered = [...exact, ...near, ...rest];
  const a = ordered[0];
  const b = ordered.find((v) => v !== a);
  return [
    { voice: a, pitch: 1, fallback: !a || langOf(a) !== want },
    b ? { voice: b, pitch: 1, fallback: langOf(b) !== want } : { voice: a, pitch: 0.75, fallback: true },
  ];
}

/** Speak with an explicit voice/pitch. Resolves when finished, cancelled, or after a safety timeout. */
export function speakWith(text: string, opts: { voice?: SpeechSynthesisVoice; rate: number; pitch?: number; lang?: string }): Promise<void> {
  return utter(text, (u) => {
    if (opts.voice) u.voice = opts.voice;
    u.lang = opts.voice?.lang || opts.lang || 'en-US';
    u.rate = opts.rate;
    u.pitch = opts.pitch ?? 1;
  }, opts.rate);
}

/** The accent chosen on the Listen tab (US or UK), used for pronunciation targets. Default US. */
export function preferredAccent(): 'US' | 'UK' {
  try { return (JSON.parse(localStorage.getItem('speakup.listen') || '{}') as { accent?: string }).accent === 'UK' ? 'UK' : 'US'; } catch { return 'US'; }
}

/** A voice for the accent: the user's chosen voice if it already matches, else the best voice for that accent. */
export function accentVoice(accent: 'US' | 'UK' | 'AU', voiceURI: string): SpeechSynthesisVoice | undefined {
  const mine = pickVoice(voiceURI);
  const want = accent === 'UK' ? 'en-gb' : accent === 'AU' ? 'en-au' : 'en-us';
  if (mine && mine.lang.replace('_', '-').toLowerCase() === want) return mine;
  if (accent === 'AU' && ttsSupported()) {
    const au = window.speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-').toLowerCase() === 'en-au');
    if (au) return au;
  }
  return dialogueVoices(accent === 'AU' ? 'UK' : accent)[0].voice || mine;
}
