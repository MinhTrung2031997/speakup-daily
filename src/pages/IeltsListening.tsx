// IELTS Listening (module 4 of the IELTS track). EL's bank (lib/ieltsListening.ts): 8 sets (2 per Section 1-4),
// 6 questions each (gap-fill with word limits, 3-option MCQ, matching). Exam Mode plays once with no pause;
// Practice Mode has pause, line replay, speed and an optional transcript. Graded locally with
// checkListeningAnswer + estimateListeningBand; review = transcript with answer + trap highlights, jump to line,
// optional AI "Explain trap". Saved to ielts_listening_sessions.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStore } from '../lib/store';
import { useAIConfig } from '../lib/hooks';
import { errorText } from '../lib/gemini';
import { ieltsListeningExplain } from '../lib/ai';
import { fmtBand } from '../lib/ielts';
import type { ListeningQuestion, ListeningSet } from '../lib/ieltsListening';
import {
  ACCENT_FLAG, accentsOf, gradeListening, lineMarks, lineSegments, listeningBestBands, listeningByType, listeningSetById, listeningSetsFor,
  LQTYPE_LABEL, LQTYPES, MODE_LABEL, overLimitL, pickListeningSet, SECTION_INFO, SECTIONS, speakersOf, SPEEDS,
} from '../lib/ieltsListeningKit';
import { fmtClock } from '../lib/ieltsWritingKit';
import { useLinePlayer } from '../lib/useLinePlayer';
import { prettyDate, todayStr, uid } from '../lib/date';
import type { IeltsListeningMode, IeltsListeningSection, IeltsListeningSession } from '../lib/types';
import { chip } from '../components/AnswerOptionsPicker';
import { ErrorBox, PageTitle, Spinner } from '../components/ui';

function QuestionInput({ q, n, value, onChange }: { q: ListeningQuestion; n: number; value: string; onChange: (v: string) => void }) {
  const over = overLimitL(q, value);
  return (
    <li className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800" data-testid="listening-q" data-qid={q.id} data-type={q.type}>
      <p className="text-sm"><span className="mr-1.5 font-bold text-blue-600 dark:text-blue-400">{n}.</span>{q.prompt}
        <span className="chip ml-2 bg-slate-100 text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">{LQTYPE_LABEL[q.type]}</span></p>
      {q.type === 'mcq' && (
        <div className="space-y-1.5">
          {(q.options || []).map((o) => (
            <label key={o} className={`flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-sm ${value === o ? 'bg-blue-50 dark:bg-blue-500/10' : ''}`}>
              <input type="radio" className="mt-1" name={`lq-${q.id}`} checked={value === o} onChange={() => onChange(o)} data-testid="lq-mcq-option" />
              <span className="min-w-0">{o}</span>
            </label>
          ))}
        </div>
      )}
      {q.type === 'matching' && (
        <select className="input w-full text-sm" value={value} onChange={(e) => onChange(e.target.value)} data-testid="lq-matching-select">
          <option value="">Choose…</option>
          {(q.options || []).map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      )}
      {q.type === 'gap' && (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <input className={`input min-w-0 flex-1 text-sm ${over ? '!border-rose-500' : ''}`} value={value} maxLength={60} onChange={(e) => onChange(e.target.value)} placeholder="Your answer" autoCapitalize="off" autoCorrect="off" spellCheck={false} data-testid="lq-gap-input" />
            {q.wordLimit && <span className="chip bg-amber-100 text-[11px] font-semibold text-amber-800 dark:bg-amber-400/15 dark:text-amber-200" data-testid="lgap-limit">{q.wordLimit}</span>}
          </div>
          {over && <p className="text-xs font-medium text-rose-600 dark:text-rose-400" data-testid="lgap-warning">⚠️ Too many words: the limit is {q.wordLimit}. In the real test an answer over the limit is marked wrong.</p>}
        </div>
      )}
    </li>
  );
}

/** Full transcript; in review it shows the answer (emerald) and trap (amber) quotes and a Play button per line. */
function Transcript({ set, review, current, active, onPlay, playingIdx }: {
  set: ListeningSet; review: boolean; current?: number; active?: string; onPlay?: (i: number) => void; playingIdx?: number;
}) {
  const marks = useMemo(() => (review ? lineMarks(set) : new Map()), [set, review]);
  const aq = set.questions.find((q) => q.id === active);
  const qNum = (qid: string) => set.questions.findIndex((q) => q.id === qid) + 1;
  return (
    <ol className="space-y-2" data-testid="listening-transcript">
      {set.transcript.map((l, i) => {
        const segs = lineSegments(l.text, marks.get(l.id) || []);
        const traps = review ? set.questions.filter((q) => q.distractorLineId === l.id && q.distractorNote) : [];
        const hot = aq && (aq.answerLineId === l.id || aq.distractorLineId === l.id);
        return (
          <li key={l.id} id={`tl-${l.id}`} className={`scroll-mt-28 rounded-xl p-2 transition ${hot ? 'bg-blue-50 ring-2 ring-blue-300 dark:bg-blue-500/10' : current === i ? 'bg-amber-50 dark:bg-amber-400/10' : ''}`} data-testid="transcript-line" data-id={l.id}>
            <div className="mb-0.5 flex items-center gap-2">
              <span className="chip bg-slate-800 text-[11px] font-semibold text-white dark:bg-slate-200 dark:text-slate-900">{ACCENT_FLAG[l.accent]} {l.speaker}</span>
              <span className="text-[10px] text-slate-400">{l.accent}</span>
              {onPlay && <button className="btn-ghost ml-auto !px-2 !py-0.5 text-xs" onClick={() => onPlay(i)} data-testid="transcript-play" aria-label={`Play line ${i + 1}`}>{playingIdx === i ? '🔊' : '▶'} Play</button>}
            </div>
            <p className="text-[15px] leading-7">
              {segs.map((s) => {
                if (!s.answer.length && !s.trap.length) return <span key={s.start}>{s.text}</span>;
                if (s.answer.length) return <mark key={s.start} className={`rounded bg-emerald-200 px-0.5 text-emerald-950 dark:bg-emerald-400/30 dark:text-emerald-50 ${active && s.answer.includes(active) ? 'ring-2 ring-emerald-500' : ''}`} data-testid="answer-mark" data-qids={s.answer.join(',')} title={`Answer to Q${s.answer.map(qNum).join(', Q')}`}>{s.text}</mark>;
                return <mark key={s.start} className={`rounded bg-amber-200 px-0.5 text-amber-950 line-through decoration-rose-500/70 dark:bg-amber-400/30 dark:text-amber-50 ${active && s.trap.includes(active) ? 'ring-2 ring-rose-400' : ''}`} data-testid="trap-mark" data-qids={s.trap.join(',')} title={`Trap for Q${s.trap.map(qNum).join(', Q')}`}>{s.text}</mark>;
              })}
            </p>
            {traps.map((q) => (
              <p key={q.id} className="mt-1 flex items-start gap-1.5 rounded-lg bg-rose-50 px-2 py-1 text-xs text-rose-900 dark:bg-rose-500/10 dark:text-rose-100" data-testid="trap-note">
                <span className="chip shrink-0 bg-rose-600 text-[10px] font-bold text-white" data-testid="trap-badge">Trap Q{qNum(q.id)}</span><span>{q.distractorNote}</span>
              </p>
            ))}
          </li>
        );
      })}
    </ol>
  );
}

export default function IeltsListening() {
  const { state, update, logActivity } = useStore();
  const ai = useAIConfig();
  const [params, setParams] = useSearchParams();
  const viewId = params.get('session');
  const viewing = viewId ? (state.ieltsListening || []).find((x) => x.id === viewId) : undefined;

  const [section, setSection] = useState<IeltsListeningSection | 'all'>('all');
  const [mode, setMode] = useState<IeltsListeningMode>('exam');
  const [phase, setPhase] = useState<'setup' | 'test'>('setup');
  const [set, setSet] = useState<ListeningSet | null>(null);
  const [given, setGiven] = useState<Record<string, string>>({});
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [speed, setSpeed] = useState<number>(1);
  const [showTx, setShowTx] = useState(false);
  const [savedId, setSavedId] = useState('');
  const [active, setActive] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const vset = viewing ? listeningSetById(viewing.setId) : undefined;
  const lines = useMemo(() => (phase === 'test' ? set?.transcript : vset?.transcript) || [], [phase, set, vset]);
  const player = useLinePlayer(lines, phase === 'test' && mode === 'practice' ? speed : 1);

  useEffect(() => {
    if (phase !== 'test') return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [phase]);

  const best = useMemo(() => listeningBestBands(state), [state]);
  const history = useMemo(() => [...(state.ieltsListening || [])].sort((a, b) => b.createdAt - a.createdAt), [state.ieltsListening]);

  const begin = (x: ListeningSet, m: IeltsListeningMode = mode) => {
    player.reset();
    setSet(x); setMode(m); setGiven({}); setStartedAt(Date.now()); setNow(Date.now()); setShowTx(false); setSpeed(1); setActive(''); setError(''); setSavedId('');
    setPhase('test'); setParams({}, { replace: true });
    window.scrollTo({ top: 0 });
  };
  const answered = set ? set.questions.filter((q) => (given[q.id] || '').trim()).length : 0;
  const submit = () => {
    if (!set) return;
    const left = set.questions.length - answered;
    if (player.playing && !window.confirm('The recording is still playing. Submit now?')) return;
    if (left > 0 && !window.confirm(`${left} question${left > 1 ? 's are' : ' is'} unanswered. Submit anyway?`)) return;
    player.stop();
    const g = gradeListening(set, given);
    const session: IeltsListeningSession = {
      id: uid(), date: todayStr(), section: set.section, setId: set.id, setTitle: set.title, mode, durationSec: Math.round((Date.now() - startedAt) / 1000),
      correct: g.correct, total: g.total, band: g.band, answers: g.answers, createdAt: Date.now(),
    };
    update((s) => ({ ...s, ieltsListening: [...(s.ieltsListening || []), session] }));
    logActivity();
    player.reset();
    setSavedId(session.id); setPhase('setup'); setActive('');
    setParams({ session: session.id }, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const quit = () => {
    if ((answered > 0 || player.played > 0 || player.playing) && !window.confirm(mode === 'exam' ? 'Stop the recording and leave? In Exam Mode it cannot be resumed.' : 'Leave this set? Your answers will be lost.')) return;
    player.reset(); setPhase('setup');
  };
  const jump = (qid: string) => {
    setActive(qid);
    const q = vset?.questions.find((x) => x.id === qid);
    if (q) setTimeout(() => document.getElementById(`tl-${q.distractorLineId && vset!.transcript.findIndex((l) => l.id === q.distractorLineId) < vset!.transcript.findIndex((l) => l.id === q.answerLineId) ? q.distractorLineId : q.answerLineId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };
  const explain = async (s: IeltsListeningSession, qid: string) => {
    const a = s.answers.find((x) => x.qid === qid);
    setBusy(qid); setError('');
    try {
      const why = await ieltsListeningExplain(ai, { setId: s.setId, questionId: qid, userAnswer: a?.answer || '' });
      update((st) => ({ ...st, ieltsListening: (st.ieltsListening || []).map((x) => (x.id === s.id ? { ...x, explains: { ...(x.explains || {}), [qid]: why } } : x)) }));
    } catch (e) { if (alive.current) setError(errorText(e)); }
    finally { if (alive.current) setBusy(''); }
  };
  const voiceNote = player.via === 'browser' ? <span className="muted text-[11px]" data-testid="listening-voice-fallback">Using the device voice (natural voice unavailable right now).</span> : null;

  // ---------- review ----------
  if (viewing && phase === 'setup') {
    if (!vset) return <div className="card">This set is no longer in the bank. <button className="btn-ghost" onClick={() => setParams({})}>Back</button></div>;
    const bt = listeningByType(viewing);
    return (
      <div className="space-y-4">
        <PageTitle title="🎧 IELTS Listening review" subtitle={`${viewing.setTitle} · Section ${viewing.section} · ${prettyDate(viewing.date)}`} right={<button className="btn-soft !py-1.5 text-sm" onClick={() => { player.reset(); setParams({}, { replace: true }); }} data-testid="listening-new">New set</button>} />
        {savedId === viewing.id && <p className="text-sm text-emerald-600 dark:text-emerald-300" data-testid="listening-saved">✅ Saved. Your Listening band on the IELTS Hub is updated.</p>}
        <section className="card flex flex-wrap items-center gap-x-6 gap-y-3">
          <div><div className="muted text-xs">Score</div><div className="text-2xl font-bold" data-testid="listening-score">{viewing.correct} / {viewing.total}</div></div>
          <div><div className="muted text-xs">Estimated band</div><div className="text-2xl font-bold text-blue-600 dark:text-blue-400" data-testid="listening-band">{fmtBand(viewing.band)}</div></div>
          <div><div className="muted text-xs">Mode · time</div><div className="text-lg font-bold" data-testid="listening-mode-badge">{MODE_LABEL[viewing.mode]}</div><div className="muted text-[11px] tabular-nums">{fmtClock(viewing.durationSec)}</div></div>
          <ul className="flex min-w-0 flex-wrap gap-1.5 text-xs" data-testid="listening-bytype">
            {LQTYPES.filter((t) => bt[t]).map((t) => { const x = bt[t]!; return <li key={t} className={`chip ${x.correct === x.total ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200' : 'bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-200'}`}>{LQTYPE_LABEL[t]} {x.correct}/{x.total}</li>; })}
          </ul>
          <button className="btn-primary ml-auto" onClick={() => begin(vset, viewing.mode)} data-testid="listening-retry">🔁 Retry set</button>
        </section>
        <p className="muted text-xs">Band is an estimate from a 6-question section. <span className="rounded bg-emerald-200 px-1 text-emerald-950">Green</span> = the answer, <span className="rounded bg-amber-200 px-1 text-amber-950 line-through">amber</span> = the trap the speaker corrects.</p>
        <ErrorBox error={error} />
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <section className="card min-w-0 space-y-2 lg:sticky lg:top-16 lg:max-h-[calc(100vh-5rem)] lg:overflow-y-auto">
            <h2 className="h-section">📝 Transcript</h2>
            <Transcript set={vset} review active={active} onPlay={(i) => (player.playing && player.idx === i ? player.stop() : player.playFrom(i, true))} playingIdx={player.playing ? player.idx : -1} />
          </section>
          <ol className="min-w-0 space-y-3">
            {vset.questions.map((q, i) => {
              const a = viewing.answers.find((x) => x.qid === q.id);
              const why = viewing.explains?.[q.id];
              return (
                <li key={q.id} className={`card space-y-2 !p-3 ${active === q.id ? 'ring-2 ring-blue-400' : ''}`} data-testid="listening-review-q" data-qid={q.id} data-correct={a?.correct ? '1' : '0'}>
                  <button className="block w-full text-left text-sm" onClick={() => jump(q.id)}>
                    <span className="mr-1">{a?.correct ? '✅' : '❌'}</span><span className="mr-1 font-bold">{i + 1}.</span>{q.prompt}
                    <span className="chip ml-2 bg-slate-100 text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">{LQTYPE_LABEL[q.type]}</span>
                  </button>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <span>Your answer: <b className={a?.correct ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}>{a?.answer || '(blank)'}</b></span>
                    {!a?.correct && <span>Correct: <b className="text-emerald-700 dark:text-emerald-300" data-testid="listening-correct-answer">{q.answer}</b></span>}
                  </div>
                  <button className="btn-soft !py-1 text-xs" onClick={() => jump(q.id)} data-testid="listening-jump">🔎 Jump to line</button>
                  {q.distractorNote && <p className="rounded-lg bg-rose-50 px-2 py-1 text-xs text-rose-900 dark:bg-rose-500/10 dark:text-rose-100"><b>Trap:</b> “{q.distractorQuote}” · {q.distractorNote}</p>}
                  <p className="text-sm text-slate-700 dark:text-slate-300" data-testid="listening-explanation">💡 {q.explanation}</p>
                  {why ? (
                    <div className="space-y-1 rounded-lg bg-violet-50 p-2 text-sm dark:bg-violet-500/10" data-testid="listening-why">
                      {why.signalWord && <span className="chip bg-violet-200 text-[11px] font-semibold text-violet-900 dark:bg-violet-400/20 dark:text-violet-100">Signal word: {why.signalWord}</span>}
                      <p>{why.explanation}</p>
                      {why.tip && <p className="text-xs text-violet-800 dark:text-violet-200">👉 {why.tip}</p>}
                    </div>
                  ) : (
                    <button className="btn-ghost !px-0 !py-0.5 text-xs text-violet-700 dark:text-violet-300" onClick={() => explain(viewing, q.id)} disabled={!!busy} data-testid="listening-explain">{busy === q.id ? <Spinner /> : '🤖'} Explain trap (AI)</button>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    );
  }

  // ---------- workspace ----------
  if (phase === 'test' && set) {
    const exam = mode === 'exam';
    const total = set.transcript.length;
    const cur = player.idx >= 0 ? set.transcript[player.idx] : null;
    const pct = ((player.finished ? total : player.played) / total) * 100;
    const started = player.playing || player.played > 0 || player.finished;
    return (
      <div className="space-y-3">
        <PageTitle title="🎧 IELTS Listening" subtitle={`Section ${set.section} · ${set.topic} · ${MODE_LABEL[mode]} Mode`} right={<button className="btn-ghost text-sm" onClick={quit} data-testid="listening-quit">{exam && player.playing ? 'Stop & quit' : 'Quit'}</button>} />
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <section className="card min-w-0 space-y-3 lg:sticky lg:top-16" data-testid="listening-player">
            <p className="text-sm text-slate-600 dark:text-slate-300">{set.context}</p>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold" data-testid="listening-speaker">{cur ? `${ACCENT_FLAG[cur.accent]} ${cur.speaker}` : speakersOf(set).map((x) => `${ACCENT_FLAG[x.accent]} ${x.name}`).join(' · ')}</span>
              {player.loading && <Spinner />}
              <span className="ml-auto tabular-nums text-slate-500" data-testid="listening-line">Line {Math.max(1, player.idx + 1)} / {total}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${pct}%` }} data-testid="listening-bar" /></div>
            {exam ? (
              <div className="flex flex-wrap items-center gap-2">
                {!started && <button className="btn-primary" onClick={() => player.playFrom(0)} data-testid="listening-start">▶ Start audio (plays once)</button>}
                {player.playing && <span className="text-sm text-slate-600 dark:text-slate-300" data-testid="listening-exam-lock">🔒 Exam Mode: no pause or replay. Answer as you listen.</span>}
                {player.blocked && <button className="btn-primary" onClick={() => player.playFrom(player.idx)} data-testid="listening-unblock">▶ Tap to continue</button>}
                {player.finished && <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400" data-testid="listening-finished">✓ Recording finished. Check your answers, then submit.</span>}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button className="btn-primary !py-1.5 text-sm" onClick={() => (player.playing ? player.stop() : player.playFrom(player.finished || player.idx < 0 ? 0 : player.idx))} data-testid="listening-play">{player.playing ? '⏸ Pause' : player.idx < 0 ? '▶ Play' : player.finished ? '↺ Play again' : '▶ Resume'}</button>
                  <button className="btn-soft !py-1.5 text-sm" onClick={() => player.playFrom(Math.max(0, player.idx), true)} disabled={player.idx < 0} data-testid="listening-replay-line">⟲ Replay line</button>
                  <button className={chip(showTx)} aria-pressed={showTx} onClick={() => setShowTx((x) => !x)} data-testid="listening-transcript-toggle">📝 Transcript</button>
                </div>
                <div className="flex flex-wrap items-center gap-2" data-testid="listening-speed">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Speed</span>
                  {SPEEDS.map((r) => <button key={r} className={chip(speed === r)} aria-pressed={speed === r} onClick={() => setSpeed(r)}>{r}x</button>)}
                </div>
                {player.blocked && <button className="btn-primary" onClick={() => player.playFrom(player.idx)} data-testid="listening-unblock">▶ Tap to continue</button>}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span className="tabular-nums" data-testid="listening-elapsed">⏱ {fmtClock((now - startedAt) / 1000)}</span>
              {voiceNote}
            </div>
            {!exam && showTx && (
              <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-slate-800">
                <Transcript set={set} review={false} current={player.idx} onPlay={(i) => player.playFrom(i, true)} playingIdx={player.playing ? player.idx : -1} />
              </div>
            )}
          </section>
          <section className="min-w-0 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tabular-nums" data-testid="listening-progress">{answered} / {set.questions.length} answered</span>
              <button className="btn-primary ml-auto !py-1.5 text-sm" onClick={submit} data-testid="listening-submit">Submit</button>
            </div>
            <ol className="space-y-3" data-testid="listening-questions">
              {set.questions.map((q, i) => <QuestionInput key={q.id} q={q} n={i + 1} value={given[q.id] || ''} onChange={(v) => setGiven((g) => ({ ...g, [q.id]: v }))} />)}
            </ol>
            <button className="btn-primary w-full" onClick={submit}>Submit answers</button>
          </section>
        </div>
      </div>
    );
  }

  // ---------- setup ----------
  const list = listeningSetsFor(section);
  const done = new Set((state.ieltsListening || []).map((x) => x.setId));
  return (
    <div className="space-y-4">
      <PageTitle title="🎧 IELTS Listening" subtitle="Sections 1-4 in US, UK and Australian voices, then the transcript with every answer and trap highlighted." right={<Link to="/ielts" className="btn-ghost text-sm">IELTS Hub</Link>} />
      <section className="card space-y-3" data-testid="listening-setup">
        <div className="flex flex-wrap items-center gap-2" data-testid="listening-section">
          <span className="w-14 shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">Section</span>
          <button className={chip(section === 'all')} aria-pressed={section === 'all'} onClick={() => setSection('all')}>All</button>
          {SECTIONS.map((n) => <button key={n} className={chip(section === n)} aria-pressed={section === n} onClick={() => setSection(n)}>Section {n}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2" data-testid="listening-mode">
          <span className="w-14 shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">Mode</span>
          <button className={chip(mode === 'exam')} aria-pressed={mode === 'exam'} onClick={() => setMode('exam')}>Exam Mode</button>
          <button className={chip(mode === 'practice')} aria-pressed={mode === 'practice'} onClick={() => setMode('practice')}>Practice Mode</button>
        </div>
        <p className="muted text-xs" data-testid="listening-mode-help">{mode === 'exam' ? 'Plays once straight through like the real test: no pause, no replay, transcript after you submit.' : 'Pause, replay any line, change the speed and open the transcript while you answer.'}</p>
        <button className="btn-primary" onClick={() => begin(pickListeningSet(state, section))} data-testid="listening-random">🎲 Random unpractised set</button>
      </section>

      <ul className="grid gap-3 sm:grid-cols-2">
        {list.map((x) => (
          <li key={x.id}>
            <button className="card block h-full w-full space-y-1 text-left transition hover:ring-2 hover:ring-blue-300" onClick={() => begin(x)} data-testid="listening-set" data-id={x.id}>
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1 font-semibold">{x.title}</span>
                {done.has(x.id) && <span className="chip shrink-0 bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200" data-testid="listening-best">✓ {fmtBand(best.get(x.id))}</span>}
              </div>
              <p className="muted text-xs">Section {x.section} · {SECTION_INFO[x.section]} · {x.topic}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400" data-testid="listening-accents">{accentsOf(x).map((a) => `${ACCENT_FLAG[a]} ${a}`).join(' / ')} · {x.transcript.length} lines · {x.questions.length} questions</p>
            </button>
          </li>
        ))}
      </ul>

      {history.length > 0 && (
        <section className="card space-y-2" data-testid="listening-history">
          <h2 className="h-section">📚 Your listening ({history.length})</h2>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {history.map((h) => (
              <li key={h.id}>
                <button className="flex w-full items-center gap-3 py-2 text-left" onClick={() => setParams({ session: h.id })}>
                  <span className="w-9 font-bold text-blue-600 dark:text-blue-400">{fmtBand(h.band)}</span>
                  <span className="min-w-0 flex-1">{h.setTitle} <span className="muted text-xs">· {h.correct}/{h.total} · Section {h.section} · {MODE_LABEL[h.mode]} · {prettyDate(h.date)}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
