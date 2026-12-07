// Accessible confirm popup (replaces window.confirm): role="alertdialog", focus moves to Cancel,
// Esc / backdrop = Cancel, Tab stays inside. Usage: if (await askConfirm({ title, confirmLabel: 'Delete', danger: true })) ...
import { useEffect, useRef, useState } from 'react';

export interface ConfirmChoice { id: string; label: string; detail?: string }
export interface ConfirmOptions {
  title: string; body?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean;
  /** Radio options (first one picked by default); the picked id comes back in `choice`. */
  choices?: ConfirmChoice[];
  /** Optional extra checkbox (unticked by default), per picked choice; null hides it. */
  checkbox?: (choice: string) => { label: string } | null;
  /** Extra line under the options, per picked choice (e.g. what exactly gets removed). */
  detail?: (choice: string) => string;
}
export interface ConfirmResult { ok: boolean; choice: string; checked: boolean }
type Pending = ConfirmOptions & { resolve: (r: ConfirmResult) => void };
let show: ((p: Pending) => void) | null = null;

/** Full result: which option was picked and whether the checkbox was ticked. */
export function askConfirmEx(opts: ConfirmOptions): Promise<ConfirmResult> {
  return new Promise((resolve) => {
    if (!show) return resolve({ ok: window.confirm(opts.title), choice: opts.choices?.[0]?.id || '', checked: false }); // host not mounted
    show({ ...opts, resolve });
  });
}

export function askConfirm(opts: ConfirmOptions): Promise<boolean> {
  return askConfirmEx(opts).then((r) => r.ok);
}

export default function ConfirmHost() {
  const [p, setP] = useState<Pending | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [choice, setChoice] = useState('');
  const [checked, setChecked] = useState(false);
  const back = useRef<Element | null>(null);
  useEffect(() => { show = (x) => { back.current = document.activeElement; setChoice(x.choices?.[0]?.id || ''); setChecked(false); setP(x); }; return () => { show = null; }; }, []);
  useEffect(() => { if (p) setTimeout(() => cancelRef.current?.focus(), 0); }, [p]);
  if (!p) return null;
  const box2 = p.checkbox?.(choice) || null;
  const done = (ok: boolean) => { p.resolve({ ok, choice, checked: !!box2 && checked }); setP(null); (back.current as HTMLElement | null)?.focus?.(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); done(false); }
    if (e.key === 'Tab') {
      const els = [...(box.current?.querySelectorAll<HTMLElement>('button, input') || [])];
      const i = els.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      els[(i + (e.shiftKey ? -1 : 1) + els.length) % els.length]?.focus();
    }
  };
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/50 p-4 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && done(false)}>
      <div ref={box} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby={p.body ? 'confirm-body' : undefined} onKeyDown={onKey}
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-900" data-testid="confirm-dialog">
        <h2 id="confirm-title" className="text-base font-semibold text-slate-900 dark:text-white">{p.title}</h2>
        {p.body && <p id="confirm-body" className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{p.body}</p>}
        {p.choices && p.choices.length > 0 && (
          <div className="mt-3 space-y-2" role="radiogroup" aria-label="What to delete">
            {p.choices.map((c) => (
              <label key={c.id} className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-sm ${choice === c.id ? 'border-rose-400 bg-rose-50 dark:border-rose-500/60 dark:bg-rose-950/30' : 'border-slate-200 dark:border-slate-700'}`} data-testid="confirm-choice" data-id={c.id}>
                <input type="radio" name="confirm-choice" className="mt-0.5" checked={choice === c.id} onChange={() => { setChoice(c.id); setChecked(false); }} />
                <span><span className="block font-medium text-slate-900 dark:text-white">{c.label}</span>{c.detail && <span className="block text-xs text-slate-500 dark:text-slate-400">{c.detail}</span>}</span>
              </label>
            ))}
          </div>
        )}
        {p.detail && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400" data-testid="confirm-detail">{p.detail(choice)}</p>}
        {box2 && (
          <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm text-slate-700 dark:text-slate-200" data-testid="confirm-checkbox">
            <input type="checkbox" className="mt-0.5" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
            <span>{box2.label}</span>
          </label>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button ref={cancelRef} className="btn-ghost" onClick={() => done(false)} data-testid="confirm-cancel">{p.cancelLabel || 'Cancel'}</button>
          <button className={p.danger ? 'btn bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-500 dark:text-white dark:hover:bg-rose-600' : 'btn-primary'} onClick={() => done(true)} data-testid="confirm-ok">{p.confirmLabel || 'OK'}</button>
        </div>
      </div>
    </div>
  );
}
