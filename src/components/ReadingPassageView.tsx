// A Reading passage with paragraph labels A-D, his own highlights (select text -> Highlight; tap a highlight to
// remove it) and the evidence quote of the active question highlighted in the review.
import { useEffect, useRef } from 'react';
import type { ReadingPassage } from '../lib/ieltsReading';
import { segments, type Range2 } from '../lib/ieltsReadingKit';

export type Highlights = Record<string, Range2[]>;
export type PendingSel = { ranges: Record<string, Range2>; at: number } | null;

/** Char offset of (node, offset) inside el's text. */
function offsetIn(el: Element, node: Node, offset: number): number {
  const r = document.createRange();
  r.selectNodeContents(el);
  r.setEnd(node, offset);
  return r.toString().length;
}

/** Reads the current text selection as per-paragraph ranges (null when nothing in the passage is selected). */
export function readSelection(root: HTMLElement | null): Record<string, Range2> | null {
  const sel = window.getSelection();
  if (!root || !sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  const out: Record<string, Range2> = {};
  root.querySelectorAll<HTMLElement>('[data-para]').forEach((el) => {
    if (!range.intersectsNode(el)) return;
    const len = (el.textContent || '').length;
    const a = el.contains(range.startContainer) ? offsetIn(el, range.startContainer, range.startOffset) : 0;
    const b = el.contains(range.endContainer) ? offsetIn(el, range.endContainer, range.endOffset) : len;
    if (b > a) out[el.dataset.para!] = [a, b];
  });
  return Object.keys(out).length ? out : null;
}

export default function ReadingPassageView({ passage, highlights, onRemove, evidence, onSelect, focusKey }: {
  passage: ReadingPassage;
  highlights: Highlights;
  onRemove?: (para: string, start: number) => void;
  evidence?: { para: string; range: Range2 } | null;
  /** Called on every selection change inside the passage. */
  onSelect?: (s: Record<string, Range2> | null) => void;
  /** Changes when a new evidence should be scrolled into view. */
  focusKey?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!onSelect) return;
    const h = () => onSelect(readSelection(root.current));
    document.addEventListener('selectionchange', h);
    return () => document.removeEventListener('selectionchange', h);
  }, [onSelect]);
  useEffect(() => {
    if (!focusKey || !evidence) return;
    const t = setTimeout(() => root.current?.querySelector('[data-testid="evidence-mark"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    return () => clearTimeout(t);
  }, [focusKey, evidence]);

  return (
    <div ref={root} className="space-y-4" data-testid="reading-passage-view">
      <h2 className="text-lg font-semibold leading-snug">{passage.title}</h2>
      {passage.paragraphs.map((p) => {
        const ev = evidence && evidence.para === p.id ? evidence.range : null;
        return (
          <div key={p.id} className={`flex gap-3 rounded-xl p-1.5 transition ${ev ? 'bg-emerald-50/70 dark:bg-emerald-500/5' : ''}`} data-testid="reading-para" data-id={p.id}>
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 text-xs font-bold text-white dark:bg-slate-200 dark:text-slate-900">{p.id}</span>
            <p className="min-w-0 flex-1 text-[15px] leading-7" data-para={p.id}>
              {segments(p.text, highlights[p.id] || [], ev).map((s) => {
                if (!s.mine && !s.evidence) return <span key={s.start}>{s.text}</span>;
                const cls = s.evidence
                  ? `rounded bg-emerald-200 text-emerald-950 ring-1 ring-emerald-400 dark:bg-emerald-400/30 dark:text-emerald-50 ${s.mine ? 'underline decoration-yellow-500 decoration-2' : ''}`
                  : 'cursor-pointer rounded bg-yellow-200 text-slate-900 dark:bg-yellow-400/40 dark:text-yellow-50';
                return (
                  <mark key={s.start} className={cls} data-testid={s.evidence ? 'evidence-mark' : 'user-hl'}
                    title={s.mine && onRemove ? 'Tap to remove this highlight' : undefined}
                    onClick={s.mine && onRemove ? () => { const r = (highlights[p.id] || []).find(([a, b]) => s.start >= a && s.start < b); if (r) onRemove(p.id, r[0]); } : undefined}>
                    {s.text}
                  </mark>
                );
              })}
            </p>
          </div>
        );
      })}
    </div>
  );
}
