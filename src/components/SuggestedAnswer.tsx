import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { useAIConfig } from '../lib/hooks';
import { bandSuggestedAnswer, DEFAULT_SLOTS, inferQuestionType, LENGTH_LABEL, nextStance } from '../lib/ai';
import AnswerOptionsPicker from './AnswerOptionsPicker';
import { loadAnswerOptions, optionsLabel } from '../lib/answerPrefs';
import { errorText } from '../lib/gemini';
import { cleanPhrase } from '../lib/diff';
import { uid } from '../lib/date';
import type { AnswerOptions, DailyQuestion, PhraseItem, Profile, SuggestedAnswer as Suggested } from '../lib/types';
import BuilderResult from './BuilderResult';
import { ShadowCard } from './ShadowPractice';
import { ErrorBox, Spinner } from './ui';
import Icon from './Icon';
import { askConfirm } from './ConfirmDialog';

/** Build one suggested answer for a band / style / speaking time (EL's suggestedAnswerBandPrompt). */
async function suggest(
  ai: ReturnType<typeof useAIConfig>,
  profile: Profile,
  q: DailyQuestion,
  opts: AnswerOptions,
  earlier: Suggested[] = [],
  stance?: string,
): Promise<Suggested> {
  const qtype = inferQuestionType(q.question);
  const starters = q.starters.filter((s) => s.trim());
  const r = await bandSuggestedAnswer(ai, profile, q.topicName, q.question, starters, { ...opts, earlier: earlier.map((v) => v.answer).slice(-4) }, stance);
  const slots = r.parts.map((p) => p.slot);
  return {
    id: uid(), ...(stance ? { stance } : {}), qtype, slots: slots.length ? slots : DEFAULT_SLOTS[qtype], ideas: {},
    level: opts.style, seconds: opts.seconds, band: opts.band, bandNotes: r.bandNotes,
    answer: r.answer, parts: r.parts, phrases: r.phrases, createdAt: Date.now(),
  };
}

/** All phrases across every suggested version (deduped). */
export function allSuggestedPhrases(list: Suggested[] | undefined): PhraseItem[] {
  const seen = new Set<string>();
  return (list || []).flatMap((v) => v.phrases).filter((p) => {
    const k = cleanPhrase(p.phrase).toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Which suggested phrases (from every version) appear in the learner's own answer. */
export function reusedPhrases(list: Suggested[] | undefined, answer: string) {
  const phrases = allSuggestedPhrases(list);
  if (!phrases.length || !answer.trim()) return [];
  const norm = (t: string) => ` ${t.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
  const a = norm(answer);
  return phrases.map((p) => ({ phrase: p.phrase, used: a.includes(norm(cleanPhrase(p.phrase))) }));
}

const versionLabel = (v: Suggested, i: number) => `V${i + 1} · ${v.band ? optionsLabel({ band: v.band, style: v.level, seconds: v.seconds }) : `${v.level} · ${LENGTH_LABEL[v.seconds] || `${v.seconds}s`}`}${v.stance ? ` · ${v.stance}` : ''}`;

/**
 * Suggested answers for a daily question, always available (before and after answering).
 * Style / IELTS band / speaking-time chips + "Generate" add a NEW version each time (no cap; one row each in
 * suggested_answers). "➕ Another angle" adds a version with a rotated stance; 🗑️ deletes one version permanently
 * after a confirm popup. Older versions (Standard / Extended / Another angle, no band) still show as before.
 */
export default function SuggestedAnswer({ q, onClose, autoStart = true, answered = true }: { q: DailyQuestion; onClose?: () => void; autoStart?: boolean; answered?: boolean }) {
  const { state, update, addPhrases } = useStore();
  const ai = useAIConfig();
  const list = q.suggestions || [];
  const [openId, setOpenId] = useState(answered ? list[list.length - 1]?.id || '' : '');
  const [opts, setOpts] = useState<AnswerOptions>(() => loadAnswerOptions());
  const [busy, setBusy] = useState<'' | 'add'>('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState<() => void>(() => () => {});

  const save = (next: Suggested[]) => update((st) => ({ ...st, questions: st.questions.map((x) => (x.id === q.id ? { ...x, suggestions: next } : x)) }));
  const current = () => state.questions.find((x) => x.id === q.id)?.suggestions || [];

  const run = async (fn: () => Promise<void>) => {
    setBusy('add');
    setError('');
    setRetry(() => () => run(fn));
    try { await fn(); } catch (e) { setError(errorText(e)); } finally { setBusy(''); }
  };

  /** A new version with the chosen options (angle = rotated stance for "Another angle"). */
  const add = (angle = false) => run(async () => {
    const prev = current();
    const nv = await suggest(ai, state.profile, q, opts, prev, angle && prev.length ? nextStance(prev.map((x) => x.stance)) : undefined);
    save([...current(), nv]);
    addPhrases(nv.phrases, q.question, 'suggested'); // auto-collect highlighted phrases into the word bank
    setOpenId(nv.id);
    setTimeout(() => document.getElementById(`sv-${nv.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  });

  const remove = async (v: Suggested) => {
    if (!(await askConfirm({ title: 'Delete this version permanently?', body: "This can't be undone.", confirmLabel: 'Delete', danger: true }))) return;
    const next = current().filter((x) => x.id !== v.id);
    save(next);
    if (openId === v.id) setOpenId(next[next.length - 1]?.id || '');
  };

  // Replay / History: the first open builds V1 with the last-used options. Today never auto-generates.
  useEffect(() => {
    if (autoStart && !list.length && ai.hasKey) add();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.id]);

  const open = list.find((v) => v.id === openId);

  return (
    <div className="space-y-3" id="suggested-answer">
      <section className="card space-y-3" data-testid="suggested-panel">
        <div className="flex items-center justify-between gap-2">
          <h2 className="h-section">💡 Suggested answer</h2>
          {onClose && <button className="btn-ghost !px-2.5 !py-1.5 text-xs" onClick={onClose}>🙈 Hide</button>}
        </div>
        <p className="muted text-xs">{!answered && !list.length ? "Try it yourself first, or build a model answer at the level you're aiming for." : 'Pick a style, a target band and a speaking time. Every version is saved.'}</p>
        <AnswerOptionsPicker value={opts} onChange={setOpts} disabled={!!busy} testId="suggested-options" />
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-primary !py-1.5 text-sm" disabled={!!busy || !ai.hasKey} onClick={() => add()} data-testid="suggested-generate">
            {busy ? <Spinner /> : <Icon name="sparkles" className="h-4 w-4" />} {list.length ? 'New version' : 'Suggest an answer'} · {optionsLabel(opts)}
          </button>
          {list.length > 0 && <button className="btn-soft !py-1.5 text-sm" disabled={!!busy || !ai.hasKey} onClick={() => add(true)}>➕ Another angle</button>}
          {list.length > 0 && <span className="muted text-xs" data-testid="version-count">{list.length} version{list.length > 1 ? 's' : ''} saved</span>}
        </div>
        {busy && <div className="flex items-center gap-3 text-sm text-slate-500"><Spinner /> Writing V{list.length + 1} at {optionsLabel(opts)}…</div>}
        <ErrorBox error={error} onRetry={retry} />
      </section>

      {list.map((v, i) => {
        const isOpen = open?.id === v.id;
        if (!isOpen) {
          return (
            <div key={v.id} id={`sv-${v.id}`} data-version={i + 1} className="card flex w-full scroll-mt-20 items-center gap-1 !py-2 !pr-2">
              <button className="flex min-w-0 flex-1 items-center justify-between gap-2 py-1 text-left" onClick={() => setOpenId(v.id)} aria-expanded="false" data-testid="version-open">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">💡 {versionLabel(v, i)}</span>
                  {answered && <span className="line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{v.answer}</span>}
                </span>
                <Icon name="chevron-down" className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
              <button className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40" disabled={!!busy} onClick={() => remove(v)} aria-label={`Delete version V${i + 1}`} title="Delete this version" data-testid="version-delete"><Icon name="trash" className="h-4 w-4" /></button>
            </div>
          );
        }
        const controls = (
          <div className="mb-3 space-y-2">
            {!!v.bandNotes?.length && (
              <div className="rounded-xl bg-emerald-50 p-2.5 text-sm dark:bg-emerald-950/30" data-testid="band-notes">
                <p className="mb-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">Why this hits IELTS {v.band}</p>
                <ul className="list-disc space-y-0.5 pl-5 text-slate-700 dark:text-slate-200">{v.bandNotes.map((n) => <li key={n}>{n}</li>)}</ul>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500" data-testid="version-label">{versionLabel(v, i)}</span>
              <button className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40" disabled={!!busy} onClick={() => remove(v)} aria-label={`Delete version V${i + 1}`} title="Delete this version" data-testid="version-delete"><Icon name="trash" className="h-4 w-4" /></button>
            </div>
          </div>
        );
        return (
          <div key={v.id} id={`sv-${v.id}`} data-version={i + 1} data-open="1" className="scroll-mt-20 space-y-3">
            <BuilderResult
              question={q.question}
              entry={{ upgrade: { natural: v.answer, phrases: v.phrases }, builder: { qtype: v.qtype, slots: v.slots, picks: v.ideas, level: v.level, seconds: v.seconds, parts: v.parts, source: 'starters' } }}
              title={list.length > 1 ? `💡 Suggested answer V${i + 1}` : '💡 Suggested answer'}
              controls={controls}
              busy={false}
              onSave={(items) => addPhrases(items, q.question, 'suggested')}
            />
            <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => setOpenId('')}>Collapse</button>
            <ShadowCard text={v.answer} phrases={v.phrases.map((p) => p.phrase)} hint="Shadow the suggested answer one sentence at a time, then answer in your own words." />
          </div>
        );
      })}

    </div>
  );
}
