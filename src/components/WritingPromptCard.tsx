// The exam prompt card for any IELTS Writing task: Task 2 question + idea hints, Task 1 Academic chart / table,
// or Task 1 General letter situation + bullets + tone badge.
import { TYPE_LABEL, WRITING_META, type WritingPrompt } from '../lib/ieltsWritingKit';
import WritingChart from './WritingChart';

const TONE_STYLE: Record<string, string> = {
  formal: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-400/15 dark:text-indigo-200',
  'semi-formal': 'bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200',
  informal: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200',
};

export default function WritingPromptCard({ w, compact = false }: { w: WritingPrompt; compact?: boolean }) {
  const meta = WRITING_META[w.task];
  return (
    <section className="card space-y-3" data-testid="writing-prompt-card" data-task={w.task}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">{meta.label}</span>
        <span className="chip bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{TYPE_LABEL[w.filter] || w.filter}</span>
        {w.task === 'task1_general' && <span className={`chip ${TONE_STYLE[w.p.tone]}`} data-testid="writing-tone">✉️ {TYPE_LABEL[w.p.tone]} tone</span>}
        <span className="muted">{meta.minutes} min · {meta.minWords}+ words</span>
      </div>
      <h2 className="text-base font-semibold">{w.title}</h2>
      {w.task === 'task2' && (
        <>
          <p className="rounded-xl border-2 border-dashed border-slate-300 p-3 text-[15px] leading-relaxed dark:border-slate-600" data-testid="writing-question">{w.p.question}</p>
          <p className="muted text-xs">Give reasons for your answer and include any relevant examples from your own knowledge or experience.</p>
          {!compact && (
            <details className="rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-400/10" data-testid="writing-hints">
              <summary className="cursor-pointer font-medium text-amber-900 dark:text-amber-200">💡 Idea hints</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">{w.p.hints.map((h) => <li key={h}>{h}</li>)}</ul>
            </details>
          )}
        </>
      )}
      {w.task === 'task1_academic' && (
        <>
          <p className="text-[15px] leading-relaxed" data-testid="writing-question">{w.p.question}</p>
          <WritingChart type={w.p.chartType} chart={w.p.chart} />
        </>
      )}
      {w.task === 'task1_general' && (
        <div className="space-y-2 rounded-xl border-2 border-dashed border-slate-300 p-3 dark:border-slate-600" data-testid="writing-letter">
          <p className="text-[15px] leading-relaxed" data-testid="writing-question">{w.p.situation}</p>
          <p className="text-sm font-medium">In your letter:</p>
          <ul className="list-disc space-y-1 pl-5 text-sm" data-testid="writing-bullets">{w.p.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
          <p className="muted text-xs">You do NOT need to write any addresses. Begin your letter as follows: <span className="font-medium">Dear …,</span></p>
        </div>
      )}
    </section>
  );
}
