import { useStore } from '../lib/store';
import { cleanPhrase } from '../lib/diff';
import { fmtBand, MODE_LABEL, setById } from '../lib/ielts';
import { prettyDate } from '../lib/date';
import type { IeltsSpeakingSession } from '../lib/types';
import ListenPlayer from './ListenPlayer';
import RecordingPlayer from './RecordingPlayer';

const CRIT = [
  ['fluency', 'Fluency & Coherence'],
  ['vocabulary', 'Lexical Resource'],
  ['grammar', 'Grammatical Range & Accuracy'],
  ['pronunciation', 'Pronunciation'],
] as const;

/** Full band report for one IELTS Speaking session (also used for past sessions). */
export default function IeltsReport({ session }: { session: IeltsSpeakingSession }) {
  const { state, addPhrases } = useStore();
  const e = session.eval;
  const set = setById(session.setId);
  const target = Number(session.targetBand);
  const bank = new Set(state.phrases.map((p) => cleanPhrase(p.phrase).toLowerCase()));
  const recs = state.recordings.filter((r) => r.kind === 'ielts' && r.answerId === session.id).sort((a, b) => a.createdAt - b.createdAt);
  const part2 = recs.filter((r) => r.questionType === 'part2');
  const others = recs.filter((r) => r.questionType !== 'part2');
  return (
    <div className="space-y-4" data-testid="ielts-report">
      <section className="card space-y-3" data-testid="ielts-band">
        <div className="flex flex-wrap items-center gap-4">
          <div className="text-center">
            <div className="text-4xl font-bold text-blue-600 dark:text-blue-400" data-testid="ielts-overall">{fmtBand(e.overall)}</div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Overall band</div>
          </div>
          <span className="text-slate-400">→</span>
          <div className="text-center">
            <div className="text-4xl font-bold text-emerald-600 dark:text-emerald-400">{session.targetBand}</div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Your target</div>
          </div>
          <div className="min-w-0 flex-1 text-sm text-slate-600 dark:text-slate-300">
            <p className="font-semibold">{set?.topic || session.setId} · {MODE_LABEL[session.mode]}</p>
            <p className="muted text-xs">{prettyDate(session.date)} · overall = average of the 4 criteria, rounded the IELTS way (.25 → .5, .75 → up)</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CRIT.map(([k, label]) => {
            const c = e.criteria[k];
            return (
              <div key={k} className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60" data-testid="ielts-criterion">
                <div className={`text-xl font-bold ${c.band >= target ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>{fmtBand(c.band)}{k === 'pronunciation' && e.pronunciationSource === 'text' ? '*' : ''}</div>
                <div className="text-[11px] font-medium text-slate-500">{label}</div>
                {c.note && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{c.note}</p>}
              </div>
            );
          })}
        </div>
        {e.pronunciationSource === 'text' && <p className="muted text-xs">* Pronunciation estimated from the transcript (no audio check this time).</p>}
      </section>

      {e.encouragement && <div className="rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 p-3 text-sm font-medium text-white dark:from-blue-700 dark:to-sky-700">🌟 {e.encouragement}</div>}

      {e.topBlockers.length > 0 && (
        <section className="card space-y-2" data-testid="ielts-blockers">
          <h2 className="h-section">🚧 Top {e.topBlockers.length} blockers to the next band</h2>
          <ol className="list-decimal space-y-1 pl-5 text-sm">{e.topBlockers.map((b) => <li key={b}>{b}</li>)}</ol>
        </section>
      )}

      {e.partNotes.length > 0 && (
        <section className="card space-y-3" data-testid="ielts-part-notes">
          <h2 className="h-section">📝 Part by part</h2>
          {e.partNotes.map((n, i) => (
            <div key={i} className="space-y-1 text-sm">
              <p className="font-semibold">Part {n.part}</p>
              {n.strength && <p>✅ {n.strength}</p>}
              {n.fix && <p>🎯 {n.fix}</p>}
              {n.part === 2 && part2.map((r) => <RecordingPlayer key={r.id} rec={r} label="Your Part 2 talk" compact />)}
            </div>
          ))}
          {others.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-xs font-medium text-slate-500">🎧 Your other answers ({others.length})</summary>
              <div className="mt-2 space-y-2">{others.map((r) => <RecordingPlayer key={r.id} rec={r} label={r.questionType === 'part3' ? 'Part 3' : 'Part 1'} compact />)}</div>
            </details>
          )}
        </section>
      )}

      {e.weakestUpgrade.upgraded && (
        <section className="card space-y-3" data-testid="ielts-upgrade">
          <h2 className="h-section">🚀 Your weakest answer at Band {session.targetBand}</h2>
          {e.weakestUpgrade.question && <p className="text-sm font-medium">Q: {e.weakestUpgrade.question}</p>}
          {e.weakestUpgrade.original && <p className="text-sm text-slate-500 line-through decoration-rose-400/60">{e.weakestUpgrade.original}</p>}
          <ListenPlayer text={e.weakestUpgrade.upgraded} phrases={e.phrases.map((p) => p.phrase)} question={e.weakestUpgrade.question} />
          {e.weakestUpgrade.changes.length > 0 && (
            <ul className="space-y-1.5 text-sm">
              {e.weakestUpgrade.changes.map((c, i) => (
                <li key={i}>
                  <span className={c.from === '(missing)' || !c.from ? 'italic text-slate-400' : 'text-slate-500 line-through decoration-rose-400/70'}>{c.from && c.from !== '(missing)' ? c.from : '(not there)'}</span>
                  <span className="text-slate-400"> → </span><span className="font-medium text-emerald-700 dark:text-emerald-300">{c.to}</span>
                  {c.why && <span className="muted text-xs"> · {c.why}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {e.phrases.length > 0 && (
        <section className="card space-y-2" data-testid="ielts-phrases">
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
                  <button className={`shrink-0 rounded-lg px-2 py-1 text-xs font-medium ${saved ? 'text-emerald-600 dark:text-emerald-400' : 'btn-soft !py-1'}`} disabled={saved} onClick={() => addPhrases([p], `IELTS Speaking: ${set?.topic || session.setId}`)} data-testid="ielts-save-phrase">
                    {saved ? '✓ Saved' : '＋ Save'}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <details className="card text-sm">
        <summary className="cursor-pointer font-medium">📄 Transcript ({session.turns.length} answers)</summary>
        <div className="mt-3 space-y-3">
          {session.turns.map((t, i) => (
            <div key={i}>
              <p className="text-xs font-semibold text-slate-500">Part {t.part}{t.followUp ? ' · examiner follow-up' : ''}{t.seconds ? ` · ${Math.round(t.seconds)}s` : ''}</p>
              <p className="font-medium">{t.question}</p>
              <p className="text-slate-600 dark:text-slate-300">{t.answer || '(no answer)'}</p>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
