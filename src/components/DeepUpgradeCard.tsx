import { useStore } from '../lib/store';
import { cleanPhrase } from '../lib/diff';
import { optionsLabel } from '../lib/answerPrefs';
import type { DeepUpgrade } from '../lib/types';
import ListenPlayer from './ListenPlayer';
import Icon from './Icon';

const CAT: Record<DeepUpgrade['jumps'][number]['category'], { label: string; color: string }> = {
  linking: { label: 'Linking', color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200' },
  vocabulary: { label: 'Natural phrase', color: 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200' },
  grammar: { label: 'Grammar', color: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200' },
  detail: { label: 'Idea extension', color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200' },
  flow: { label: 'Flow', color: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200' },
};
const PARTS = [['point', 'Point'], ['reason', 'Reason'], ['example', 'Example'], ['wrapUp', 'Wrap-up']] as const;
const fmt = (n: number) => n.toFixed(1);

/** One saved deep upgrade: band bar, upgraded answer (Listen / Shadow / Re-answer), what jumped the band, reusable phrases. */
export default function DeepUpgradeCard({ up, question, hideModel, onShadow, onReanswer, staleAnswer }: {
  up: DeepUpgrade; question: string; hideModel?: boolean; onShadow: () => void; onReanswer: () => void; staleAnswer?: boolean;
}) {
  const { state, addPhrases } = useStore();
  const bank = new Set(state.phrases.map((p) => cleanPhrase(p.phrase).toLowerCase()));
  const ie = up.ielts;
  const subs = [
    ['Fluency', ie.fluency],
    ['Vocab', ie.vocabulary],
    ['Grammar', ie.grammar],
    ['Pronunciation', ie.pronunciation],
  ] as const;
  const target = Number(up.band);
  return (
    <div className="space-y-4" data-testid="deep-upgrade" data-version-label={optionsLabel(up)}>
      {/* 1. Band bar */}
      <section className="card space-y-2" data-testid="band-bar">
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-center">
            <div className="text-3xl font-bold text-blue-600 dark:text-blue-400" data-testid="band-overall">{fmt(ie.overall)}</div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Your band (est.)</div>
          </div>
          <span className="text-slate-400">→</span>
          <div className="text-center">
            <div className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">{up.band}</div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Target</div>
          </div>
          <div className="grid flex-1 grid-cols-4 gap-1.5 min-w-[16rem]">
            {subs.map(([name, s]) => (
              <div key={name} className="rounded-xl bg-slate-50 px-1 py-1.5 text-center dark:bg-slate-800/60" title={s.note}>
                <div className={`text-base font-semibold ${s.band >= target ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>{fmt(s.band)}</div>
                <div className="whitespace-nowrap text-[10px] tracking-tight text-slate-500">{name}{name === 'Pronunciation' && ie.pronunciation.source === 'text' ? '*' : ''}</div>
              </div>
            ))}
          </div>
        </div>
        {(ie.blocker || ie.summary) && <p className="text-sm" data-testid="band-blocker"><span className="font-semibold">Main blocker to the next band:</span> {ie.blocker || ie.summary}</p>}
        {ie.blocker && ie.summary && <p className="muted text-xs">{ie.summary}</p>}
        {ie.pronunciation.source === 'text' && <p className="muted text-xs">* Pronunciation is estimated from text only. Answer with the mic and run the pronunciation check for a real score.</p>}
        {staleAnswer && <p className="muted text-xs">This version was made from an earlier draft of your answer.</p>}
      </section>

      {up.encouragement && (
        <div className="rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 p-3 text-white shadow-sm dark:from-blue-700 dark:to-sky-700">
          <p className="text-sm font-medium">🌟 {up.encouragement}</p>
        </div>
      )}

      {/* 2. Upgraded answer */}
      <section className="card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="h-section">🎧 Upgraded answer</h2>
          <span className="muted text-xs">{optionsLabel(up)}</span>
        </div>
        {hideModel ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">🙈 Hidden while you practise. No peeking!</div>
        ) : (
          <>
            <ListenPlayer text={up.answer} phrases={up.phrases.map((p) => p.phrase)} question={question} />
            <div className="flex flex-wrap gap-2">
              <button className="btn-soft !py-1.5 text-sm" onClick={onShadow} data-testid="deep-shadow"><Icon name="headphones" className="h-4 w-4" /> Shadow it</button>
              <button className="btn-soft !py-1.5 text-sm" onClick={onReanswer} data-testid="deep-reanswer"><Icon name="mic" className="h-4 w-4" /> Re-answer out loud</button>
            </div>
            {(up.structure.point || up.structure.reason) && (
              <details className="text-sm">
                <summary className="cursor-pointer text-xs font-medium text-slate-500">Structure: Point → Reason → Example → Wrap-up</summary>
                <div className="mt-2 space-y-1.5">
                  {PARTS.filter(([k]) => up.structure[k]).map(([k, l]) => (
                    <div key={k} className="flex gap-2"><span className="chip h-fit shrink-0 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">{l}</span><span className="text-slate-600 dark:text-slate-300">{up.structure[k]}</span></div>
                  ))}
                </div>
              </details>
            )}
          </>
        )}
      </section>

      {/* 3. What jumped the band */}
      {!hideModel && up.jumps.length > 0 && (
        <section className="card space-y-2" data-testid="band-jumps">
          <h2 className="h-section">🚀 What jumped the band</h2>
          <ul className="space-y-2.5">
            {up.jumps.map((j, i) => (
              <li key={i} className="text-sm">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`chip ${CAT[j.category].color}`}>{CAT[j.category].label}</span>
                  <span className={j.from === '(missing)' ? 'italic text-slate-400' : 'text-slate-500 line-through decoration-rose-400/70'}>{j.from === '(missing)' ? '(not there)' : j.from}</span>
                  <span className="text-slate-400">→</span>
                  <span className="font-medium text-emerald-700 dark:text-emerald-300">{j.to}</span>
                </div>
                {j.why && <p className="muted mt-0.5 text-xs">{j.why}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 4. Reusable phrases */}
      {!hideModel && up.phrases.length > 0 && (
        <section className="card space-y-2" data-testid="deep-phrases">
          <h2 className="h-section">⭐ Reusable phrases</h2>
          <ul className="space-y-2">
            {up.phrases.slice(0, 3).map((p) => {
              const saved = bank.has(cleanPhrase(p.phrase).toLowerCase());
              return (
                <li key={p.phrase} className="flex items-start gap-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <span className="chip bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">{p.phrase}</span>
                    <span className="ml-1.5 text-slate-600 dark:text-slate-300">{p.meaning}</span>
                    {p.example && <p className="muted mt-0.5 text-xs italic">“{p.example}”</p>}
                  </div>
                  <button className={`shrink-0 rounded-lg px-2 py-1 text-xs font-medium ${saved ? 'text-emerald-600 dark:text-emerald-400' : 'btn-soft !py-1'}`} disabled={saved} onClick={() => addPhrases([p], question)} data-testid="save-phrase">
                    {saved ? '✓ Saved' : '＋ Save'}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Grammar fixes */}
      {!hideModel && up.corrections.length > 0 && (
        <section className="card space-y-2">
          <h2 className="h-section">🛠️ Grammar fixes</h2>
          <ul className="space-y-1.5 text-sm">
            {up.corrections.map((c, i) => (
              <li key={i}>
                {c.original && <><span className="text-slate-500 line-through decoration-rose-400/70">{c.original}</span> <span className="text-slate-400">→</span> </>}
                <span className="font-medium text-emerald-700 dark:text-emerald-300">{c.better}</span>
                {c.why && <span className="muted text-xs"> · {c.why}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
