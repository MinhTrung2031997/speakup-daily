// IELTS Hub: goal (target band + track, ielts_goals), 4-skill band tracker with the official overall rounding
// (average of the scored skills), all 4 skills live (trend + recent sessions), today's IELTS plan slot and ES's adaptive
// weakest-skill rule (ieltsPlan.ts).
import { Link } from 'react-router-dom';
import { useStore } from '../lib/store';
import { fmtBand, goalOf, IELTS_TARGETS, IELTS_TRACKS, ieltsPlanSlot, MODE_LABEL, overallBand, setById, skillBands, speakingTrend } from '../lib/ielts';
import { prettyDate, todayStr } from '../lib/date';
import type { IeltsGoal } from '../lib/types';
import { chip } from '../components/AnswerOptionsPicker';
import { PageTitle } from '../components/ui';
import IeltsTrend from '../components/IeltsTrend';
import { task1For, WRITING_META, writingPlanSlot, writingTrend } from '../lib/ieltsWritingKit';
import Icon from '../components/Icon';
import { readingPlanSlot, readingTrackFor, readingTrend, TRACK_LABEL } from '../lib/ieltsReadingKit';
import { listeningPlanSlot, listeningTrend, MODE_LABEL as L_MODE } from '../lib/ieltsListeningKit';
import { ieltsPlanItems, laggingSkill, SKILL_NAME, weakestSkill } from '../lib/ieltsPlan';


export default function IeltsHub() {
  const { state, update } = useStore();
  const goal = goalOf(state);
  const bands = skillBands(state);
  const overall = overallBand([bands.speaking, bands.writing, bands.reading, bands.listening]);
  const scored = [bands.speaking, bands.writing, bands.reading, bands.listening].filter((b) => b != null).length;
  const trend = speakingTrend(state);
  const latest = [...state.ieltsSpeaking].sort((a, b) => b.createdAt - a.createdAt);
  const slot = ieltsPlanSlot(todayStr());
  const wslot = writingPlanSlot(todayStr());
  const wTrend = writingTrend(state);
  const wLatest = [...state.ieltsWriting].sort((a, b) => b.createdAt - a.createdAt);
  const t1 = task1For(goal.track);
  const rslot = readingPlanSlot(todayStr());
  const rTrend = readingTrend(state);
  const rLatest = [...(state.ieltsReading || [])].sort((a, b) => b.createdAt - a.createdAt);
  const rTrack = readingTrackFor(goal.track);
  const lslot = listeningPlanSlot(todayStr());
  const lTrend = listeningTrend(state);
  const lLatest = [...(state.ieltsListening || [])].sort((a, b) => b.createdAt - a.createdAt);
  const lag = laggingSkill(state);
  const weakest = weakestSkill(state);
  const todayIelts = ieltsPlanItems(state, todayStr())[0];
  const setGoal = (patch: Partial<IeltsGoal>) => update((s) => ({ ...s, ieltsGoal: { ...goalOf(s), ...patch, updatedAt: Date.now() } }));
  const target = Number(goal.targetBand);

  return (
    <div className="space-y-4">
      <PageTitle title="🎓 IELTS" subtitle="Your 4-skill IELTS workspace." />

      <section className="card space-y-3" data-testid="ielts-goal">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-24 shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">Target band</span>
          {IELTS_TARGETS.map((b) => <button key={b} className={chip(goal.targetBand === b)} aria-pressed={goal.targetBand === b} onClick={() => setGoal({ targetBand: b })}>{b}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-24 shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">Track</span>
          {IELTS_TRACKS.map((t) => <button key={t} className={chip(goal.track === t)} aria-pressed={goal.track === t} onClick={() => setGoal({ track: t })}>{t}</button>)}
        </div>
      </section>

      <section className="card" data-testid="ielts-tracker">
        <div className="flex flex-wrap items-center gap-4">
          <div className="text-center">
            <div className="text-5xl font-bold text-blue-600 dark:text-blue-400" data-testid="ielts-hub-overall">{fmtBand(overall)}</div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Overall band (est.)</div>
          </div>
          <div className="min-w-0 flex-1 text-sm text-slate-600 dark:text-slate-300">
            <p>Target <span className="font-semibold text-emerald-600 dark:text-emerald-400">{goal.targetBand}</span> · {goal.track}</p>
            <p className="muted text-xs">{scored ? `Average of ${scored} scored skill${scored > 1 ? 's' : ''}, rounded the IELTS way (.25 → .5, .75 → next band).` : 'Do any Speaking, Writing, Reading or Listening practice to get your first band.'}{scored > 0 && scored < 4 ? ' It becomes a real overall once all 4 skills have a score.' : scored === 4 ? ' All 4 skills scored.' : ''}</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(['speaking', 'writing', 'reading', 'listening'] as const).map((k) => (
            <div key={k} className="rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-800/60" data-testid={`skill-${k}`}>
              <div className={`text-2xl font-bold ${bands[k] != null && bands[k]! >= target ? 'text-emerald-600 dark:text-emerald-400' : bands[k] == null ? 'text-slate-300 dark:text-slate-600' : ''}`}>{fmtBand(bands[k])}</div>
              <div className="text-xs font-medium capitalize text-slate-500">{k}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 space-y-1.5 text-sm">
          {lag && <p className="rounded-xl bg-amber-50 p-2 text-amber-900 dark:bg-amber-400/10 dark:text-amber-100" data-testid="ielts-lag">📌 Boost weakest skill: <b>{SKILL_NAME[lag.skill]} {fmtBand(lag.band)}</b> is {lag.gap.toFixed(1)}+ below your other skills, so Thursday's plan practises it until it catches up.</p>}
          {!lag && weakest && scored >= 2 && <p className="muted text-xs" data-testid="ielts-weakest">Weakest right now: {SKILL_NAME[weakest.skill]} {fmtBand(weakest.band)} (Sunday's plan practises it).</p>}
          {todayIelts && <p className="text-xs text-slate-600 dark:text-slate-300" data-testid="ielts-today-slot">📅 Today's IELTS slot: <Link to={todayIelts.link} className="font-semibold text-blue-600 hover:underline dark:text-blue-400">{todayIelts.title}</Link>{todayIelts.badge ? ` · ${todayIelts.badge}` : ''}</p>}
        </div>
      </section>

      <section className="card space-y-3" data-testid="ielts-speaking-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="h-section">🗣️ Speaking</h2>
            <p className="muted text-sm">Full mock or one part at a time, scored on Fluency & Coherence, Lexical Resource, Grammar and Pronunciation.</p>
          </div>
          <span className="text-3xl font-bold text-blue-600 dark:text-blue-400">{fmtBand(bands.speaking)}</span>
        </div>
        {slot && <p className="rounded-xl bg-blue-50 p-2 text-sm text-blue-800 dark:bg-blue-950/40 dark:text-blue-200">📅 In today's plan: {slot.title}</p>}
        <div className="flex flex-wrap gap-2">
          <Link to="/ielts/speaking?mode=full" className="btn-primary !py-1.5 text-sm" data-testid="hub-full-mock"><Icon name="mic" className="h-4 w-4" /> Full mock</Link>
          <Link to="/ielts/speaking?mode=part2" className="btn-soft !py-1.5 text-sm">Part 2 cue card</Link>
          <Link to="/ielts/speaking?mode=part1" className="btn-soft !py-1.5 text-sm">Part 1</Link>
          <Link to="/ielts/speaking?mode=part3" className="btn-soft !py-1.5 text-sm">Part 3</Link>
        </div>
        {trend.length > 0 && <IeltsTrend points={trend} target={target} />}
        {latest.length > 0 && (
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {latest.slice(0, 4).map((h) => (
              <li key={h.id}><Link to={`/ielts/speaking?session=${h.id}`} className="flex items-center gap-3 py-2"><span className="w-9 font-bold text-blue-600 dark:text-blue-400">{fmtBand(h.eval.overall)}</span><span className="flex-1">{setById(h.setId)?.topic || h.setId} <span className="muted text-xs">· {MODE_LABEL[h.mode]} · {prettyDate(h.date)}</span></span></Link></li>
            ))}
          </ul>
        )}
      </section>

      <section className="card space-y-3" data-testid="ielts-writing-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="h-section">✍️ Writing</h2>
            <p className="muted text-sm">Timed Task 1 and Task 2 with a live word count, scored on Task Response, Coherence & Cohesion, Lexical Resource and Grammar, plus a higher-band rewrite of your own text.</p>
          </div>
          <div className="text-right">
            <span className="text-3xl font-bold text-blue-600 dark:text-blue-400" data-testid="hub-writing-band">{fmtBand(bands.writing)}</span>
            <p className="muted text-[11px]" data-testid="hub-writing-count">{state.ieltsWriting.length} session{state.ieltsWriting.length === 1 ? '' : 's'}</p>
          </div>
        </div>
        {wslot && <p className="rounded-xl bg-blue-50 p-2 text-sm text-blue-800 dark:bg-blue-950/40 dark:text-blue-200">📅 In today's plan: {wslot.title}</p>}
        <div className="flex flex-wrap gap-2">
          <Link to="/ielts/writing?task=task2" className="btn-primary !py-1.5 text-sm" data-testid="hub-writing-task2">✍️ Task 2 essay</Link>
          <Link to={`/ielts/writing?task=${t1}`} className="btn-soft !py-1.5 text-sm" data-testid="hub-writing-task1">Task 1 · {t1 === 'task1_general' ? 'Letter' : 'Chart'}</Link>
        </div>
        {wTrend.length > 0 && <IeltsTrend points={wTrend} target={target} />}
        {wLatest.length > 0 && (
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {wLatest.slice(0, 4).map((h) => (
              <li key={h.id}><Link to={`/ielts/writing?session=${h.id}`} className="flex items-center gap-3 py-2"><span className="w-9 font-bold text-blue-600 dark:text-blue-400">{fmtBand(h.eval.overall)}</span><span className="flex-1">{h.promptTitle} <span className="muted text-xs">· {WRITING_META[h.taskType].short} · {prettyDate(h.date)}</span></span></Link></li>
            ))}
          </ul>
        )}
      </section>

      <section className="card space-y-3" data-testid="ielts-reading-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="h-section">📖 Reading</h2>
            <p className="muted text-sm">Timed passages with True / False / Not Given, multiple choice, matching headings and gap-fill, then the exact proof sentence and paraphrase map for every answer.</p>
          </div>
          <div className="text-right">
            <span className="text-3xl font-bold text-blue-600 dark:text-blue-400" data-testid="hub-reading-band">{fmtBand(bands.reading)}</span>
            <p className="muted text-[11px]" data-testid="hub-reading-count">{rLatest.length} session{rLatest.length === 1 ? '' : 's'}</p>
          </div>
        </div>
        {rslot && <p className="rounded-xl bg-blue-50 p-2 text-sm text-blue-800 dark:bg-blue-950/40 dark:text-blue-200">📅 In today's plan: {rslot.title}</p>}
        <div className="flex flex-wrap gap-2">
          <Link to="/ielts/reading" className="btn-primary !py-1.5 text-sm" data-testid="hub-reading-start">📖 Start a passage · {TRACK_LABEL[rTrack]}</Link>
        </div>
        {rTrend.length > 0 && <IeltsTrend points={rTrend} target={target} />}
        {rLatest.length > 0 && (
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {rLatest.slice(0, 4).map((h) => (
              <li key={h.id}><Link to={`/ielts/reading?session=${h.id}`} className="flex items-center gap-3 py-2"><span className="w-9 font-bold text-blue-600 dark:text-blue-400">{fmtBand(h.band)}</span><span className="flex-1">{h.passageTitle} <span className="muted text-xs">· {h.correct}/{h.total} · {prettyDate(h.date)}</span></span></Link></li>
            ))}
          </ul>
        )}
      </section>

      <section className="card space-y-3" data-testid="ielts-listening-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="h-section">🎧 Listening</h2>
            <p className="muted text-sm">Sections 1–4 in US, UK and Australian voices. Exam Mode plays once; Practice Mode lets you pause, replay and slow down. The review highlights every answer and the trap the speaker corrects.</p>
          </div>
          <div className="text-right">
            <span className="text-3xl font-bold text-blue-600 dark:text-blue-400" data-testid="hub-listening-band">{fmtBand(bands.listening)}</span>
            <p className="muted text-[11px]" data-testid="hub-listening-count">{lLatest.length} session{lLatest.length === 1 ? '' : 's'}</p>
          </div>
        </div>
        {lslot && <p className="rounded-xl bg-blue-50 p-2 text-sm text-blue-800 dark:bg-blue-950/40 dark:text-blue-200">📅 In today's plan: {lslot.title}</p>}
        <div className="flex flex-wrap gap-2">
          <Link to="/ielts/listening" className="btn-primary !py-1.5 text-sm" data-testid="hub-listening-start">🎧 Start a section</Link>
        </div>
        {lTrend.length > 0 && <IeltsTrend points={lTrend} target={target} />}
        {lLatest.length > 0 && (
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {lLatest.slice(0, 4).map((h) => (
              <li key={h.id}><Link to={`/ielts/listening?session=${h.id}`} className="flex items-center gap-3 py-2"><span className="w-9 font-bold text-blue-600 dark:text-blue-400">{fmtBand(h.band)}</span><span className="flex-1">{h.setTitle} <span className="muted text-xs">· {h.correct}/{h.total} · {L_MODE[h.mode]} · {prettyDate(h.date)}</span></span></Link></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
