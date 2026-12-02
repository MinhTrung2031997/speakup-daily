// IELTS Speaking mock (module 1 of the IELTS track). EL's 12 sets + prompts (lib/ieltsSpeaking.ts).
// Full mock = Part 1 (4 questions) -> Part 2 (1 min prep + up to 2 min talk) -> Part 3 (4 questions, the 2nd written
// live from his previous answer). Single parts too. Band report from ieltsSpeakingEvalPrompt; saved to
// ielts_speaking_sessions, audio to the recordings bucket (kind 'ielts', answer_id = session id).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStore } from '../lib/store';
import { useAIConfig } from '../lib/hooks';
import { errorText } from '../lib/gemini';
import { ieltsEvaluate, ieltsFollowUp, ieltsPrepHint, pronunciationCheck } from '../lib/ai';
import { IELTS_SPEAKING_SETS, type IeltsSpeakingSet } from '../lib/ieltsSpeaking';
import { buildSteps, fmtBand, goalOf, IELTS_TARGETS, MODE_LABEL, pickSet, PREP_SECONDS, setById, SWEET_FROM, TALK_SECONDS, type Step } from '../lib/ielts';
import { prepareAudio, type AudioClip } from '../lib/audio';
import { speakNatural, stopVoice } from '../lib/tts';
import { uploadRecording } from '../lib/db';
import { prettyDate, todayStr, uid } from '../lib/date';
import type { IeltsSpeakingMode, IeltsSpeakingSession, IeltsTargetBand, IeltsTurn } from '../lib/types';
import MicInput from '../components/MicInput';
import IeltsReport from '../components/IeltsReport';
import { chip } from '../components/AnswerOptionsPicker';
import { ErrorBox, PageTitle, Spinner } from '../components/ui';
import Icon from '../components/Icon';

const MODES: IeltsSpeakingMode[] = ['full', 'part1', 'part2', 'part3'];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default function IeltsSpeaking() {
  const { state, update, saveRecordings, logActivity, userId } = useStore();
  const ai = useAIConfig();
  const [params, setParams] = useSearchParams();
  const goal = goalOf(state);
  const viewId = params.get('session');
  const viewing = viewId ? state.ieltsSpeaking.find((x) => x.id === viewId) : undefined;

  // setup
  const [setChoice, setSetChoice] = useState<string>('random');
  const [mode, setMode] = useState<IeltsSpeakingMode>(() => (MODES.includes(params.get('mode') as IeltsSpeakingMode) ? (params.get('mode') as IeltsSpeakingMode) : 'full'));
  const [target, setTarget] = useState<IeltsTargetBand>(goal.targetBand);
  useEffect(() => setTarget(goal.targetBand), [goal.targetBand]);

  // run
  const [phase, setPhase] = useState<'setup' | 'run' | 'scoring' | 'done'>('setup');
  const [set, setSet] = useState<IeltsSpeakingSet | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [clips, setClips] = useState<AudioClip[][]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState<() => void>(() => () => {});
  // part 2
  const [p2, setP2] = useState<'prep' | 'talk'>('prep');
  const [prepLeft, setPrepLeft] = useState(PREP_SECONDS);
  const [notes, setNotes] = useState('');
  const [hint, setHint] = useState<{ cues: string[]; transitions: string[] } | null>(null);
  const [talkStart, setTalkStart] = useState<number | null>(null);
  const [talkElapsed, setTalkElapsed] = useState(0);
  const [startKey, setStartKey] = useState(0);
  const [stopKey, setStopKey] = useState(0);
  const [saved, setSaved] = useState<IeltsSpeakingSession | null>(null);
  const [scoreNote, setScoreNote] = useState('');
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; stopVoice(); }, []);

  const step = steps[idx];
  const practised = useMemo(() => new Set(state.ieltsSpeaking.map((x) => x.setId)), [state.ieltsSpeaking]);

  const ask = async (text: string) => {
    setSpeaking(true);
    try { await speakNatural(text); } catch { /* text is on screen */ } finally { if (alive.current) setSpeaking(false); }
  };

  const enterStep = async (i: number, list: Step[], ans: string[], theSet: IeltsSpeakingSet) => {
    setIdx(i);
    setError('');
    const s = list[i];
    if (s.part === 2) {
      setP2('prep'); setPrepLeft(PREP_SECONDS); setTalkStart(null); setTalkElapsed(0); setHint(null);
      void ask(`Now I'm going to give you a topic, and I'd like you to talk about it for one to two minutes. You have one minute to think about what you're going to say. ${theSet.part2.prompt}`);
      return;
    }
    let q = s.question;
    if (s.followUp && !q) {
      const prevI = i - 1;
      setBusy('followup');
      try { q = await ieltsFollowUp(ai, theSet.topic, list[prevI]?.question || '', ans[prevI] || ''); } catch { q = theSet.part3[3]; }
      if (!alive.current) return;
      setBusy('');
      const next = list.map((x, k) => (k === i ? { ...x, question: q } : x));
      setSteps(next);
    }
    void ask(i === 0 || list[i - 1]?.part !== s.part ? `${s.part === 1 ? "Let's talk about you." : "Let's talk about this topic a bit more."} ${q}` : q);
  };

  const start = () => {
    const theSet = setChoice === 'random' ? pickSet(state) : setById(setChoice) || pickSet(state);
    const list = buildSteps(theSet, mode);
    setSet(theSet); setSteps(list); setAnswers(list.map(() => '')); setClips(list.map(() => [])); setNotes(''); setSaved(null); setScoreNote('');
    setPhase('run');
    void enterStep(0, list, [], theSet);
  };

  // Part 2 prep countdown -> talk
  useEffect(() => {
    if (phase !== 'run' || step?.part !== 2 || p2 !== 'prep') return;
    if (prepLeft <= 0) { beginTalk(); return; }
    const t = setTimeout(() => setPrepLeft((x) => x - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, step?.part, p2, prepLeft]);
  const beginTalk = () => { stopVoice(); setP2('talk'); setStartKey(Date.now()); };
  // Talk timer counts from when the mic actually starts; stops the mic at 2:00.
  useEffect(() => { if (listening && step?.part === 2 && p2 === 'talk' && talkStart == null) setTalkStart(Date.now()); }, [listening, step?.part, p2, talkStart]);
  useEffect(() => {
    if (talkStart == null || !listening) return;
    const t = setInterval(() => {
      const e = (Date.now() - talkStart) / 1000;
      setTalkElapsed(e);
      if (e >= TALK_SECONDS) setStopKey(Date.now());
    }, 250);
    return () => clearInterval(t);
  }, [talkStart, listening]);

  const getHint = async () => {
    if (!set) return;
    setBusy('hint');
    setError('');
    try { setHint(await ieltsPrepHint(ai, set.part2, notes)); } catch (e) { setError(errorText(e)); setRetry(() => getHint); } finally { setBusy(''); }
  };

  const setAnswer = (v: string) => setAnswers((a) => a.map((x, k) => (k === idx ? v : x)));
  const addClip = (c: AudioClip) => setClips((a) => a.map((x, k) => (k === idx ? [...x, c] : x)));

  const next = () => {
    stopVoice();
    if (idx + 1 < steps.length && set) { void enterStep(idx + 1, steps, answers, set); return; }
    void finish();
  };

  const finish = async (again = false) => {
    if (!set) return;
    setPhase('scoring');
    setError('');
    setRetry(() => () => finish(true));
    try {
      const turns: IeltsTurn[] = steps.map((s, k) => ({ part: s.part, question: s.question, answer: answers[k].trim(), ...(clips[k].length ? { seconds: Math.round(clips[k].reduce((a, c) => a + c.seconds, 0)) } : {}), ...(s.followUp ? { followUp: true } : {}) }));
      if (!turns.some((t) => t.answer)) throw new Error('No answers yet. Answer at least one question out loud (or type it) first.');
      // Pronunciation from the audio (Part 2 talk first, else all clips), best effort.
      let pron: number | undefined;
      const p2i = steps.findIndex((s) => s.part === 2);
      const audioClips = p2i >= 0 && clips[p2i].length ? clips[p2i] : clips.flat();
      if (audioClips.length && !again) {
        setScoreNote('Listening to your recording for pronunciation…');
        try {
          const audio = await prepareAudio(audioClips);
          if (audio) {
            const r = await pronunciationCheck(ai, audio, { transcript: (p2i >= 0 ? answers[p2i] : answers.join(' ')).slice(0, 1500), context: `an IELTS Speaking test, topic "${set.topic}"` });
            if (r.score > 0) pron = r.score;
          }
        } catch { /* fall back to a text estimate */ }
      }
      setScoreNote('The examiner is scoring your answers…');
      const ev = await ieltsEvaluate(ai, { topic: set.topic, turns, targetBand: target, ...(pron != null ? { pronunciationScore: pron } : {}) });
      const id = uid();
      // Part 2 audio: upload first so the session row carries its path; other answers upload in the background.
      let part2AudioPath: string | undefined;
      if (userId && p2i >= 0) {
        for (const c of clips[p2i]) {
          try {
            const rec = await uploadRecording(userId, c, { kind: 'ielts', answerId: id, questionType: 'part2' });
            update((s) => ({ ...s, recordings: [...s.recordings, rec] }));
            part2AudioPath ||= rec.path;
          } catch (e) { console.warn('Part 2 audio not saved', e); }
        }
      }
      const session: IeltsSpeakingSession = {
        id, date: todayStr(), setId: set.id, mode, targetBand: target, turns, prepNotes: notes.trim(), ...(hint ? { prepHint: hint } : {}),
        eval: ev, ...(part2AudioPath ? { part2AudioPath } : {}), createdAt: Date.now(),
      };
      update((s) => ({ ...s, ieltsSpeaking: [...s.ieltsSpeaking, session] }));
      logActivity();
      steps.forEach((s, k) => { if (s.part !== 2 && clips[k].length) void saveRecordings(clips[k], { kind: 'ielts', answerId: id, questionType: `part${s.part}` }); });
      setSaved(session);
      setPhase('done');
      setParams({ session: id }, { replace: true });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setScoreNote('');
    }
  };

  const reset = () => { stopVoice(); setPhase('setup'); setParams({}, { replace: true }); };

  // ---------- views ----------
  if (viewing && phase !== 'run' && phase !== 'scoring') {
    return (
      <div className="space-y-4">
        <PageTitle title="🎓 IELTS Speaking report" subtitle={`${setById(viewing.setId)?.topic || viewing.setId} · ${MODE_LABEL[viewing.mode]} · ${prettyDate(viewing.date)}`} right={<button className="btn-soft !py-1.5 text-sm" onClick={reset} data-testid="ielts-new">New mock</button>} />
        {saved?.id === viewing.id && <p className="text-sm text-emerald-600 dark:text-emerald-300" data-testid="ielts-saved">✅ Saved. Your Speaking band on the IELTS Hub is updated.</p>}
        <IeltsReport session={viewing} />
        <Link to="/ielts" className="btn-ghost text-sm">← IELTS Hub</Link>
      </div>
    );
  }

  if (phase === 'scoring') {
    return (
      <div className="space-y-4">
        <PageTitle title="🎓 IELTS Speaking" subtitle={set?.topic} />
        <section className="card flex items-center gap-3 text-slate-600 dark:text-slate-300">{error ? null : <Spinner />} {error ? 'Scoring stopped.' : scoreNote || 'Scoring…'}</section>
        <ErrorBox error={error} onRetry={retry} />
        {error && <button className="btn-ghost text-sm" onClick={() => setPhase('run')}>← Back to my answers</button>}
      </div>
    );
  }

  if (phase === 'run' && set && step) {
    const partSteps = steps.filter((s) => s.part === step.part);
    const partIdx = steps.slice(0, idx + 1).filter((s) => s.part === step.part).length;
    const canNext = !listening && !busy && (answers[idx].trim().length > 0 || clips[idx].length > 0);
    const sweet = talkElapsed >= SWEET_FROM;
    return (
      <div className="space-y-4">
        <PageTitle title="🎓 IELTS Speaking" subtitle={`${set.topic} · ${MODE_LABEL[mode]} · target ${target}`} right={<button className="btn-ghost !py-1.5 text-sm" onClick={reset}>✕ Quit</button>} />
        <div className="flex gap-1" aria-label="Progress">{steps.map((_s, k) => <span key={k} className={`h-1.5 flex-1 rounded-full ${k < idx ? 'bg-blue-500' : k === idx ? 'bg-blue-300' : 'bg-slate-200 dark:bg-slate-700'}`} />)}</div>

        {step.part === 2 ? (
          <section className="card space-y-3" data-testid="ielts-part2">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">Part 2 · Cue card</p>
            <div className="rounded-xl border-2 border-dashed border-slate-300 p-4 dark:border-slate-700">
              <p className="font-semibold">{set.part2.prompt}</p>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">You should say:</p>
              <ul className="list-disc pl-5 text-sm text-slate-700 dark:text-slate-200">{set.part2.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
            </div>
            {p2 === 'prep' ? (
              <>
                <div className="flex items-center gap-3">
                  <span className="text-3xl font-bold tabular-nums" data-testid="prep-timer">{mmss(prepLeft)}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><div className="h-full bg-amber-400 transition-all" style={{ width: `${(prepLeft / PREP_SECONDS) * 100}%` }} /></div>
                </div>
                <textarea className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950" rows={3} placeholder="Notes: a few keywords for each bullet…" value={notes} onChange={(e) => setNotes(e.target.value)} data-testid="prep-notes" />
                <div className="flex flex-wrap gap-2">
                  <button className="btn-soft !py-1.5 text-sm" onClick={getHint} disabled={!!busy || !ai.hasKey} data-testid="prep-hint">{busy === 'hint' ? <Spinner /> : '💡'} Prep hint</button>
                  <button className="btn-primary !py-1.5 text-sm" onClick={beginTalk} data-testid="start-talk"><Icon name="mic" className="h-4 w-4" /> Start speaking early</button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3" data-testid="talk-timer-row">
                  <span className={`text-3xl font-bold tabular-nums ${sweet ? 'text-emerald-600 dark:text-emerald-400' : ''}`} data-testid="talk-timer">{mmss(Math.min(talkElapsed, TALK_SECONDS))}</span>
                  <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div className="absolute inset-y-0 bg-emerald-200 dark:bg-emerald-900/60" style={{ left: `${(SWEET_FROM / TALK_SECONDS) * 100}%`, right: 0 }} title="Sweet spot 1:30–2:00" />
                    <div className={`absolute inset-y-0 left-0 ${sweet ? 'bg-emerald-500' : 'bg-blue-500'}`} style={{ width: `${Math.min(100, (talkElapsed / TALK_SECONDS) * 100)}%` }} />
                  </div>
                  <span className={`chip ${sweet ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`} data-testid="sweet-spot">{talkElapsed >= TALK_SECONDS ? 'Time! 2:00' : sweet ? '✓ Sweet spot' : 'Aim for 1:30–2:00'}</span>
                </div>
                {(notes.trim() || hint) && (
                  <div className="rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
                    {notes.trim() && <p className="whitespace-pre-wrap"><span className="font-semibold">Your notes:</span> {notes}</p>}
                    {hint && <p className="mt-1"><span className="font-semibold">Cues:</span> {hint.cues.join(' · ')}</p>}
                  </div>
                )}
              </>
            )}
            {hint && p2 === 'prep' && (
              <div className="rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-950/30" data-testid="prep-hint-result">
                <p className="mb-1 text-xs font-semibold text-amber-800 dark:text-amber-300">Speaking cues</p>
                <ul className="list-disc pl-5">{hint.cues.map((c) => <li key={c}>{c}</li>)}</ul>
                <p className="mb-1 mt-2 text-xs font-semibold text-amber-800 dark:text-amber-300">Openers & transitions</p>
                <ul className="list-disc pl-5 italic">{hint.transitions.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
            )}
            {p2 === 'talk' && (
              <MicInput value={answers[idx]} onChange={setAnswer} onAudio={addClip} onListening={setListening} startKey={startKey} stopKey={stopKey} placeholder="Tap the mic and talk for up to 2 minutes (or type)…" rows={6} />
            )}
          </section>
        ) : (
          <section className="card space-y-3" data-testid="ielts-question">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">Part {step.part} · Question {partIdx} of {partSteps.length}{step.followUp ? ' · follow-up' : ''}</p>
            {busy === 'followup' ? (
              <div className="flex items-center gap-2 text-slate-500"><Spinner /> The examiner is thinking about what you said…</div>
            ) : (
              <p className="text-lg font-semibold" data-testid="ielts-q-text">{step.question}</p>
            )}
            <div className="flex items-center gap-2">
              <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => ask(step.question)} disabled={speaking || !step.question}>🔊 Hear again</button>
              {speaking && <span className="muted text-xs">Examiner speaking…</span>}
            </div>
            <MicInput value={answers[idx]} onChange={setAnswer} onAudio={addClip} onListening={setListening} placeholder={step.part === 1 ? 'Answer in 2–3 sentences…' : 'Give your opinion, a reason and an example…'} rows={4} />
          </section>
        )}

        <ErrorBox error={error} onRetry={retry} />
        {!(step.part === 2 && p2 === 'prep') && (
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-primary" onClick={next} disabled={!canNext} data-testid="ielts-next">
              {idx + 1 < steps.length ? 'Next question' : 'Finish & get my band'} <Icon name="send" className="h-4 w-4" />
            </button>
            {listening && <span className="muted text-xs">Stop the mic to continue.</span>}
          </div>
        )}
      </div>
    );
  }

  // setup
  const history = [...state.ieltsSpeaking].sort((a, b) => b.createdAt - a.createdAt);
  return (
    <div className="space-y-4">
      <PageTitle title="🎓 IELTS Speaking mock" subtitle="Real exam flow: Part 1 interview, Part 2 cue card, Part 3 discussion." right={<Link to="/ielts" className="btn-ghost !py-1.5 text-sm">IELTS Hub</Link>} />
      <section className="card space-y-4" data-testid="ielts-setup">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300" htmlFor="ielts-set">Exam set</label>
          <select id="ielts-set" className="w-full rounded-xl border border-slate-300 bg-white p-2 text-sm dark:border-slate-700 dark:bg-slate-950" value={setChoice} onChange={(e) => setSetChoice(e.target.value)} data-testid="ielts-set">
            <option value="random">🎲 Random unpractised set</option>
            {IELTS_SPEAKING_SETS.map((s) => <option key={s.id} value={s.id}>{practised.has(s.id) ? '✓ ' : ''}{s.topic}</option>)}
          </select>
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold text-slate-600 dark:text-slate-300">Mode</p>
          <div className="flex flex-wrap gap-1.5" data-testid="ielts-mode">{MODES.map((m) => <button key={m} className={chip(mode === m)} aria-pressed={mode === m} onClick={() => setMode(m)}>{MODE_LABEL[m]}</button>)}</div>
          <p className="muted mt-1 text-xs">{mode === 'full' ? 'About 12–14 minutes: 4 + 1 + 4 questions.' : mode === 'part2' ? '1 minute to prepare, then talk for up to 2 minutes.' : mode === 'part3' ? '4 deeper questions; one reacts to what you just said.' : '4 short questions about you.'}</p>
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold text-slate-600 dark:text-slate-300">Target band</p>
          <div className="flex flex-wrap gap-1.5" data-testid="ielts-target">{IELTS_TARGETS.map((b) => <button key={b} className={chip(target === b)} aria-pressed={target === b} onClick={() => setTarget(b)}>{b}</button>)}</div>
        </div>
        <button className="btn-primary" onClick={start} disabled={!ai.hasKey} data-testid="ielts-start"><Icon name="mic" className="h-4 w-4" /> Start {MODE_LABEL[mode].toLowerCase()}</button>
        <p className="muted text-xs">The examiner reads each question aloud. Answer with the mic (Chrome works best) or type.</p>
      </section>

      {history.length > 0 && (
        <section className="card space-y-2" data-testid="ielts-history">
          <h2 className="h-section">🗂️ Past mocks</h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {history.map((h) => (
              <li key={h.id}>
                <button className="flex w-full items-center gap-3 py-2 text-left text-sm" onClick={() => setParams({ session: h.id })}>
                  <span className="w-10 text-lg font-bold text-blue-600 dark:text-blue-400">{fmtBand(h.eval.overall)}</span>
                  <span className="min-w-0 flex-1"><span className="block font-medium">{setById(h.setId)?.topic || h.setId}</span><span className="muted text-xs">{MODE_LABEL[h.mode]} · {prettyDate(h.date)} · target {h.targetBand}</span></span>
                  <Icon name="chevron-down" className="h-4 w-4 -rotate-90 text-slate-400" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
