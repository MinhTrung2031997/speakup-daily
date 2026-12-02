// IELTS Writing (module 2 of the IELTS track). EL's bank + prompts (lib/ieltsWriting.ts): 12 Task 2 essays,
// 6 Task 1 Academic charts / tables, 6 Task 1 General Training letters. Timed workspace (40 / 20 min, pause,
// untimed), live word count, optional outline helper, local draft autosave, band report from
// ieltsWritingEvalPrompt, saved to ielts_writing_sessions. Revise & re-submit creates a new linked session.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStore } from '../lib/store';
import { useAIConfig } from '../lib/hooks';
import { errorText } from '../lib/gemini';
import { ieltsWritingEvaluate, ieltsWritingOutline } from '../lib/ai';
import { fmtBand, goalOf, IELTS_TARGETS } from '../lib/ielts';
import {
  clearDraft, countWords, FILTERS, findPrompt, fmtClock, loadDraft, pickWritingPrompt, promptsFor, saveDraft,
  task1For, TYPE_LABEL, WRITING_META, type WritingPrompt,
} from '../lib/ieltsWritingKit';
import { prettyDate, todayStr, uid } from '../lib/date';
import type { IeltsTargetBand, IeltsWritingOutline, IeltsWritingSession, IeltsWritingTask } from '../lib/types';
import IeltsWritingReport from '../components/IeltsWritingReport';
import WritingPromptCard from '../components/WritingPromptCard';
import { chip } from '../components/AnswerOptionsPicker';
import { ErrorBox, PageTitle, Spinner } from '../components/ui';

const MIN_SUBMIT_WORDS = 30;

export default function IeltsWriting() {
  const { state, update, logActivity } = useStore();
  const ai = useAIConfig();
  const [params, setParams] = useSearchParams();
  const goal = goalOf(state);
  const viewId = params.get('session');
  const viewing = viewId ? state.ieltsWriting.find((x) => x.id === viewId) : undefined;

  // ---- setup ----
  const qTask = params.get('task');
  const [taskNum, setTaskNum] = useState<1 | 2>(() => (qTask && qTask.startsWith('task1') ? 1 : 2));
  const [t1, setT1] = useState<IeltsWritingTask>(() => (qTask === 'task1_academic' || qTask === 'task1_general' ? qTask : task1For(goal.track)));
  useEffect(() => { if (!(qTask === 'task1_academic' || qTask === 'task1_general')) setT1(task1For(goal.track)); }, [goal.track, qTask]);
  const task: IeltsWritingTask = taskNum === 2 ? 'task2' : t1;
  const [filter, setFilter] = useState('all');
  const [choice, setChoice] = useState('random');
  const [target, setTarget] = useState<IeltsTargetBand>(goal.targetBand);
  useEffect(() => setTarget(goal.targetBand), [goal.targetBand]);
  const [timed, setTimed] = useState(true);
  useEffect(() => { setFilter('all'); setChoice('random'); }, [task]);

  // ---- write ----
  const [phase, setPhase] = useState<'setup' | 'write' | 'scoring'>('setup');
  const [w, setW] = useState<WritingPrompt | null>(null);
  const [essay, setEssay] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [outline, setOutline] = useState<IeltsWritingOutline | null>(null);
  const [notes, setNotes] = useState('');
  const [revisionOf, setRevisionOf] = useState<string | undefined>();
  const [restored, setRestored] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState<() => void>(() => () => {});
  const [savedId, setSavedId] = useState('');
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  // Restore an unsent draft after an accidental refresh.
  useEffect(() => {
    if (viewId) return;
    const d = loadDraft();
    const p = d && findPrompt(d.promptId);
    if (!d || !p) return;
    setW(p); setTarget(d.targetBand); setTimed(d.timed); setEssay(d.essay); setElapsed(d.elapsed || 0); setPaused(true);
    setOutline(d.outline || null); setNotes(d.notes || ''); setRevisionOf(d.revisionOf); setRestored(true); setPhase('write');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Timer (wall-clock based so it doesn't drift; pauses excluded).
  useEffect(() => {
    if (phase !== 'write' || paused) return;
    let last = Date.now();
    const t = setInterval(() => { const now = Date.now(); const d = (now - last) / 1000; last = now; setElapsed((e) => e + d); }, 500);
    return () => clearInterval(t);
  }, [phase, paused]);

  // Autosave the draft locally while writing.
  useEffect(() => {
    if (phase !== 'write' || !w) return;
    saveDraft({ task: w.task, promptId: w.id, targetBand: target, timed, essay, elapsed: Math.floor(elapsed), paused, ...(outline ? { outline } : {}), notes, ...(revisionOf ? { revisionOf } : {}), savedAt: Date.now() });
  }, [phase, w, target, timed, essay, Math.floor(elapsed / 5), paused, outline, notes, revisionOf]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => promptsFor(task).filter((x) => filter === 'all' || x.filter === filter), [task, filter]);
  const practised = useMemo(() => new Map(state.ieltsWriting.map((x) => [x.promptId, x.eval.overall] as const)), [state.ieltsWriting]);
  const history = useMemo(() => [...state.ieltsWriting].sort((a, b) => b.createdAt - a.createdAt), [state.ieltsWriting]);
  const preview = choice !== 'random' ? findPrompt(choice) : undefined;

  const begin = (p: WritingPrompt, opts: { essay?: string; revisionOf?: string; timed?: boolean } = {}) => {
    setW(p); setEssay(opts.essay || ''); setElapsed(0); setPaused(false); setOutline(null); setNotes(''); setRevisionOf(opts.revisionOf);
    if (opts.timed != null) setTimed(opts.timed);
    setRestored(false); setError(''); setSavedId(''); setPhase('write');
    setParams({}, { replace: true });
    window.scrollTo({ top: 0 });
  };
  const start = () => begin(choice === 'random' ? pickWritingPrompt(state, task, filter) : findPrompt(choice) || pickWritingPrompt(state, task, filter));

  const getOutline = async () => {
    if (!w) return;
    setBusy('outline'); setError('');
    try { const o = await ieltsWritingOutline(ai, { promptId: w.id, targetBand: target, notes }); if (alive.current) setOutline(o); }
    catch (e) { setError(errorText(e)); setRetry(() => getOutline); }
    finally { if (alive.current) setBusy(''); }
  };

  const words = countWords(essay);
  const submit = async () => {
    if (!w) return;
    setPhase('scoring'); setError(''); setRetry(() => submit);
    try {
      const ev = await ieltsWritingEvaluate(ai, { promptId: w.id, essay, targetBand: target });
      const session: IeltsWritingSession = {
        id: uid(), date: todayStr(), taskType: w.task, promptId: w.id, promptTitle: w.title, targetBand: target, essay: essay.trim(), wordCount: words,
        durationSec: Math.round(elapsed), timed, ...(outline ? { outline } : {}), eval: ev, ...(revisionOf ? { revisionOf } : {}), createdAt: Date.now(),
      };
      update((s) => ({ ...s, ieltsWriting: [...s.ieltsWriting, session] }));
      logActivity();
      clearDraft();
      if (!alive.current) return;
      setSavedId(session.id);
      setPhase('setup');
      setParams({ session: session.id }, { replace: true });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(errorText(e));
    }
  };
  const discard = () => {
    if (essay.trim() && !window.confirm('Discard this draft? Your text will be deleted.')) return;
    clearDraft(); setPhase('setup'); setEssay(''); setRestored(false);
  };
  const revise = (s: IeltsWritingSession) => { const p = findPrompt(s.promptId); if (p) { setTarget(s.targetBand); begin(p, { essay: s.essay, revisionOf: s.id, timed: false }); } };

  // ---------- report ----------
  if (viewing && phase === 'setup') {
    return (
      <div className="space-y-4">
        <PageTitle title="✍️ IELTS Writing report" subtitle={`${viewing.promptTitle} · ${WRITING_META[viewing.taskType].short} · ${prettyDate(viewing.date)}`} right={<button className="btn-soft !py-1.5 text-sm" onClick={() => setParams({}, { replace: true })} data-testid="writing-new">New task</button>} />
        {savedId === viewing.id && <p className="text-sm text-emerald-600 dark:text-emerald-300" data-testid="writing-saved">✅ Saved. Your Writing band on the IELTS Hub is updated.</p>}
        <IeltsWritingReport session={viewing} onRevise={() => revise(viewing)} />
        <Link to="/ielts" className="btn-ghost text-sm">← IELTS Hub</Link>
      </div>
    );
  }

  if (phase === 'scoring') {
    return (
      <div className="space-y-4">
        <PageTitle title="✍️ IELTS Writing" subtitle={w?.title} />
        <section className="card flex items-center gap-3 text-slate-600 dark:text-slate-300">{error ? null : <Spinner />} {error ? 'Scoring stopped. Your text is safe.' : 'The examiner is marking your writing… (about 20 seconds)'}</section>
        <ErrorBox error={error} onRetry={retry} />
        {error && <button className="btn-ghost text-sm" onClick={() => setPhase('write')}>← Back to my text</button>}
      </div>
    );
  }

  // ---------- workspace ----------
  if (phase === 'write' && w) {
    const meta = WRITING_META[w.task];
    const limit = meta.minutes * 60;
    const left = limit - elapsed;
    const over = timed && left < 0;
    const pct = Math.min(100, (words / meta.minWords) * 100);
    const met = words >= meta.minWords;
    return (
      <div className="space-y-4">
        <PageTitle title="✍️ IELTS Writing" subtitle={revisionOf ? 'Revise your text, then re-submit for a new score.' : `${meta.label} · target Band ${target}`} right={<button className="btn-ghost text-sm" onClick={discard} data-testid="writing-discard">Discard</button>} />
        {restored && <p className="rounded-xl bg-blue-50 p-2 text-sm text-blue-800 dark:bg-blue-950/40 dark:text-blue-200" data-testid="writing-restored">💾 Your unsent draft was restored. The timer is paused and starts again when you type or press Resume.</p>}
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <div className="space-y-4">
            <WritingPromptCard w={w} />
            <section className="card space-y-2" data-testid="writing-outline-card">
              <h2 className="h-section">🧭 Outline helper <span className="font-normal text-slate-400">(optional, 5 min)</span></h2>
              <p className="muted text-xs">A paragraph plan and 4 useful collocations. It never writes the essay for you.</p>
              <input className="input w-full" placeholder="Your rough ideas (optional): e.g. traffic, cheaper, metro line 1" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} data-testid="writing-outline-notes" />
              <button className="btn-soft !py-1.5 text-sm" onClick={getOutline} disabled={busy === 'outline'} data-testid="writing-outline-btn">{busy === 'outline' ? <Spinner /> : '🧭'} {outline ? 'New plan' : 'Plan my paragraphs'}</button>
              {outline && (
                <div className="space-y-3 rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-400/10" data-testid="writing-outline">
                  {outline.paragraphs.map((p, i) => (
                    <div key={i} data-testid="outline-paragraph">
                      <p className="font-semibold text-amber-900 dark:text-amber-200">{p.label}{p.goal && <span className="font-normal text-slate-600 dark:text-slate-300"> · {p.goal}</span>}</p>
                      <ul className="list-disc pl-5">{p.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
                    </div>
                  ))}
                  {outline.vocab.length > 0 && (
                    <div>
                      <p className="font-semibold text-amber-900 dark:text-amber-200">Useful collocations</p>
                      <ul className="mt-1 flex flex-wrap gap-1.5" data-testid="outline-vocab">{outline.vocab.map((v) => <li key={v.phrase} className="chip bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-200" title={v.meaning}>{v.phrase} <span className="text-slate-400">· {v.meaning}</span></li>)}</ul>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          <section className="card space-y-3 lg:sticky lg:top-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className={`font-mono text-2xl font-bold tabular-nums ${over ? 'text-rose-600 dark:text-rose-400' : timed && left < 300 ? 'text-amber-600 dark:text-amber-400' : ''}`} data-testid="writing-timer">
                {timed ? (over ? `+${fmtClock(-left)}` : fmtClock(left)) : fmtClock(elapsed)}
              </div>
              <span className="muted text-xs">{timed ? (over ? "Time's up in the real exam" : `of ${meta.minutes}:00`) : 'untimed'}</span>
              <button className="btn-soft !py-1 text-xs" onClick={() => setPaused((p) => !p)} data-testid="writing-pause">{paused ? '▶ Resume' : '⏸ Pause'}</button>
              <div className="ml-auto text-right">
                <div className={`text-sm font-semibold tabular-nums ${met ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-200'}`} data-testid="writing-words" data-met={met ? '1' : '0'}>{words} / {meta.minWords}+ words{met ? ' ✓' : ''}</div>
              </div>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className={`h-full rounded-full transition-all ${met ? 'bg-emerald-500' : 'bg-blue-500'}`} style={{ width: `${pct}%` }} /></div>
            <textarea
              className="input min-h-[22rem] w-full resize-y font-serif text-[16px] leading-7"
              placeholder={w.task === 'task1_general' ? 'Dear …,' : w.task === 'task1_academic' ? 'The bar chart / graph / table shows…' : 'Start with an introduction that paraphrases the question and gives your position…'}
              value={essay}
              onChange={(e) => { setEssay(e.target.value); if (paused) setPaused(false); }}
              spellCheck={false}
              autoCorrect="off"
              data-testid="writing-essay"
            />
            <p className="muted text-xs">💾 Autosaved on this device. Spell-check is off, like the real computer-based test.</p>
            {!met && words >= MIN_SUBMIT_WORDS && <p className="text-xs text-amber-700 dark:text-amber-300">Under {meta.minWords} words: you can still submit, but it lowers {meta.taskNum === 1 ? 'Task Achievement' : 'Task Response'}.</p>}
            <ErrorBox error={error} onRetry={retry} />
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn-primary" onClick={submit} disabled={words < MIN_SUBMIT_WORDS} data-testid="writing-submit">📨 {revisionOf ? 'Re-submit for a new score' : 'Submit for a band score'}</button>
              {words < MIN_SUBMIT_WORDS && <span className="muted text-xs">Write at least {MIN_SUBMIT_WORDS} words to get a score.</span>}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ---------- setup ----------
  return (
    <div className="space-y-4">
      <PageTitle title="✍️ IELTS Writing" subtitle="Timed Task 1 and Task 2, scored on the 4 official criteria." right={<Link to="/ielts" className="btn-ghost text-sm">IELTS Hub</Link>} />
      <section className="card space-y-3" data-testid="writing-setup">
        <div className="flex flex-wrap items-center gap-2" data-testid="writing-task">
          <span className="w-20 shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">Task</span>
          <button className={chip(taskNum === 2)} aria-pressed={taskNum === 2} onClick={() => setTaskNum(2)}>Task 2 · Essay (40 min, 250+)</button>
          <button className={chip(taskNum === 1)} aria-pressed={taskNum === 1} onClick={() => setTaskNum(1)}>Task 1 (20 min, 150+)</button>
        </div>
        {taskNum === 1 && (
          <div className="flex flex-wrap items-center gap-2" data-testid="writing-track">
            <span className="w-20 shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">Track</span>
            <button className={chip(t1 === 'task1_academic')} aria-pressed={t1 === 'task1_academic'} onClick={() => setT1('task1_academic')}>Academic · charts & tables</button>
            <button className={chip(t1 === 'task1_general')} aria-pressed={t1 === 'task1_general'} onClick={() => setT1('task1_general')}>General Training · letters</button>
            {t1 === task1For(goal.track) && <span className="muted text-xs">(your Hub track)</span>}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2" data-testid="writing-filter">
          <span className="w-20 shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">Type</span>
          {['all', ...FILTERS[task]].map((f) => <button key={f} className={chip(filter === f)} aria-pressed={filter === f} onClick={() => { setFilter(f); setChoice('random'); }}>{f === 'all' ? 'All' : TYPE_LABEL[f]}</button>)}
        </div>
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <span className="w-20 shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">Prompt</span>
          <select className="input min-w-0 flex-1" value={choice} onChange={(e) => setChoice(e.target.value)} data-testid="writing-prompt-select">
            <option value="random">🎲 Random unpractised</option>
            {list.map((p) => <option key={p.id} value={p.id}>{practised.has(p.id) ? `✓ ${fmtBand(practised.get(p.id))} · ` : ''}{p.title} ({TYPE_LABEL[p.filter]})</option>)}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-2" data-testid="writing-target">
          <span className="w-20 shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">Target band</span>
          {IELTS_TARGETS.map((b) => <button key={b} className={chip(target === b)} aria-pressed={target === b} onClick={() => setTarget(b)}>{b}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2" data-testid="writing-timing">
          <span className="w-20 shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">Timer</span>
          <button className={chip(timed)} aria-pressed={timed} onClick={() => setTimed(true)}>Timed ({WRITING_META[task].minutes}:00)</button>
          <button className={chip(!timed)} aria-pressed={!timed} onClick={() => setTimed(false)}>Untimed</button>
        </div>
        <button className="btn-primary" onClick={start} data-testid="writing-start">✍️ Start writing</button>
      </section>

      {preview && <WritingPromptCard w={preview} compact />}

      {history.length > 0 && (
        <section className="card space-y-2" data-testid="writing-history">
          <h2 className="h-section">📚 Your writing ({history.length})</h2>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {history.map((h) => (
              <li key={h.id}>
                <button className="flex w-full items-center gap-3 py-2 text-left" onClick={() => setParams({ session: h.id })}>
                  <span className="w-9 font-bold text-blue-600 dark:text-blue-400">{fmtBand(h.eval.overall)}</span>
                  <span className="min-w-0 flex-1">{h.promptTitle} <span className="muted text-xs">· {WRITING_META[h.taskType].short} · {h.wordCount} words · {prettyDate(h.date)}{h.revisionOf ? ' · revision' : ''}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

