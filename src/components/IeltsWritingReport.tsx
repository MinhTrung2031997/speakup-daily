// Full band report for one IELTS Writing session (also for past sessions): overall + 4 criteria, main blocker,
// word-count note, inline fixes, upgraded essay (toggle / side by side vs his original, Listen), phrases to save.
import { useState } from 'react';
import { useStore } from '../lib/store';
import { cleanPhrase, markPhrases } from '../lib/diff';
import { fmtBand } from '../lib/ielts';
import { countWords, findPrompt, fmtClock, WRITING_META } from '../lib/ieltsWritingKit';
import { prettyDate } from '../lib/date';
import type { IeltsWritingFixCategory, IeltsWritingSession } from '../lib/types';
import ListenPlayer from './ListenPlayer';
import WritingPromptCard from './WritingPromptCard';

const CRIT = (task1: boolean) => [
  ['taskResponse', task1 ? 'Task Achievement' : 'Task Response'],
  ['coherence', 'Coherence & Cohesion'],
  ['vocabulary', 'Lexical Resource'],
  ['grammar', 'Grammatical Range & Accuracy'],
] as const;
const CAT: Record<IeltsWritingFixCategory, { label: string; cls: string }> = {
  task: { label: 'Task', cls: 'bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-200' },
  cohesion: { label: 'Cohesion', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200' },
  vocabulary: { label: 'Vocabulary', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200' },
  grammar: { label: 'Grammar', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-200' },
};

function Paragraphs({ text, phrases = [], testId }: { text: string; phrases?: string[]; testId: string }) {
  const paras = text.split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <div className="space-y-3 text-[15px] leading-7" data-testid={testId}>
      {paras.map((p, i) => <p key={i}>{markPhrases(p, phrases).map((c, j) => (c.hit ? <mark key={j} className="mark-phrase">{c.text}</mark> : <span key={j}>{c.text}</span>))}</p>)}
    </div>
  );
}

export default function IeltsWritingReport({ session, onRevise }: { session: IeltsWritingSession; onRevise?: () => void }) {
  const { state, addPhrases } = useStore();
  const [view, setView] = useState<'upgraded' | 'mine' | 'side'>('upgraded');
  const e = session.eval;
  const meta = WRITING_META[session.taskType];
  const w = findPrompt(session.promptId);
  const target = Number(session.targetBand);
  const bank = new Set(state.phrases.map((p) => cleanPhrase(p.phrase).toLowerCase()));
  const phrases = e.phrases.map((p) => p.phrase);
  const prev = session.revisionOf ? state.ieltsWriting.find((x) => x.id === session.revisionOf) : undefined;
  const upWords = countWords(e.upgradedEssay);

  return (
    <div className="space-y-4" data-testid="writing-report">
      <section className="card space-y-3" data-testid="writing-band">
        <div className="flex flex-wrap items-center gap-4">
          <div className="text-center">
            <div className="text-4xl font-bold text-blue-600 dark:text-blue-400" data-testid="writing-overall">{fmtBand(e.overall)}</div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Overall band</div>
          </div>
          <span className="text-slate-400">→</span>
          <div className="text-center">
            <div className="text-4xl font-bold text-emerald-600 dark:text-emerald-400">{session.targetBand}</div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Your target</div>
          </div>
          <div className="min-w-0 flex-1 text-sm text-slate-600 dark:text-slate-300">
            <p className="font-semibold">{session.promptTitle || w?.title} · {meta.short}</p>
            <p className="muted text-xs">{prettyDate(session.date)} · {session.wordCount} words · {fmtClock(session.durationSec)}{session.timed ? '' : ' (untimed)'} · overall = average of the 4 criteria, rounded the IELTS way</p>
            {prev && <p className="text-xs text-blue-700 dark:text-blue-300" data-testid="writing-revision-of">✏️ Revision: was {fmtBand(prev.eval.overall)}, now {fmtBand(e.overall)}</p>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CRIT(meta.taskNum === 1).map(([k, label]) => {
            const c = e.criteria[k];
            return (
              <div key={k} className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60" data-testid="writing-criterion">
                <div className={`text-xl font-bold ${c.band >= target ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>{fmtBand(c.band)}</div>
                <div className="text-[11px] font-medium text-slate-500">{label}</div>
                {c.note && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{c.note}</p>}
              </div>
            );
          })}
        </div>
        {e.blocker && <p className="rounded-xl bg-rose-50 p-2.5 text-sm text-rose-900 dark:bg-rose-500/10 dark:text-rose-200" data-testid="writing-blocker"><span className="font-semibold">🚧 Main blocker to the next band:</span> {e.blocker}</p>}
        {e.wordCountNote && <p className={`text-sm ${session.wordCount >= meta.minWords ? 'text-slate-600 dark:text-slate-300' : 'text-amber-700 dark:text-amber-300'}`} data-testid="writing-wordnote">📏 {e.wordCountNote}</p>}
      </section>

      {e.encouragement && <div className="rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 p-3 text-sm font-medium text-white dark:from-blue-700 dark:to-sky-700">🌟 {e.encouragement}</div>}

      {e.inlineFixes.length > 0 && (
        <section className="card space-y-2" data-testid="writing-fixes">
          <h2 className="h-section">🔧 Inline fixes</h2>
          <ul className="space-y-3 text-sm">
            {e.inlineFixes.map((f, i) => (
              <li key={i} className="space-y-1" data-testid="writing-fix">
                <span className={`chip ${CAT[f.category].cls}`}>{CAT[f.category].label}</span>
                {f.original && <p className="text-slate-500 line-through decoration-rose-400/70">{f.original}</p>}
                <p className="font-medium text-emerald-700 dark:text-emerald-300">→ {f.better}</p>
                {f.why && <p className="muted text-xs">{f.why}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {e.upgradedEssay && (
        <section className="card space-y-3" data-testid="writing-upgraded">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="h-section">🚀 Your {meta.taskNum === 1 && meta.track === 'general' ? 'letter' : 'essay'} at Band {session.targetBand}</h2>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs dark:bg-slate-800" role="group" aria-label="View" data-testid="writing-essay-view">
              {([['upgraded', 'Upgraded'], ['mine', 'Mine'], ['side', 'Side by side']] as const).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={`rounded-md px-2.5 py-1 font-medium ${view === k ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}>{l}</button>
              ))}
            </div>
          </div>
          {view === 'side' ? (
            <div className="grid gap-3 md:grid-cols-2" data-testid="writing-side">
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50"><p className="mb-2 text-xs font-semibold uppercase text-slate-500">Mine · {session.wordCount} words</p><Paragraphs text={session.essay} testId="essay-mine" /></div>
              <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-500/10"><p className="mb-2 text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-300">Band {session.targetBand} · {upWords} words</p><Paragraphs text={e.upgradedEssay} phrases={phrases} testId="essay-upgraded" /></div>
            </div>
          ) : view === 'mine' ? (
            <Paragraphs text={session.essay} testId="essay-mine" />
          ) : (
            <Paragraphs text={e.upgradedEssay} phrases={phrases} testId="essay-upgraded" />
          )}
          <ListenPlayer text={view === 'mine' ? session.essay : e.upgradedEssay} hidden />
        </section>
      )}

      {e.phrases.length > 0 && (
        <section className="card space-y-2" data-testid="writing-phrases">
          <h2 className="h-section">⭐ Phrases to reuse</h2>
          <ul className="space-y-2">
            {e.phrases.map((p) => {
              const saved = bank.has(cleanPhrase(p.phrase).toLowerCase());
              return (
                <li key={p.phrase} className="flex items-start gap-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <span className="chip bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">{p.phrase}</span>
                    <span className="ml-1.5 text-slate-600 dark:text-slate-300">{p.meaning}</span>
                    {p.example && <p className="muted mt-0.5 text-xs italic">“{p.example}”</p>}
                  </div>
                  <button className={`shrink-0 rounded-lg px-2 py-1 text-xs font-medium ${saved ? 'text-emerald-600 dark:text-emerald-400' : 'btn-soft !py-1'}`} disabled={saved} onClick={() => addPhrases([p], `IELTS Writing: ${session.promptTitle || session.promptId}`)} data-testid="writing-save-phrase">
                    {saved ? '✓ Saved' : '＋ Save'}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {onRevise && (
        <section className="card flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-sm text-slate-600 dark:text-slate-300">Use the fixes above, then edit your own text and get a new score.</p>
          <button className="btn-primary !py-1.5 text-sm" onClick={onRevise} data-testid="writing-revise">✏️ Revise & re-submit</button>
        </section>
      )}

      {w && <details className="text-sm"><summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-300">📋 The task</summary><div className="mt-2"><WritingPromptCard w={w} compact /></div></details>}
    </div>
  );
}
