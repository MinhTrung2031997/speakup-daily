// History cards whose text can be selected and copied (mouse drag on desktop, long-press on iPad).
// The text used to sit inside a <button>/<summary>, where browsers show a pointer cursor and block
// selection. Now the text is a plain selectable area: a plain click / tap still opens the card, but a
// drag that selected text doesn't. A separate chevron button opens / closes it for keyboard and screen readers.
import { useRef, type ReactNode } from 'react';
import Icon from './Icon';

export const hasSelection = () => { const s = typeof window !== 'undefined' ? window.getSelection?.() : null; return !!s && !s.isCollapsed && s.toString().trim().length > 0; };

export function SelectableArea({ onOpen, children, className = '', selectMode = false }: { onOpen: () => void; children: ReactNode; className?: string; selectMode?: boolean }) {
  const down = useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      className={`cursor-text select-text [-webkit-touch-callout:default] [-webkit-user-select:text] ${className}`}
      data-testid="card-text"
      onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY }; }}
      onClick={(e) => {
        const d = down.current;
        down.current = null;
        if (selectMode) { onOpen(); return; } // select mode: tapping the card ticks it
        if ((e.target as HTMLElement).closest('button, a, input, label')) return; // its own buttons
        if (hasSelection()) return; // finished selecting text: don't open / close
        if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return; // a drag
        onOpen();
      }}
    >
      {children}
    </div>
  );
}

export function OpenToggle({ open, onToggle, label }: { open: boolean; onToggle: () => void; label: string }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} aria-label={open ? `Close ${label}` : `Open ${label}`} data-testid="card-open"
      className="mt-2 shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800">
      <Icon name="chevron-down" className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} />
    </button>
  );
}

/** Small copy button next to a question: copies `text` to the clipboard. */
export function CopyButton({ text, label = 'Copy the question' }: { text: string; label?: string }) {
  return (
    <button type="button" aria-label={label} title={label} data-testid="copy-text"
      className="mt-2 shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
      onClick={async (e) => {
        const b = e.currentTarget;
        try { await navigator.clipboard.writeText(text); b.dataset.copied = '1'; setTimeout(() => { delete b.dataset.copied; }, 1500); } catch { /* clipboard blocked: select the text instead */ }
      }}>
      <span aria-hidden className="text-sm leading-none">📋</span>
    </button>
  );
}
