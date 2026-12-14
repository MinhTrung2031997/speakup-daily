import { groupTopics, topicIdOf } from '../lib/topics';
import { stopVoice } from "../lib/tts";
import { AskAloudButton } from '../components/AskAloud';
import { CopyButton, OpenToggle, SelectableArea } from '../components/SelectableCard';
import { askConfirm } from '../components/ConfirmDialog';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SuggestedAnswer, { reusedPhrases } from '../components/SuggestedAnswer';
import { CompareRecordings, RecordingList } from '../components/RecordingPlayer';
import { useStore } from '../lib/store';
import { prettyDate } from '../lib/date';
import type { DailyQuestion, Entry } from '../lib/types';
import UpgradeResult from '../components/UpgradeResult';
import BuilderResult from '../components/BuilderResult';
import { ShadowCard } from '../components/ShadowPractice';
import FluencyCard from '../components/FluencyCard';
import PronunciationCard from '../components/PronunciationCard';
import { Empty, PageTitle } from '../components/ui';
import { FeedbackCard } from './Chat';
import { ListenBadges, RetellCard } from './Listen';
import Icon from '../components/Icon';
import { SelectBar, SelectBox, TrashButton, useSelection, useSessionDelete, type Selection } from '../components/SessionDelete';
import { dailyDeleteSummary, dailyDeleteTargets, plural, type DailyDeleteMode, type DeleteTarget } from '../lib/deleteSessions';
import type { ChatSession, ListenSession, PartnerSession } from '../lib/types';

export default function History() {
  const { state } = useStore();
  const [params, setParams] = useSearchParams();
  const urlTab = params.get('tab');
  const [tab, setTabState] = useState<'daily' | 'answers' | 'chats' | 'listening'>(urlTab === 'daily' || urlTab === 'chats' || urlTab === 'listening' ? urlTab : 'answers');
  const sel = useSelection();
  const del = useSessionDelete();
  const setTab = (t: typeof tab) => { stopVoice(); sel.stop(); setTabState(t); setParams(t === 'answers' ? {} : { tab: t }, { replace: true }); };
  const [dailyFilter, setDailyFilter] = useState<'all' | 'answered' | 'suggested' | 'starred'>('all');
  const [dailyShown, setDailyShown] = useState(10);
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const [date, setDate] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  // Chats / Listening cards (<details>) are opened from their text or chevron, so the text itself can be selected.
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const toggleDetails = (id: string) => { stopVoice(); setOpenIds((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; }); };

  // Topic filter: every topic in the catalogue (grouped), plus any old/custom topic names found in the data.
  // Old rows ("☕ Daily Life", "Hobbies", ...) map onto the new catalogue topics.
  const qTopic = useMemo(() => new Map(state.questions.map((x) => [x.id, x.topicId])), [state.questions]);
  const keyOf = (id: string | undefined, name: string | undefined) => topicIdOf(id, name) || `name:${(name || '').trim()}`;
  const match = (id: string | undefined, name: string | undefined) => !topic || keyOf(id, name) === topic;

  const entries = useMemo(() => {
    const q = query.toLowerCase();
    return [...state.entries]
      .sort((a, b) => b.createdAt - a.createdAt)
      .filter((e) => match(qTopic.get(e.questionId), e.topicName) && (!date || e.date === date) && (!q || [e.question, e.answer, e.upgrade?.natural || ''].some((t) => t.toLowerCase().includes(q))));
  }, [state.entries, query, topic, date]);

  // Chats tab: daily conversation practice + voice-partner role-plays / Discord groups.
  const chats = useMemo(() => {
    const q = query.toLowerCase();
    const daily: ChatItem[] = state.chats
      .filter((c) => c.messages.length > 1 && match(undefined, c.topicName) && (!date || c.date === date) && (!q || c.messages.some((m) => m.text.toLowerCase().includes(q))))
      .map((c) => ({ kind: 'chat', id: c.id, createdAt: c.createdAt, c }));
    const partner: ChatItem[] = topic ? [] : (state.partner?.sessions || [])
      .filter((x) => x.turns.some((t) => t.role === 'user') && (!date || x.date === date) && (!q || [x.title, ...x.turns.map((t) => t.text)].some((t) => t.toLowerCase().includes(q))))
      .map((x) => ({ kind: 'partner', id: x.id, createdAt: x.createdAt, p: x }));
    return [...daily, ...partner].sort((a, b) => b.createdAt - a.createdAt);
  }, [state.chats, state.partner, query, topic, date]);

  const listens = useMemo(() => {
    const q = query.toLowerCase();
    return [...state.listens]
      .sort((a, b) => b.createdAt - a.createdAt)
      .filter((l) => match(undefined, l.topic) && (!date || l.date === date) && (!q || [l.drill.title, ...l.drill.lines.map((x) => x.text)].some((t) => t.toLowerCase().includes(q))));
  }, [state.listens, query, topic, date]);

  const starredAnswers = useMemo(() => new Set(state.recordings.filter((r) => r.starred && r.answerId).map((r) => r.answerId!)), [state.recordings]);
  // Daily questions with a suggested answer and/or his own answer, newest first. Answers link by
  // question id (answers.question_id); old rows without one fall back to the same question text.
  const daily = useMemo(() => {
    const q = query.toLowerCase();
    return [...state.questions]
      .sort((a, b) => (b.date === a.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)))
      .map((dq) => ({ q: dq, answers: state.entries.filter((e) => !e.builder && (e.questionId === dq.id || (!e.questionId && e.question === dq.question))).sort((a, b) => a.createdAt - b.createdAt) }))
      .filter(({ q: dq, answers }) => answers.length > 0 || (dq.suggestions?.length || 0) > 0)
      .filter(({ answers }) => dailyFilter === 'all' || (dailyFilter === 'starred' ? answers.some((e) => starredAnswers.has(e.id)) : dailyFilter === 'answered' ? answers.length > 0 : answers.length === 0))
      .filter(({ q: dq, answers }) => match(dq.topicId, dq.topicName) && (!date || dq.date === date) && (!q || [dq.question, ...answers.map((e) => e.answer), ...(dq.suggestions || []).map((v) => v.answer)].some((t) => t.toLowerCase().includes(q))));
  }, [state.questions, state.entries, query, topic, date, dailyFilter, starredAnswers]);

  // Counts for the current tab (ignoring the topic filter itself).
  const topicOptions = useMemo(() => {
    const keys: string[] =
      tab === 'daily' ? state.questions.filter((dq) => (dq.suggestions?.length || 0) > 0 || state.entries.some((e) => e.questionId === dq.id)).map((dq) => keyOf(dq.topicId, dq.topicName))
      : tab === 'answers' ? state.entries.map((e) => keyOf(qTopic.get(e.questionId), e.topicName))
      : tab === 'chats' ? state.chats.filter((c) => c.messages.length > 1).map((c) => keyOf(undefined, c.topicName))
      : state.listens.map((l) => keyOf(undefined, l.topic));
    const counts = new Map<string, number>();
    keys.forEach((k) => counts.set(k, (counts.get(k) || 0) + 1));
    const groups = groupTopics(state.topics).map((g) => ({ group: g.group, items: g.topics.map((t) => ({ key: t.id, label: `${t.emoji} ${t.name}`, n: counts.get(t.id) || 0 })) }));
    const known = new Set(state.topics.map((t) => t.id));
    const other = [...counts.entries()].filter(([k]) => !known.has(k) && k !== 'name:').map(([k, n]) => ({ key: k, label: k.slice(5), n }));
    if (other.length) groups.push({ group: 'Other', items: other.sort((a, b) => a.label.localeCompare(b.label)) });
    return groups;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, state.questions, state.entries, state.chats, state.listens, state.topics, qTopic]);

  const unanswered = state.questions.filter((qq) => !qq.hidden && !state.entries.some((e) => e.questionId === qq.id)).length;

  // ---- delete (single + bulk) ----
  const recCount = (targets: DeleteTarget[]) => {
    const owners = new Set(targets.filter((t) => t.kind === 'answer').flatMap((t) => t.ids));
    const qs = new Set(targets.filter((t) => t.kind === 'question').flatMap((t) => t.ids));
    const ls = new Set(targets.filter((t) => t.kind === 'listen').flatMap((t) => t.ids));
    return state.recordings.filter((r) => (r.answerId && owners.has(r.answerId)) || (r.questionId && qs.has(r.questionId)) || (r.listeningId && ls.has(r.listeningId))).length;
  };
  const deleteDays = (rows: { q: DailyQuestion; answers: Entry[] }[]) => {
    const many = rows.length > 1;
    const withAnswers = rows.filter((r) => r.answers.length);
    const targetsFor = (mode: string) => rows.flatMap((r) => dailyDeleteTargets(r.q, r.answers, mode === 'answers' ? 'answers' : 'day'));
    const answers = rows.flatMap((r) => r.answers);
    const versions = rows.reduce((n, r) => n + (r.q.suggestions?.length || 0), 0);
    const choices = withAnswers.length
      ? [
        { id: 'answers', label: many ? 'Delete my answers' : 'Delete my answer', detail: 'Keeps the question and its suggested answers.' },
        { id: 'day', label: many ? 'Delete these whole days' : 'Delete this whole day', detail: 'Also removes the suggested answers and hides the question.' },
      ]
      : [{ id: 'day', label: many ? 'Delete these whole days' : 'Delete this whole day', detail: 'Removes the suggested answers and hides the question.' }];
    return del({
      title: many ? `Delete ${plural(rows.length, 'day')} permanently?` : 'Delete permanently?',
      what: many ? `${plural(rows.length, 'daily question')} selected.` : `“${rows[0].q.question.slice(0, 90)}${rows[0].q.question.length > 90 ? '…' : ''}”`,
      choices, many,
      detail: (c) => dailyDeleteSummary(c === 'answers' ? withAnswers.flatMap((r) => r.answers) : answers, versions, recCount(targetsFor(c)), c as DailyDeleteMode),
      targets: targetsFor,
      done: many ? `${plural(rows.length, 'day')} deleted` : 'Deleted',
    });
  };
  const deleteAnswers = (list: Entry[]) => {
    const t: DeleteTarget[] = [{ kind: 'answer', ids: list.map((e) => e.id) }];
    const n = recCount(t);
    const many = list.length > 1;
    return del({
      title: many ? `Delete ${plural(list.length, 'answer')} permanently?` : 'Delete this answer permanently?',
      what: `Removes ${many ? 'these answers' : 'your answer'} with ${many ? 'their' : 'its'} upgrades, feedback and review schedule${n ? `, plus ${plural(n, 'recording')}` : ''}.`,
      targets: t, many, done: many ? `${plural(list.length, 'answer')} deleted` : 'Answer deleted',
    });
  };
  const deleteChats = (list: ChatItem[]) => {
    const many = list.length > 1;
    return del({
      title: many ? `Delete ${plural(list.length, 'chat')} permanently?` : 'Delete this chat permanently?',
      what: `Removes ${many ? 'these conversations' : 'the conversation'} and ${many ? 'their' : 'its'} feedback.`,
      targets: [{ kind: 'chat', ids: list.filter((x) => x.kind === 'chat').map((x) => x.id) }, { kind: 'partner', ids: list.filter((x) => x.kind === 'partner').map((x) => x.id) }],
      many, done: many ? `${plural(list.length, 'chat')} deleted` : 'Chat deleted',
    });
  };
  const deleteListens = (list: ListenSession[]) => {
    const t: DeleteTarget[] = [{ kind: 'listen', ids: list.map((l) => l.id) }];
    const n = recCount(t);
    const many = list.length > 1;
    return del({
      title: many ? `Delete ${plural(list.length, 'drill')} permanently?` : 'Delete this drill permanently?',
      what: `Removes ${many ? 'these listening drills' : 'the listening drill'} with ${many ? 'their' : 'its'} answers, dictation and retell${n ? `, plus ${plural(n, 'recording')}` : ''}.`,
      targets: t, many, done: many ? `${plural(list.length, 'drill')} deleted` : 'Drill deleted',
    });
  };
  const shownDaily = daily.slice(0, dailyShown);
  const visibleIds = tab === 'daily' ? shownDaily.map((d) => d.q.id) : tab === 'answers' ? entries.map((e) => e.id) : tab === 'chats' ? chats.map((c) => c.id) : listens.map((l) => l.id);
  const bulkDelete = async (ids: string[]) => {
    const pick = new Set(ids);
    const ok = tab === 'daily' ? await deleteDays(daily.filter((d) => pick.has(d.q.id)))
      : tab === 'answers' ? await deleteAnswers(entries.filter((e) => pick.has(e.id)))
      : tab === 'chats' ? await deleteChats(chats.filter((c) => pick.has(c.id)))
      : await deleteListens(listens.filter((l) => pick.has(l.id)));
    if (ok) sel.stop();
  };

  return (
    <div className="space-y-4">
      <PageTitle title="History" subtitle={`${state.entries.length} answers · ${state.chats.length} chats · ${state.listens.length} listening${unanswered ? ` · ${unanswered} skipped questions` : ''}`} />
      <div className="inline-flex max-w-full overflow-x-auto rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        <button onClick={() => setTab('daily')} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === 'daily' ? 'bg-white shadow-sm dark:bg-slate-950' : 'text-slate-500'}`}>Daily</button>
        <button onClick={() => setTab('answers')} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === 'answers' ? 'bg-white shadow-sm dark:bg-slate-950' : 'text-slate-500'}`}>Answers</button>
        <button onClick={() => setTab('chats')} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === 'chats' ? 'bg-white shadow-sm dark:bg-slate-950' : 'text-slate-500'}`}>Chats</button>
        <button onClick={() => setTab('listening')} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === 'listening' ? 'bg-white shadow-sm dark:bg-slate-950' : 'text-slate-500'}`}>Listening</button>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <div className="relative">
          <Icon name="search" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input !pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search questions and answers…" />
        </div>
        <select className="input sm:!w-56" value={topic} aria-label="Filter by topic" data-testid="topic-filter" onChange={(e) => setTopic(e.target.value)}>
          <option value="">All topics</option>
          {topicOptions.map((g) => (
            <optgroup key={g.group} label={g.group}>
              {g.items.map((t) => <option key={t.key} value={t.key}>{t.label} ({t.n})</option>)}
            </optgroup>
          ))}
        </select>
        <input type="date" className="input sm:!w-44" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Filter by date" />
      </div>

      <SelectBar sel={sel} visibleIds={visibleIds} onDelete={(ids) => void bulkDelete(ids)} noun={tab === 'daily' ? 'day' : tab === 'answers' ? 'answer' : tab === 'chats' ? 'chat' : 'drill'} />

      {tab === 'daily' ? (
        <div className="space-y-2">
          <Link to="/replay" className="flex items-center justify-between rounded-xl bg-violet-50 px-3 py-2 text-sm font-medium text-violet-800 dark:bg-violet-400/10 dark:text-violet-200" data-testid="history-replay">🔁 Replay a random old question <span aria-hidden>→</span></Link>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Daily filter">
            {([['all', 'All'], ['answered', 'Answered'], ['suggested', 'Suggested only'], ['starred', '⭐ Starred']] as const).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={dailyFilter === id} onClick={() => { setDailyFilter(id); setDailyShown(10); }}
                className={`rounded-full border px-3 py-1 text-xs ${dailyFilter === id ? 'border-blue-600 bg-blue-600 text-white dark:border-blue-400 dark:bg-blue-500 dark:text-slate-950' : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}>{label}</button>
            ))}
          </div>
          {dailyFilter === 'all' && <CompareRecordings recs={state.recordings} />}
          {daily.length ? (
            <>
              {shownDaily.map(({ q: dq, answers }) => <DailyRow key={dq.id} q={dq} answers={answers} open={open === dq.id} sel={sel}
                onToggle={() => { stopVoice(); if (sel.on) sel.toggle(dq.id); else setOpen(open === dq.id ? null : dq.id); }} onDelete={() => void deleteDays([{ q: dq, answers }])} />)}
              {daily.length > dailyShown && <button className="btn-soft w-full justify-center" onClick={() => setDailyShown((n) => n + 10)}>Show more ({daily.length - dailyShown} left)</button>}
            </>
          ) : (
            <Empty icon="📅" title={dailyFilter === 'all' && !query && !topic && !date ? 'No daily questions saved yet' : 'No daily questions match'} text="A daily question shows up here once you answer it or open a suggested answer." />
          )}
        </div>
      ) : tab === 'listening' ? (
        listens.length ? (
          <div className="space-y-2">
            {listens.map((l) => (
              <details key={l.id} className="card !p-0" data-session={l.id} data-testid="history-card" open={sel.on ? false : openIds.has(l.id)}>
                <summary className="flex list-none items-start gap-2 p-4" onClick={(e) => e.preventDefault()}>
                  {sel.on && <SelectBox checked={sel.ids.has(l.id)} onChange={() => sel.toggle(l.id)} label={`Select ${l.drill.title}`} />}
                  <SelectableArea className="min-w-0 flex-1" selectMode={sel.on} onOpen={() => { if (sel.on) sel.toggle(l.id); else toggleDetails(l.id); }}>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500"><span>{prettyDate(l.date)}</span><span className="truncate">{l.topic}</span></div>
                    <p className="mt-1 font-medium">🎧 {l.drill.title}</p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2"><span className="muted text-xs">{l.accent} · {l.speed}x · {l.level}</span><ListenBadges s={l} /></div>
                  </SelectableArea>
                  {!sel.on && <OpenToggle open={openIds.has(l.id)} onToggle={() => toggleDetails(l.id)} label="this drill" />}
                  {!sel.on && <TrashButton onClick={() => void deleteListens([l])} label="Delete this drill" className="-mr-2 -mt-2" />}
                </summary>
                <div className="space-y-2 border-t border-slate-200 p-4 text-sm dark:border-slate-800">
                  {l.drill.lines.map((x, i) => <p key={i}><b className={x.speaker === 'Sam' ? 'text-violet-600 dark:text-violet-300' : 'text-amber-600 dark:text-amber-300'}>{x.speaker}:</b> {x.text}</p>)}
                  {l.dictationText != null && <p className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/50">✍️ Dictation {l.dictationAccuracy}%: “{l.dictationText}”</p>}
                  {l.retell && <RetellCard s={l} />}
                </div>
              </details>
            ))}
          </div>
        ) : (
          <Empty icon="🎧" title={state.listens.length ? 'No drills match your search' : 'No listening drills yet'} text="Your Listen tab drills will appear here." />
        )
      ) : tab === 'answers' ? (
        entries.length ? (
          <div className="space-y-2">
            {entries.map((e) => <EntryRow key={e.id} e={e} open={open === e.id} sel={sel} onToggle={() => { stopVoice(); if (sel.on) sel.toggle(e.id); else setOpen(open === e.id ? null : e.id); }} onDelete={() => void deleteAnswers([e])} />)}
          </div>
        ) : (
          <Empty icon="🗂️" title={state.entries.length ? 'No answers match your search' : 'No answers yet'} text="Your answers and upgrades will appear here." />
        )
      ) : chats.length ? (
        <div className="space-y-2">
          {chats.map((it) => <ChatRow key={it.id} it={it} sel={sel} onDelete={() => void deleteChats([it])} open={openIds.has(it.id)} onToggleOpen={() => toggleDetails(it.id)} />)}
        </div>
      ) : (
        <Empty icon="💬" title="No chats yet" text="Your conversation practice will appear here." />
      )}
    </div>
  );
}

type ChatItem = { kind: 'chat'; id: string; createdAt: number; c: ChatSession } | { kind: 'partner'; id: string; createdAt: number; p: PartnerSession };

function ChatRow({ it, sel, onDelete, open, onToggleOpen }: { it: ChatItem; sel: Selection; onDelete: () => void; open: boolean; onToggleOpen: () => void }) {
  const date = it.kind === 'chat' ? it.c.date : it.p.date;
  const label = it.kind === 'chat' ? it.c.topicName : it.p.kind === 'discord' ? '🎮 Discord group' : '🎭 Role-play';
  const title = it.kind === 'chat' ? it.c.question : it.p.title;
  const sub = it.kind === 'chat'
    ? `${it.c.messages.filter((m) => m.role === 'user').length} messages from you${it.c.feedback ? ' · feedback ✓' : ''}`
    : `${it.p.turns.filter((t) => t.role === 'user').length} turns from you${it.p.voiceOnly ? ' · 🎧 voice-only' : ''}${it.p.feedback ? ` · ${it.p.feedback.score}/10` : ''}`;
  return (
    <details className="card !p-0" data-session={it.id} data-kind={it.kind} data-testid="history-card" open={sel.on ? false : open}>
      <summary className="flex list-none items-start gap-2 p-4" onClick={(e) => e.preventDefault()}>
        {sel.on && <SelectBox checked={sel.ids.has(it.id)} onChange={() => sel.toggle(it.id)} label={`Select ${title}`} />}
        <SelectableArea className="min-w-0 flex-1" selectMode={sel.on} onOpen={() => { if (sel.on) sel.toggle(it.id); else onToggleOpen(); }}>
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500"><span>{prettyDate(date)}</span><span className="truncate">{label}</span></div>
          <p className="mt-1 break-words font-medium">{title}</p>
          <p className="muted text-xs">{sub}</p>
        </SelectableArea>
        {!sel.on && it.kind === 'chat' && <div className="mt-1.5 shrink-0"><AskAloudButton id={`chatlist:${it.c.id}`} question={it.c.question} auto={false} lead={false} repeat /></div>}
        {!sel.on && <OpenToggle open={open} onToggle={onToggleOpen} label="this chat" />}
        {!sel.on && <TrashButton onClick={onDelete} label="Delete this chat" className="-mr-2 -mt-2" />}
      </summary>
      <div className="space-y-2 border-t border-slate-200 p-4 dark:border-slate-800">
        {it.kind === 'chat' ? (
          <>
            <AskAloudButton id={`chat:${it.c.id}`} question={it.c.question} auto={false} repeat />
            {it.c.messages.map((m, i) => (
              <p key={i} className="text-sm"><b className={m.role === 'user' ? 'text-blue-600 dark:text-blue-300' : 'text-slate-500'}>{m.role === 'user' ? 'You' : 'Partner'}:</b> {m.text}</p>
            ))}
            {it.c.feedback && <FeedbackCard session={it.c} />}
          </>
        ) : (
          <>
            {it.p.turns.filter((t) => !t.nudge).map((t, i) => (
              <p key={i} className="text-sm"><b className={t.role === 'user' ? 'text-blue-600 dark:text-blue-300' : 'text-slate-500'}>{t.role === 'user' ? 'You' : t.speaker || 'Partner'}:</b> {t.text}</p>
            ))}
            {it.p.feedback?.nextTimeTry && <p className="text-sm">👉 <b>Next time:</b> {it.p.feedback.nextTimeTry}</p>}
          </>
        )}
      </div>
    </details>
  );
}

function EntryRow({ e, open, onToggle, sel, onDelete }: { e: Entry; open: boolean; onToggle: () => void; sel: Selection; onDelete: () => void }) {
  return (
    <div className="card flex !p-0" data-session={e.id} data-testid="history-card">
      {sel.on && <div className="pl-4 pt-4"><SelectBox checked={sel.ids.has(e.id)} onChange={() => sel.toggle(e.id)} label={`Select ${e.question}`} /></div>}
      <div className="min-w-0 flex-1">
      <div className="flex items-start">
      <SelectableArea onOpen={onToggle} selectMode={sel.on} className="min-w-0 flex-1 p-4 text-left">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span>{prettyDate(e.date)}</span>
          <span className="flex items-center gap-2">
            {e.fluency && <span className="chip bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{e.fluency.wpm} wpm</span>}
            {e.builder && <span className="chip bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200">🧩 Builder</span>}
            {e.retry && <span className="chip bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">Retry {e.retry.score}</span>}
            {e.topicName}
          </span>
        </div>
        <p className="mt-1 font-medium text-slate-900 dark:text-white">{e.question}</p>
        <p className="mt-1 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">{e.answer || (e.builder ? 'Model answer built. Not tried yet.' : '')}</p>
      </SelectableArea>
      {!sel.on && <div className="flex shrink-0 items-center"><AskAloudButton id={`hist-answer:${e.id}`} question={e.question} auto={false} lead={false} repeat /><CopyButton text={e.question} /><OpenToggle open={open} onToggle={onToggle} label="this answer" /></div>}
      </div>
      {open && !sel.on && (
        <div className="border-t border-slate-200 p-3 dark:border-slate-800 sm:p-4">
          <EntryDetail e={e} />
        </div>
      )}
      </div>
      {!sel.on && <div className="pr-2 pt-2"><TrashButton onClick={onDelete} label="Delete this answer" /></div>}
    </div>
  );
}

/** One answer in full: fluency, pronunciation, upgrade / model answer, shadowing and the retry. */
function EntryDetail({ e, showRecordings = true }: { e: Entry; showRecordings?: boolean }) {
  const { addPhrases, state, update } = useStore();
  const removeBuilt = async () => {
    if (!(await askConfirm({ title: 'Delete this version permanently?', body: "This can't be undone.", confirmLabel: 'Delete', danger: true }))) return;
    update((s) => ({ ...s, entries: s.entries.filter((x) => x.id !== e.id) }));
  };
  return (
        <>
          {e.builder && (
            <div className="mb-2 flex justify-end">
              <button className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40" onClick={removeBuilt} aria-label="Delete this model answer" title="Delete this version" data-testid="builder-delete"><Icon name="trash" className="h-4 w-4" /></button>
            </div>
          )}
          {showRecordings && <div className="mb-4"><RecordingList recs={state.recordings.filter((r) => r.answerId === e.id)} /></div>}
          {e.fluency && <div className="mb-4"><FluencyCard stats={e.fluency} title="📈 Fluency (your answer)" /></div>}
          {e.pronunciation && <div className="mb-4"><PronunciationCard clips={[]} transcript={e.answer} result={e.pronunciation} /></div>}
          {e.builder && e.upgrade ? <BuilderResult entry={e} onSave={(items) => addPhrases(items, e.question, 'builder')} /> : e.upgrade ? <UpgradeResult entry={e} /> : <p className="muted">No upgrade for this answer.</p>}
          {e.upgrade && <div className="mt-4"><ShadowCard text={e.upgrade.natural} phrases={e.upgrade.phrases.map((p) => p.phrase)} /></div>}
          {e.retry && (
            <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
              <p className="font-semibold">{e.builder ? 'Say it your way' : 'Say it again'}: {e.retry.score}/100</p>
              <p className="mt-1 text-slate-600 dark:text-slate-300">“{e.retry.attempt}”</p>
              {e.retry.tip && <p className="mt-1">💡 {e.retry.tip}</p>}
              {e.retry.pronunciation && <div className="mt-2"><PronunciationCard clips={[]} transcript={e.retry.attempt} result={e.retry.pronunciation} title="🗣️ Pronunciation (your try)" /></div>}
            </div>
          )}
        </>
  );
}

const fluencyLine = (e: Entry) => [e.fluency ? `${e.fluency.wpm} wpm` : '', e.fluency ? `${e.fluency.fillers} fillers` : '', e.pronunciation ? `pron. ${e.pronunciation.score}` : '', e.retry ? `retry ${e.retry.score}` : ''].filter(Boolean).join(' · ');

/** A daily question with his answer(s) and the suggested answer versions. */
function DailyRow({ q, answers, open, onToggle, sel, onDelete }: { q: DailyQuestion; answers: Entry[]; open: boolean; onToggle: () => void; sel: Selection; onDelete: () => void }) {
  const { state } = useStore();
  const ids = new Set(answers.map((e) => e.id));
  const recordings = state.recordings.filter((r) => r.answerId && ids.has(r.answerId));
  const versions = q.suggestions || [];
  const last = answers[answers.length - 1];
  const reused = last ? reusedPhrases(versions, last.answer) : [];
  return (
    <div className="card !p-0" data-daily={q.id} data-session={q.id} data-testid="history-card">
      <div className="flex">
      {sel.on && <div className="pl-4 pt-4"><SelectBox checked={sel.ids.has(q.id)} onChange={() => sel.toggle(q.id)} label={`Select ${q.question}`} /></div>}
      <SelectableArea onOpen={onToggle} selectMode={sel.on} className="min-w-0 flex-1 p-4 text-left">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>{prettyDate(q.date)}</span>
          <span className="flex flex-wrap items-center gap-1.5">
            {answers.length > 0 && <span className="chip bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">🎙️ {answers.length > 1 ? `${answers.length} answers` : 'Answered'}</span>}
            {versions.length > 0 && <span className="chip bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">💡 {versions.length} suggested</span>}
            {recordings.length > 0 && <span className="chip bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-200">🎧 {recordings.length}{recordings.some((r) => r.starred) ? ' ⭐' : ''}</span>}
            <span>{q.topicName}</span>
          </span>
        </div>
        <p className="mt-1 font-medium text-slate-900 dark:text-white">{q.question}</p>
        <p className="mt-1 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">{last ? `You: ${last.answer}` : `Suggested: ${versions[versions.length - 1]?.answer || ''}`}</p>
        {last && fluencyLine(last) && <p className="mt-1 text-xs text-slate-400">{fluencyLine(last)}</p>}
      </SelectableArea>
      {!sel.on && <div className="flex shrink-0 items-center pt-2"><AskAloudButton id={`hist-daily:${q.id}`} question={q.question} auto={false} lead={false} repeat /><CopyButton text={q.question} /></div>}
      {!sel.on && <OpenToggle open={open} onToggle={onToggle} label="this day" />}
      {!sel.on && <div className="pr-2 pt-2"><TrashButton onClick={onDelete} label="Delete this day" /></div>}
      </div>
      {open && !sel.on && (
        <div className="space-y-4 border-t border-slate-200 p-3 dark:border-slate-800 sm:p-4">
          <AskAloudButton id={`history:${q.id}`} question={q.question} auto={false} repeat />
          <div>
            <h3 className="mb-2 text-sm font-semibold">🎙️ Your answer{answers.length > 1 ? 's' : ''}</h3>
            {answers.length ? answers.map((e, i) => (
              <div key={e.id} className="mb-3 space-y-3">
                <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
                  {answers.length > 1 && <p className="mb-1 text-xs font-semibold text-slate-500">Answer {i + 1}{e.replay ? ' · 🔁 replay' : ''}{e.replay?.compare ? ` · ${e.replay.compare.score.old}→${e.replay.compare.score.new}/10` : ''}</p>}
                  <p className="text-slate-700 dark:text-slate-200">“{e.answer}”</p>
                  {fluencyLine(e) && <p className="mt-1 text-xs text-slate-500">{fluencyLine(e)}</p>}
                </div>
                <RecordingList recs={recordings.filter((r) => r.answerId === e.id)} />
                <details className="text-sm">
                  <summary className="cursor-pointer text-xs font-medium text-slate-500">Feedback, upgrade and retry</summary>
                  <div className="mt-3"><EntryDetail e={e} showRecordings={false} /></div>
                </details>
              </div>
            )) : <p className="muted text-sm">Not answered yet.</p>}
            <Link to={`/replay?q=${q.id}`} className="btn-soft !py-1.5 text-sm" data-testid="answer-again">🔁 Answer again</Link>
            {reused.length > 0 && (
              <p className="text-xs text-slate-500">💡 Suggested phrases you used: {reused.filter((r) => r.used).map((r) => r.phrase).join(', ') || 'none yet'} ({reused.filter((r) => r.used).length}/{reused.length})</p>
            )}
          </div>
          {versions.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold">💡 Suggested answer{versions.length > 1 ? `s (${versions.length} versions)` : ''}</h3>
              <SuggestedAnswer q={q} autoStart={false} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
