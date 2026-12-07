// Shared delete UI for practice sessions: trash button, confirm popup (same style as the suggested-answer
// version delete), the optional "Also remove phrases saved from this session (N)" checkbox, and Select mode.
import { useCallback, useState } from 'react';
import { askConfirmEx, type ConfirmChoice } from './ConfirmDialog';
import Icon from './Icon';
import { useStore } from '../lib/store';
import { phrasesOnlyFrom, plural, type DeleteTarget } from '../lib/deleteSessions';

export function TrashButton({ onClick, label = 'Delete', testid = 'session-delete', className = '' }: { onClick: () => void; label?: string; testid?: string; className?: string }) {
  return (
    <button type="button" className={`shrink-0 rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 ${className}`}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }} aria-label={label} title={label} data-testid={testid}>
      <Icon name="trash" className="h-4 w-4" />
    </button>
  );
}

export interface DeleteAsk {
  title: string;
  /** What will be removed (plain words). */
  what: string;
  targets: DeleteTarget[] | ((choice: string) => DeleteTarget[]);
  choices?: ConfirmChoice[];
  detail?: (choice: string) => string;
  /** Toast after it worked, e.g. "Session deleted". */
  done?: string;
  /** More than one session (bulk). */
  many?: boolean;
}

/** Ask, then delete. Resolves true when deleted. */
export function useSessionDelete() {
  const { state, deleteSessions } = useStore();
  return useCallback(async (o: DeleteAsk) => {
    const tf = typeof o.targets === 'function' ? o.targets : () => o.targets as DeleteTarget[];
    const only = (c: string) => phrasesOnlyFrom(state, tf(c));
    const r = await askConfirmEx({
      title: o.title,
      body: `${o.what} Saved phrases stay in your reviews. This can't be undone.`,
      confirmLabel: 'Delete', danger: true,
      choices: o.choices, detail: o.detail,
      checkbox: (c) => { const n = only(c).length; return n ? { label: `Also remove phrases saved from ${o.many ? 'these sessions' : 'this session'} (${n})` } : null; },
    });
    if (!r.ok) return false;
    const targets = tf(r.choice);
    const phrases = r.checked ? only(r.choice).map((p) => p.id) : [];
    return deleteSessions(phrases.length ? [...targets, { kind: 'phrase', ids: phrases }] : targets, o.done || 'Deleted');
  }, [state, deleteSessions]);
}

export interface Selection { on: boolean; ids: Set<string>; start: () => void; stop: () => void; toggle: (id: string) => void; setAll: (ids: string[]) => void }
export function useSelection(): Selection {
  const [on, setOn] = useState(false);
  const [ids, setIds] = useState<Set<string>>(new Set());
  return {
    on, ids,
    start: () => { setIds(new Set()); setOn(true); },
    stop: () => { setIds(new Set()); setOn(false); },
    toggle: (id) => setIds((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; }),
    setAll: (l) => setIds(new Set(l)),
  };
}

/** "Select" / "Select all · Cancel · Delete selected (N)" bar. */
export function SelectBar({ sel, visibleIds, onDelete, noun = 'session' }: { sel: Selection; visibleIds: string[]; onDelete: (ids: string[]) => void; noun?: string }) {
  if (!visibleIds.length && !sel.on) return null;
  if (!sel.on) {
    return (
      <div className="flex justify-end">
        <button className="btn-ghost !px-2.5 !py-1 text-xs" onClick={sel.start} data-testid="select-mode"><Icon name="check" className="h-3.5 w-3.5" /> Select</button>
      </div>
    );
  }
  const picked = visibleIds.filter((id) => sel.ids.has(id));
  const all = picked.length === visibleIds.length && visibleIds.length > 0;
  return (
    <div className="sticky top-16 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white/95 p-2 text-xs shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/95" data-testid="select-bar">
      <span className="font-medium" data-testid="select-count">{plural(picked.length, noun)} selected</span>
      <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => sel.setAll(all ? [] : visibleIds)} data-testid="select-all">{all ? 'Clear' : `Select all (${visibleIds.length})`}</button>
      <span className="ml-auto flex gap-2">
        <button className="btn-ghost !px-2 !py-1 text-xs" onClick={sel.stop} data-testid="select-cancel">Cancel</button>
        <button className="btn !px-2.5 !py-1 text-xs bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-40 dark:bg-rose-500" disabled={!picked.length} onClick={() => onDelete(picked)} data-testid="delete-selected">
          <Icon name="trash" className="h-3.5 w-3.5" /> Delete selected ({picked.length})
        </button>
      </span>
    </div>
  );
}

export function SelectBox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <input type="checkbox" className="h-5 w-5 shrink-0 cursor-pointer accent-rose-600" checked={checked} onChange={onChange} onClick={(e) => e.stopPropagation()} aria-label={label} data-testid="select-item" />
  );
}
