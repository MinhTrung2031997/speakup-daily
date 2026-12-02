import type { Dispatch, SetStateAction } from 'react';
import type { AnswerOptions } from '../lib/types';
import { BANDS, SECONDS, STYLES, saveAnswerOptions } from '../lib/answerPrefs';

export const chip = (on: boolean) =>
  `rounded-full border px-2.5 py-1 text-xs transition disabled:opacity-60 ${on
    ? 'border-blue-600 bg-blue-600 text-white dark:border-blue-400 dark:bg-blue-500 dark:text-slate-950'
    : 'border-slate-300 bg-white text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'}`;

/** Style / target IELTS band / speaking time chips (same on "Upgrade my answer" and "Suggested answer"). */
export default function AnswerOptionsPicker({ value, onChange, disabled, testId }: { value: AnswerOptions; onChange: Dispatch<SetStateAction<AnswerOptions>>; disabled?: boolean; testId?: string }) {
  const set = (patch: Partial<AnswerOptions>) => {
    onChange((prev) => {
      const next = { ...prev, ...patch };
      saveAnswerOptions(next);
      return next;
    });
  };
  const row = 'flex flex-wrap items-center gap-1.5';
  const label = 'w-24 shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400';
  return (
    <div className="space-y-1.5" data-testid={testId}>
      <div className={row} role="group" aria-label="Style">
        <span className={label}>Style</span>
        {STYLES.map((s) => <button key={s} type="button" className={chip(value.style === s)} aria-pressed={value.style === s} disabled={disabled} onClick={() => set({ style: s })}>{s}</button>)}
      </div>
      <div className={row} role="group" aria-label="Target IELTS band">
        <span className={label}>Target IELTS</span>
        {BANDS.map((b) => <button key={b} type="button" className={chip(value.band === b)} aria-pressed={value.band === b} disabled={disabled} onClick={() => set({ band: b })}>{b}</button>)}
      </div>
      <div className={row} role="group" aria-label="Speaking time">
        <span className={label}>Speaking time</span>
        {SECONDS.map((n) => <button key={n} type="button" className={chip(value.seconds === n)} aria-pressed={value.seconds === n} disabled={disabled} onClick={() => set({ seconds: n })}>{n}s</button>)}
      </div>
    </div>
  );
}
