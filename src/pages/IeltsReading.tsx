// IELTS Reading (module 3 of the IELTS track). EL's bank (lib/ieltsReading.ts): 4 Academic + 4 General Training
// passages, 6 questions each (TFNG, MCQ, matching headings, gap-fill). Split-screen timed workspace with a
// highlighter, graded locally with checkReadingAnswer + estimateReadingBand, review with click-to-highlight
// evidence, paraphrase map and an optional AI "Ask why". Saved to ielts_reading_sessions.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStore } from '../lib/store';
import { useAIConfig } from '../lib/hooks';
import { errorText } from '../lib/gemini';
import { ieltsReadingExplain } from '../lib/ai';
import { fmtBand, goalOf } from '../lib/ielts';
import type { ReadingPassage, ReadingQuestion } from '../lib/ieltsReading';
import {
  addRange, bestBands, byTypeOf, evidenceRange, gradeReading, overLimit, passageById, passagesFor, passageWords,
  pickReadingPassage, QTYPE_LABEL, QTYPE_SHORT, QTYPES, READING_TRACKS, readingTrackFor, TRACK_LABEL, type Range2,
} from '../lib/ieltsReadingKit';
import { fmtClock } from '../lib/ieltsWritingKit';
import { prettyDate, todayStr, uid } from '../lib/date';
import type { IeltsReadingSession, IeltsReadingTrack } from '../lib/types';
import ReadingPassageView, { type Highlights } from '../components/ReadingPassageView';
import { chip } from '../components/AnswerOptionsPicker';
import { ErrorBox, PageTitle, Spinner } from '../components/ui';

const pillCls = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs font-semibold transition ${on
  ? 'border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-500'
  : 'border-slate-300 bg-white text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'}`;

function QuestionInput({ q, n, value, onChange }: { q: ReadingQuestion; n: number; value: string; onChange: (v: string) => void }) {
  const over = q.type === 'gap' && overLimit(q, value);
  return (
    <li className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800" data-testid="reading-q" data-qid={q.id} data-type={q.type}>
      <p className="text-sm"><span className="mr-1.5 font-bold text-blue-600 dark:text-blue-400">{n}.</span>
        {q.type === 'heading' && <span className="mr-1 font-semibold">Paragraph {q.paragraphId}:</span>}{q.prompt}
        <span className="chip ml-2 bg-slate-100 text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">{QTYPE_SHORT[q.type]}</span></p>
      {q.type === 'tfng' && (
        <div className="flex flex-wrap gap-2">
          {(q.options || ['TRUE', 'FALSE', 'NOT GIVEN']).map((o) => <button key={o} type="button" className={pillCls(value === o)} aria-pressed={value === o} onClick={() => onChange(value === o ? '' : o)} data-testid="q-tfng-option">{o}</button>)}
        </div>
      )}
      {q.type === 'mcq' && (
        <div className="space-y-1.5">
          {(q.options || []).map((o) => (
            <label key={o} className={`flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-sm ${value === o ? 'bg-blue-50 dark:bg-blue-500/10' : ''}`}>
              <input type="radio" className="mt-1" name={`q-${q.id}`} checked={value === o} onChange={() => onChange(o)} data-testid="q-mcq-option" />
              <span className="min-w-0">{o}</span>
            </label>
          ))}
        </div>
      )}
      {q.type === 'heading' && (
        <select className="input w-full text-sm" value={value} onChange={(e) => onChange(e.target.value)} data-testid="q-heading-select">
          <option value="">Choose a heading…</option>
          {(q.options || []).map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      )}
      {q.type === 'gap' && (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <input className={`input min-w-0 flex-1 text-sm ${over ? '!border-rose-500' : ''}`} value={value} maxLength={80} onChange={(e) => onChange(e.target.value)} placeholder="Your answer" autoCapitalize="off" autoCorrect="off" spellCheck={false} data-testid="q-gap-input" />
            {q.wordLimit && <span className="chip bg-amber-100 text-[11px] font-semibold text-amber-800 dark:bg-amber-400/15 dark:text-amber-200" data-testid="gap-limit">{q.wordLimit}</span>}
          </div>
          {over && <p className="text-xs font-medium text-rose-600 dark:text-rose-400" data-testid="gap-warning">⚠️ Too many words: the limit is {q.wordLimit}. In the real test an answer over the limit is marked wrong.</p>}
        </div>
      )}
    </li>
  );
}

export default function IeltsReading() {
  const { state, update, logActivity } = useStore();
  const ai = useAIConfig();
  const [params, setParams] = useSearchParams();
  const goal = goalOf(state);
  const viewId = params.get('session');
  const viewing = viewId ? (state.ieltsReading || []).find((x) => x.id === viewId) : undefined;

  // ---- setup ----
  const hubTrack = readingTrackFor(goal.track);
  const [track, setTrack] = useState<IeltsReadingTrack>(hubTrack);
  useEffect(() => setTrack(hubTrack), [hubTrack]);
  const [timed, setTimed] = useState(true);

  // ---- test ----
  const [phase, setPhase] = useState<'setup' | 'test'>('setup');
  const [p, setP] = useState<ReadingPassage | null>(null);
  const [given, setGiven] = useState<Record<string, string>>({});
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [tab, setTab] = useState<'passage' | 'questions'>('passage');
  const [hl, setHl] = useState<Highlights>({});
  const [hasSel, setHasSel] = useState(false);
  const sel = useRef<{ ranges: Record<string, Range2> | null; at: number }>({ ranges: null, at: 0 });
  const [savedId, setSavedId] = useState('');
  // ---- review ----
  const [active, setActive] = useState('');
  const [focusKey, setFocusKey] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  useEffect(() => {
    if (phase !== 'test' || paused) return;
    let last = Date.now();
    const t = setInterval(() => { const now = Date.now(); const d = (now - last) / 1000; last = now; setElapsed((e) => e + d); }, 500);
    return () => clearInterval(t);
  }, [phase, paused]);

  // Keep the last non-empty selection briefly so a tap on "Highlight" (which collapses it on mobile) still works.
  const onSelect = useCallback((r: Record<string, Range2> | null) => {
    if (r) { sel.current = { ranges: r, at: 0 }; setHasSel(true); }
    else if (sel.current.ranges && !sel.current.at) { sel.current.at = Date.now(); setTimeout(() => { if (sel.current.at && Date.now() - sel.current.at >= 1500) { sel.current = { ranges: null, at: 0 }; setHasSel(false); } }, 1600); }
  }, []);
  const doHighlight = () => {
    const r = sel.current.ranges;
    if (!r) return;
    setHl((h) => { const n = { ...h }; for (const [k, v] of Object.entries(r)) n[k] = addRange(n[k] || [], v); return n; });
    sel.current = { ranges: null, at: 0 }; setHasSel(false);
    window.getSelection()?.removeAllRanges();
  };
  const removeHl = (para: string, start: number) => setHl((h) => ({ ...h, [para]: (h[para] || []).filter((x) => x[0] !== start) }));

  const best = useMemo(() => bestBands(state), [state]);
  const history = useMemo(() => [...(state.ieltsReading || [])].sort((a, b) => b.createdAt - a.createdAt), [state.ieltsReading]);

  const begin = (x: ReadingPassage, opts: { timed?: boolean } = {}) => {
    setP(x); setGiven({}); setElapsed(0); setPaused(false); setTab('passage'); setHl({}); setActive(''); setError(''); setSavedId('');
    if (opts.timed != null) setTimed(opts.timed);
    setPhase('test'); setParams({}, { replace: true });
    window.scrollTo({ top: 0 });
  };

  const answered = p ? p.questions.filter((q) => (given[q.id] || '').trim()).length : 0;
  const submit = () => {
    if (!p) return;
    const left = p.questions.length - answered;
    if (left > 0 && !window.confirm(`${left} question${left > 1 ? 's are' : ' is'} unanswered. Submit anyway?`)) return;
    const g = gradeReading(p, given);
    const session: IeltsReadingSession = {
      id: uid(), date: todayStr(), track: p.track, passageId: p.id, passageTitle: p.title, timed, durationSec: Math.round(elapsed),
      correct: g.correct, total: g.total, band: g.band, answers: g.answers, createdAt: Date.now(),
    };
    update((s) => ({ ...s, ieltsReading: [...(s.ieltsReading || []), session] }));
    logActivity();
    setSavedId(session.id); setPhase('setup'); setActive(''); setTab('questions');
    setParams({ session: session.id }, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const quit = () => {
    if (answered > 0 && !window.confirm('Leave this passage? Your answers will be lost.')) return;
    setPhase('setup');
  };

  const showEvidence = (qid: string) => { setActive(qid); setTab('passage'); setFocusKey(`${qid}-${Date.now()}`); };
  const askWhy = async (s: IeltsReadingSession, qid: string) => {
    const a = s.answers.find((x) => x.qid === qid);
    setBusy(qid); setError('');
    try {
      const why = await ieltsReadingExplain(ai, { passageId: s.passageId, questionId: qid, userAnswer: a?.answer || '' });
      update((st) => ({ ...st, ieltsReading: (st.ieltsReading || []).map((x) => (x.id === s.id ? { ...x, explains: { ...(x.explains || {}), [qid]: why } } : x)) }));
    } catch (e) { if (alive.current) setError(errorText(e)); }
    finally { if (alive.current) setBusy(''); }
  };

  const tabs = (
    <div className="flex gap-1 rounded-xl bg-slate-100 p-1 lg:hidden dark:bg-slate-800" data-testid="reading-tabs">
      {(['passage', 'questions'] as const).map((t) => (
        <button key={t} className={`flex-1 rounded-lg py-1.5 text-sm font-semibold ${tab === t ? 'bg-white shadow-sm dark:bg-slate-900' : 'text-slate-500'}`} aria-pressed={tab === t} onClick={() => setTab(t)} data-testid={`reading-tab-${t}`}>
          {t === 'passage' ? '📄 Passage' : `❓ Questions${phase === 'test' && p ? ` (${answered}/${p.questions.length})` : ''}`}
        </button>
      ))}
    </div>
  );
  const col = 'min-w-0 lg:max-h-[calc(100vh-10rem)] lg:overflow-y-auto lg:pr-1';

  // ---------- review ----------
  const vp = viewing ? passageById(viewing.passageId) : undefined;
  if (viewing && phase === 'setup') {
    if (!vp) return <div className="card">This passage is no longer in the bank. <button className="btn-ghost" onClick={() => setParams({})}>Back</button></div>;
    const bt = byTypeOf(viewing);
    const aq = vp.questions.find((q) => q.id === active);
    const ev = aq ? evidenceRange(vp, aq) : null;
    return (
      <div className="space-y-4">
        <PageTitle title="📖 IELTS Reading review" subtitle={`${viewing.passageTitle} · ${TRACK_LABEL[viewing.track]} · ${prettyDate(viewing.date)}`} right={<button className="btn-soft !py-1.5 text-sm" onClick={() => setParams({}, { replace: true })} data-testid="reading-new">New passage</button>} />
        {savedId === viewing.id && <p className="text-sm text-emerald-600 dark:text-emerald-300" data-testid="reading-saved">✅ Saved. Your Reading band on the IELTS Hub is updated.</p>}
        <section className="card flex flex-wrap items-center gap-x-6 gap-y-3">
          <div><div className="muted text-xs">Score</div><div className="text-2xl font-bold" data-testid="reading-score">{viewing.correct} / {viewing.total}</div></div>
          <div><div className="muted text-xs">Estimated band</div><div className="text-2xl font-bold text-blue-600 dark:text-blue-400" data-testid="reading-band">{fmtBand(viewing.band)}</div></div>
          <div><div className="muted text-xs">Time</div><div className="text-2xl font-bold tabular-nums" data-testid="reading-time">{fmtClock(viewing.durationSec)}</div><div className="muted text-[11px]">{viewing.timed ? `limit ${vp.minutes}:00${viewing.durationSec > vp.minutes * 60 ? ' · over time' : ''}` : 'untimed'}</div></div>
          <ul className="flex min-w-0 flex-wrap gap-1.5 text-xs" data-testid="reading-bytype">
            {QTYPES.filter((t) => bt[t]).map((t) => { const x = bt[t]!; return <li key={t} className={`chip ${x.correct === x.total ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200' : 'bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-200'}`} title={QTYPE_LABEL[t]}>{QTYPE_SHORT[t]} {x.correct}/{x.total}</li>; })}
          </ul>
          <button className="btn-primary ml-auto" onClick={() => begin(vp, { timed: viewing.timed })} data-testid="reading-retry">🔁 Retry passage</button>
        </section>
        <p className="muted text-xs">Band is an estimate from a 6-question passage ({TRACK_LABEL[viewing.track]} scale). Tap a question to see the proof in the passage.</p>
        <ErrorBox error={error} />
        {tabs}
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <section className={`card ${col} ${tab === 'passage' ? 'block' : 'hidden'} lg:block`}>
            <ReadingPassageView passage={vp} highlights={p?.id === vp.id ? hl : {}} evidence={aq && ev ? { para: aq.evidenceParagraph, range: ev } : null} focusKey={focusKey} />
          </section>
          <section className={`${col} ${tab === 'questions' ? 'block' : 'hidden'} lg:block`}>
            <ol className="space-y-3">
              {vp.questions.map((q, i) => {
                const a = viewing.answers.find((x) => x.qid === q.id);
                const why = viewing.explains?.[q.id];
                const on = active === q.id;
                return (
                  <li key={q.id} className={`card space-y-2 !p-3 ${on ? 'ring-2 ring-emerald-400' : ''}`} data-testid="reading-review-q" data-qid={q.id} data-correct={a?.correct ? '1' : '0'}>
                    <button className="block w-full text-left text-sm" onClick={() => showEvidence(q.id)}>
                      <span className="mr-1">{a?.correct ? '✅' : '❌'}</span><span className="mr-1 font-bold">{i + 1}.</span>
                      {q.type === 'heading' && <span className="mr-1 font-semibold">Paragraph {q.paragraphId}:</span>}{q.prompt}
                      <span className="chip ml-2 bg-slate-100 text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">{QTYPE_SHORT[q.type]}</span>
                    </button>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      <span>Your answer: <b className={a?.correct ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}>{a?.answer || '(blank)'}</b></span>
                      {!a?.correct && <span>Correct: <b className="text-emerald-700 dark:text-emerald-300" data-testid="reading-correct-answer">{q.answer}</b></span>}
                    </div>
                    <button className="btn-soft !py-1 text-xs" onClick={() => showEvidence(q.id)} data-testid="reading-show-evidence">🔎 Show in passage (Paragraph {q.evidenceParagraph})</button>
                    {q.paraphraseMap.length > 0 && (
                      <div className="rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800/60" data-testid="reading-paraphrase">
                        <p className="mb-1 font-semibold text-slate-600 dark:text-slate-300">Paraphrase map</p>
                        <ul className="space-y-1">{q.paraphraseMap.map((m, k) => <li key={k} className="flex flex-wrap items-center gap-1.5"><span className="rounded bg-blue-100 px-1.5 py-0.5 text-blue-900 dark:bg-blue-500/20 dark:text-blue-100">{m.questionWords}</span><span aria-hidden>↔</span><span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100">{m.passageWords}</span></li>)}</ul>
                      </div>
                    )}
                    <p className="text-sm text-slate-700 dark:text-slate-300" data-testid="reading-explanation">💡 {q.explanation}</p>
                    {why ? (
                      <div className="space-y-1 rounded-lg bg-violet-50 p-2 text-sm dark:bg-violet-500/10" data-testid="reading-why">
                        {why.trapType && <span className="chip bg-violet-200 text-[11px] font-semibold text-violet-900 dark:bg-violet-400/20 dark:text-violet-100">Trap: {why.trapType}</span>}
                        <p>{why.explanation}</p>
                        {why.tip && <p className="text-xs text-violet-800 dark:text-violet-200">👉 {why.tip}</p>}
                      </div>
                    ) : (
                      <button className="btn-ghost !px-0 !py-0.5 text-xs text-violet-700 dark:text-violet-300" onClick={() => askWhy(viewing, q.id)} disabled={!!busy} data-testid="reading-ask-why">{busy === q.id ? <Spinner /> : '🤖'} Ask why {a?.correct ? '(AI)' : 'I got it wrong (AI)'}</button>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      </div>
    );
  }

  // ---------- workspace ----------
  if (phase === 'test' && p) {
    const limit = p.minutes * 60;
    const left = limit - elapsed;
    const over = timed && left < 0;
    return (
      <div className="space-y-3">
        <PageTitle title="📖 IELTS Reading" subtitle={`${TRACK_LABEL[p.track]} · ${p.topic}`} right={<button className="btn-ghost text-sm" onClick={quit} data-testid="reading-quit">Quit</button>} />
        <section className="card sticky top-16 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 !py-2.5">
          <div className={`font-mono text-2xl font-bold tabular-nums ${over ? 'text-rose-600 dark:text-rose-400' : timed && left < 120 ? 'text-amber-600 dark:text-amber-400' : ''}`} data-testid="reading-timer" data-over={over ? '1' : '0'}>
            {timed ? (over ? `+${fmtClock(-left)}` : fmtClock(left)) : fmtClock(elapsed)}
          </div>
          <span className="muted text-xs">{timed ? (over ? 'over time' : `of ${p.minutes}:00`) : 'untimed'}</span>
          <button className="btn-soft !py-1 text-xs" onClick={() => setPaused((x) => !x)} data-testid="reading-pause">{paused ? '▶ Resume' : '⏸ Pause'}</button>
          <span className="text-sm font-semibold tabular-nums" data-testid="reading-progress">{answered} / {p.questions.length} answered</span>
          <button className="btn-primary ml-auto !py-1.5 text-sm" onClick={submit} data-testid="reading-submit">Submit</button>
        </section>
        {tabs}
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <section className={`card space-y-3 ${col} ${tab === 'passage' ? 'block' : 'hidden'} lg:block`}>
            <div className="-mx-1 flex flex-wrap lg:sticky lg:top-0 lg:z-[1] items-center gap-2 bg-white/95 px-1 py-1 dark:bg-slate-900/95">
              <button className="btn-soft !py-1 text-xs" onMouseDown={(e) => e.preventDefault()} onClick={doHighlight} disabled={!hasSel} data-testid="reading-highlight-btn">🖍 Highlight</button>
              <button className="btn-ghost !py-1 text-xs" onClick={() => setHl({})} disabled={!Object.values(hl).some((x) => x.length)} data-testid="reading-clear-hl">Clear highlights</button>
              <span className="muted text-[11px]">Select text, then Highlight. Tap a highlight to remove it.</span>
            </div>
            <ReadingPassageView passage={p} highlights={hl} onRemove={removeHl} onSelect={onSelect} />
            {hasSel && <button className="btn-primary fixed bottom-24 right-4 z-30 !rounded-full shadow-lg lg:hidden" onMouseDown={(e) => e.preventDefault()} onClick={doHighlight} data-testid="reading-highlight-float">🖍 Highlight</button>}
          </section>
          <section className={`${col} ${tab === 'questions' ? 'block' : 'hidden'} lg:block`}>
            <ol className="space-y-3" data-testid="reading-questions">
              {p.questions.map((q, i) => <QuestionInput key={q.id} q={q} n={i + 1} value={given[q.id] || ''} onChange={(v) => setGiven((g) => ({ ...g, [q.id]: v }))} />)}
            </ol>
            <button className="btn-primary mt-3 w-full lg:hidden" onClick={submit}>Submit answers</button>
          </section>
        </div>
      </div>
    );
  }

  // ---------- setup ----------
  const list = passagesFor(track);
  const done = new Set((state.ieltsReading || []).map((x) => x.passageId));
  return (
    <div className="space-y-4">
      <PageTitle title="📖 IELTS Reading" subtitle="Timed passages with all 4 question types, then the proof sentence for every answer." right={<Link to="/ielts" className="btn-ghost text-sm">IELTS Hub</Link>} />
      <section className="card space-y-3" data-testid="reading-setup">
        <div className="flex flex-wrap items-center gap-2" data-testid="reading-track">
          <span className="w-16 shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">Track</span>
          {READING_TRACKS.map((t) => <button key={t} className={chip(track === t)} aria-pressed={track === t} onClick={() => setTrack(t)}>{TRACK_LABEL[t]}</button>)}
          {track === hubTrack && <span className="muted text-xs">(your Hub track)</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2" data-testid="reading-timing">
          <span className="w-16 shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">Timer</span>
          <button className={chip(timed)} aria-pressed={timed} onClick={() => setTimed(true)}>Timed</button>
          <button className={chip(!timed)} aria-pressed={!timed} onClick={() => setTimed(false)}>Untimed</button>
        </div>
        <button className="btn-primary" onClick={() => begin(pickReadingPassage(state, track))} data-testid="reading-random">🎲 Random unpractised passage</button>
      </section>

      <ul className="grid gap-3 sm:grid-cols-2">
        {list.map((x) => (
          <li key={x.id}>
            <button className="card block h-full w-full space-y-1 text-left transition hover:ring-2 hover:ring-blue-300" onClick={() => begin(x)} data-testid="reading-passage" data-id={x.id}>
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1 font-semibold">{x.title}</span>
                {done.has(x.id) && <span className="chip shrink-0 bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200" data-testid="reading-best">✓ {fmtBand(best.get(x.id))}</span>}
              </div>
              <p className="muted text-xs">{x.topic} · {passageWords(x)} words · {x.minutes} min · {x.questions.length} questions</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{[...new Set(x.questions.map((q) => QTYPE_SHORT[q.type]))].join(' · ')}</p>
            </button>
          </li>
        ))}
      </ul>

      {history.length > 0 && (
        <section className="card space-y-2" data-testid="reading-history">
          <h2 className="h-section">📚 Your reading ({history.length})</h2>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {history.map((h) => (
              <li key={h.id}>
                <button className="flex w-full items-center gap-3 py-2 text-left" onClick={() => setParams({ session: h.id })}>
                  <span className="w-9 font-bold text-blue-600 dark:text-blue-400">{fmtBand(h.band)}</span>
                  <span className="min-w-0 flex-1">{h.passageTitle} <span className="muted text-xs">· {h.correct}/{h.total} · {TRACK_LABEL[h.track]} · {fmtClock(h.durationSec)} · {prettyDate(h.date)}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
