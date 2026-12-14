// Natural voice (Gemini TTS through the `tts` Edge Function, cached per user in Storage), with a
// fallback to the browser's speechSynthesis (best English voice for the accent). Used for "ask me the
// question aloud" and reusable for any short text (e.g. example sentences in the Words session).
import { supabase, SUPABASE_URL } from './supabase';
import { getDemoMode } from './gemini';
import { accentVoice, preferredAccent, speakQueue, speakWith, stopSpeaking, ttsSupported } from './speech';
import { playClip, playSequence, silentWavDataUri, type ClipResult } from './audioSeq';

export type Accent = 'US' | 'UK' | 'AU';
const urls = new Map<string, Promise<string>>(); // text|accent -> signed URL (valid 1 h)

/** Signed URL for natural speech of `text` (generated once, then served from the cache). */
export function naturalSpeechUrl(text: string, accent: Accent = preferredAccent(), voice = ''): Promise<string> {
  const k = `${accent}|${voice}|${text}`;
  let p = urls.get(k);
  if (!p) {
    p = (async () => {
      if (getDemoMode()) throw new Error('demo');
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('signed out');
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 45000);
      try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/tts`, {
          method: 'POST', signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(voice ? { text, accent, voice } : { text, accent }),
        });
        const out = await res.json().catch(() => null);
        if (!res.ok || !out?.url) throw new Error(out?.error?.message || `TTS ${res.status}`);
        return out.url as string;
      } finally { clearTimeout(t); }
    })();
    urls.set(k, p);
    p.catch(() => urls.delete(k));
    setTimeout(() => urls.delete(k), 50 * 60 * 1000); // signed URLs last 1 h
  }
  return p;
}

// ---------- one shared, tap-unlocked <audio> element (iOS/iPadOS Safari) ----------
// Safari only lets play() start inside a tap. A NEW Audio() per sentence (created after awaiting the TTS
// fetch) is refused from sentence 2 on, so Listen stopped after one sentence on iPad. Every clip now plays
// on ONE element that was played inside the first tap (installAudioUnlock), swapping its src per clip.
let shared: HTMLAudioElement | null = null;
let unlocked = false;
let speechPrimed = false;
let silent = '';
let activeClip: { stop: () => void } | null = null;
let gen = 0; // bumps on every stop: in-flight speakNatural calls see it and bail out
let seq = 0; // bumps on stopVoice(): in-flight speakTexts sequences bail out

export function sharedAudio(): HTMLAudioElement {
  if (!shared) {
    shared = new Audio();
    shared.preload = 'auto';
    shared.setAttribute('playsinline', '');
    (shared as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
  }
  return shared;
}

/** Call inside a tap: unlocks the shared element (and speechSynthesis) for later, non-tap play() calls. */
export function unlockAudio() {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
  try {
    if (!unlocked && !activeClip) {
      const a = sharedAudio();
      silent = silent || silentWavDataUri();
      a.src = silent;
      const p = a.play();
      if (p) p.then(() => { unlocked = true; }, () => { /* retried on the next tap */ });
    }
  } catch { /* ignore */ }
  if (!speechPrimed && ttsSupported()) {
    speechPrimed = true;
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis.speak(u); } catch { /* ignore */ }
  }
}

/** Give an element of your own (e.g. a recording player) the tap's permission before an await. Call inside the tap. */
export function blessAudio(a: HTMLAudioElement) {
  try {
    silent = silent || silentWavDataUri();
    a.src = silent;
    const mine = a.src;
    a.play()?.then(() => { if (a.src === mine) a.pause(); }, () => {});
  } catch { /* ignore */ }
}

let installed = false;
/** Unlock audio on the first taps anywhere in the app (capture phase, before React handlers run). */
export function installAudioUnlock() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) document.addEventListener(ev, unlockAudio, { capture: true, passive: true });
  // iOS pauses audio when the page is hidden; make sure players see a clean stop instead of a hang.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && activeClip) stopVoice(); });
}

// Players that repeat (loop) listen here: when ANY other playback starts, they stop, so only one plays.
const startListeners = new Set<() => void>();
export function onPlaybackStart(fn: () => void): () => void { startListeners.add(fn); return () => { startListeners.delete(fn); }; }
function playbackStarted() { [...startListeners].forEach((f) => f()); }

function stopPlayback() {
  gen++;
  activeClip?.stop();
  activeClip = null;
  stopSpeaking();
}

export function stopVoice() {
  playbackStarted(); // repeating players waiting in the gap stop too
  seq++;
  stopPlayback();
}

/** Play any URL (a cached clip, a recording) on the shared element. Never hangs. */
export async function playOnShared(url: string, opts: { rate?: number; onStart?: () => void } = {}): Promise<ClipResult> {
  playbackStarted();
  stopPlayback();
  const clip = playClip(sharedAudio(), url, opts);
  activeClip = clip;
  const r = await clip.done;
  if (activeClip === clip) activeClip = null;
  return r;
}

export type VoiceResult = 'natural' | 'browser' | 'blocked' | 'none';

export interface SpeakOpts { accent?: Accent; voice?: string; voiceURI?: string; rate?: number; pitch?: number; clipEnd?: boolean; onStart?: (how: VoiceResult) => void }

/**
 * Speak `text`: natural voice first, browser voice if that fails. Resolves when playback ends (always:
 * every wait has a watchdog). 'blocked' = the browser refused to play (no tap yet); 'none' = stopped.
 */
export async function speakNatural(text: string, opts: SpeakOpts = {}): Promise<VoiceResult> {
  playbackStarted();
  stopPlayback();
  const mine = gen;
  const accent = opts.accent || preferredAccent();
  let url = '';
  try { url = await naturalSpeechUrl(text, accent, opts.voice || ''); } catch { url = ''; }
  if (gen !== mine) return 'none';
  if (url) {
    const clip = playClip(sharedAudio(), url, { rate: opts.rate, clipEnd: opts.clipEnd, onStart: () => opts.onStart?.('natural') });
    activeClip = clip;
    const r = await clip.done;
    if (activeClip === clip) activeClip = null;
    if (gen !== mine || r === 'stopped') return 'none';
    if (r === 'ended') return 'natural';
    if (r === 'blocked') return 'blocked';
    // 'failed' (error / stalled / never ended): say it with the browser voice instead.
  }
  if (!ttsSupported()) return 'none';
  opts.onStart?.('browser');
  await speakWith(text, browserOpts(opts, accent));
  return gen === mine ? 'browser' : 'none';
}

function browserOpts(opts: SpeakOpts, accent: Accent) {
  return { voice: accentVoice(accent, opts.voiceURI || ''), rate: opts.rate || 1, pitch: opts.pitch, lang: accent === 'UK' ? 'en-GB' : accent === 'AU' ? 'en-AU' : 'en-US' };
}

export interface SpeakItem extends SpeakOpts { text: string }
export type SeqResult = { status: 'done' | 'stopped' | 'blocked'; at: number };

/**
 * Speak several texts back to back with the natural voice (next clips prefetched while one plays). A clip
 * that fails falls back to the browser voice, and then the rest is queued on the browser voice in one go.
 * 'blocked' + `at` = the browser refused to play: show "Tap to continue" and call again from `at` in the tap.
 */
export async function speakTexts(items: SpeakItem[], cb: { onItem?: (i: number) => void; onStart?: (i: number, how: VoiceResult) => void } = {}): Promise<SeqResult> {
  stopVoice();
  playbackStarted();
  const mine = seq;
  const r = await playSequence(items, {
    cancelled: () => seq !== mine,
    onItem: (i) => cb.onItem?.(i),
    prefetch: (it) => { if (!getDemoMode()) naturalSpeechUrl(it.text, it.accent || preferredAccent(), it.voice || '').catch(() => {}); },
    playOne: (it, i) => speakNatural(it.text, { ...it, onStart: (how) => { cb.onStart?.(i, how); it.onStart?.(how); } }),
    speakRest: (rest, from) => speakQueue(
      rest.slice(from).map((it) => ({ text: it.text, ...browserOpts(it, it.accent || preferredAccent()) })),
      (j) => { if (seq === mine) { cb.onItem?.(from + j); cb.onStart?.(from + j, 'browser'); } },
    ),
  });
  if (r.status === 'cancelled') return { status: 'stopped', at: r.at };
  if (r.status === 'blocked') return { status: 'blocked', at: r.at };
  if (r.status === 'none') return { status: 'stopped', at: r.at }; // stopped by Stop or by another player starting
  return { status: 'done', at: r.at };
}

/** What is said aloud for a question: a casual lead-in ("Hey Trung, quick question…") + the question. */
export function spokenQuestion(question: string, name?: string): string {
  const first = (name || '').trim().split(/\s+/)[0];
  // Questions often already open with "Hey Trung!" — drop that greeting so it isn't said twice.
  const q = question.trim().replace(/^(?:hey|hi|hello|yo)(?:\s+there)?(?:[\s,]+[A-Z][\p{L}'-]*)?\s*[!,.…:-]*\s*/iu, '').trim() || question.trim();
  return `Hey${first ? ` ${first}` : ''}, quick question… ${q}`;
}
