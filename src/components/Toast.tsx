// Small toast messages (e.g. "Couldn't delete. Nothing was removed."). Usage: showToast(text, 'error').
import { useEffect, useState } from 'react';

type Kind = 'info' | 'error' | 'success';
interface ToastItem { id: number; text: string; kind: Kind }
let push: ((t: ToastItem) => void) | null = null;
let seq = 0;

export function showToast(text: string, kind: Kind = 'info') {
  const t = { id: ++seq, text, kind };
  if (push) push(t);
  else console.warn(text);
}

export default function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    push = (t) => {
      setItems((l) => [...l.slice(-2), t]);
      setTimeout(() => setItems((l) => l.filter((x) => x.id !== t.id)), t.kind === 'error' ? 7000 : 4000);
    };
    return () => { push = null; };
  }, []);
  if (!items.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[110] flex flex-col items-center gap-2 px-4 sm:bottom-6" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'} data-testid="toast" data-kind={t.kind}
          className={`pointer-events-auto max-w-sm rounded-xl px-4 py-2.5 text-sm shadow-lg ${t.kind === 'error' ? 'bg-rose-600 text-white' : t.kind === 'success' ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
