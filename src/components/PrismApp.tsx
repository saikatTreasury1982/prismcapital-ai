'use client';

import { ActionIcon, Button, Card, SegmentedControl, useComputedColorScheme, useMantineColorScheme } from '@mantine/core';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AskBar } from './AskBar';
import { Brand } from './Brand';
import { ChartView } from './Charts';
import { DataTable } from './DataTable';
import { Home, type SavedView } from './Home';
import { PlanForm } from './PlanForm';
import { GROUP_LABEL, START, TOPICS, evaluate, topicOf, type Reply, type Topic } from '@/prism/engine';
import { percent, plain, shortName } from '@/prism/format';
import { readSimply } from '@/prism/rules';
import { dataView, normalise, planView, type PlanView, type Spec } from '@/prism/spec';
import type { Snapshot } from '@/prism/types';

type Message = { me?: boolean; text: string };
/** One step of the way you came: the view, its conversation, and where you were on it. The first step is always the home page. */
type Place = { spec: Spec | null; messages: Message[]; y: number; page: number };
const HOME: Place = { spec: null, messages: [], y: 0, page: 1 };
const sameView = (a: Spec | null, b: Spec | null) => JSON.stringify(a) === JSON.stringify(b);
const SAVED = 'prism-saved-views', LAST = 'prism-last-views';

/** Saved views live in this browser for now. A blocked or full store never breaks the app. */
const store = {
  read<T>(key: string, empty: T): T { try { return JSON.parse(localStorage.getItem(key) ?? '') as T; } catch { return empty; } },
  write(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* not kept */ } },
};

function planWords(plan: PlanView, snap: Snapshot): { say: string; replies: Reply[] } {
  const p = snap.positions.find((x) => x.ticker === plan.ticker), again = { label: 'Choose another stock', to: planView() };
  if (plan.action === 'choose') {
    return { say: 'Which stock are you thinking about?', replies: [...snap.positions.map((x) => ({ label: shortName(x.name), to: planView({ ...plan, action: 'add', ticker: x.ticker }) })), { label: 'A new stock', to: planView({ action: 'new' }) }] };
  }
  if (plan.action === 'new' || !p) return { say: 'Here is a form for a new stock. It asks for a stop and a target, so you can weigh the risk against the reward.', replies: [again] };
  return plan.action === 'add'
    ? { say: `Here is a plan to add to ${shortName(p.name)}. Move the sliders and the result updates as you go.`, replies: [{ label: 'Reduce instead', to: planView({ action: 'reduce', ticker: p.ticker }) }, { label: `How is ${p.ticker} doing?`, to: { kind: 'stock', ticker: p.ticker, currency: 'USD' } }, again] }
    : { say: `Here is a plan to reduce ${shortName(p.name)}. Choose where the proceeds go and move the sliders to try other amounts.`, replies: [{ label: 'Add instead', to: planView({ action: 'add', ticker: p.ticker }) }, { label: `How is ${p.ticker} doing?`, to: { kind: 'stock', ticker: p.ticker, currency: 'USD' } }, again] };
}
const planTitle = (plan: PlanView, snap: Snapshot) => {
  const p = snap.positions.find((x) => x.ticker === plan.ticker);
  if (plan.action === 'choose') return 'Plan a trade';
  return plan.action === 'new' || !p ? 'Plan a new stock' : `${plan.action === 'add' ? 'Add to' : 'Reduce'} ${shortName(p.name)}`;
};
const titleOf = (spec: Spec, snap: Snapshot) => (spec.kind === 'plan' ? planTitle(spec, snap) : evaluate(spec, snap).title);
const speak = (spec: Spec, snap: Snapshot) => (spec.kind === 'plan' ? [planWords(spec, snap).say] : ((d) => [d.say, ...(d.ask ? [d.ask] : [])])(evaluate(spec, snap)));

export function PrismApp({ canSignOut }: { canSignOut: boolean }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [problem, setProblem] = useState('');
  const [{ places, at }, setTrail] = useState({ places: [HOME], at: 0 });
  const { spec, messages, page, y } = places[at];
  const [visit] = useState(() => Math.random()); // tells this visit's steps from those left by an earlier one
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<SavedView[]>([]);
  const turn = useRef(0);

  const known = useMemo(() => ({
    tickers: new Set(snap ? [...snap.positions, ...snap.trades, ...snap.dividends].map((x) => x.ticker) : []),
    held: new Set(snap?.positions.map((p) => p.ticker) ?? []),
    thisYear: Number(snap?.today.slice(0, 4) ?? 0),
  }), [snap]);

  const load = useCallback(async () => {
    setProblem('');
    try {
      const response = await fetch('/api/snapshot', { cache: 'no-store' });
      if (response.status === 401) return window.location.assign('/login');
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setSnap(body);
    } catch (error) {
      setProblem(error instanceof Error && error.message ? error.message : 'Your data could not be loaded.');
    }
  }, []);
  useEffect(() => {
    void load();
    setSaved(store.read<SavedView[]>(SAVED, []));
  }, [load]);

  // The Back button, the browser's own and a phone's back swipe all arrive here
  useEffect(() => {
    window.history.scrollRestoration = 'manual';
    const onBack = (event: PopStateEvent) => {
      const to = event.state?.visit === visit ? Number(event.state.at) : 0, left = window.scrollY;
      turn.current += 1;
      setBusy(false);
      setTrail((t) => (to === t.at ? t : { places: t.places.map((p, i) => (i === t.at ? { ...p, y: left } : p)), at: t.places[to] ? to : 0 }));
    };
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, [visit]);
  useLayoutEffect(() => { window.scrollTo({ top: y }); }, [at, y]); // a new step starts at the top; going back returns to where you were

  if (!snap) {
    return (
      <Frame>
        {problem ? (
          <Card><div className="stack"><h1>Your data could not be loaded</h1><p>{problem}</p><div><Button onClick={load}>Try again</Button></div></div></Card>
        ) : <div className="tiles" aria-label="Loading your portfolio">{[1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="wait" style={{ height: 152 }} />)}</div>}
      </Frame>
    );
  }

  const toTop = () => window.scrollTo({ top: 0 });
  /** Changes the step you are on. */
  const change = (part: Partial<Place>) => setTrail((t) => ({ ...t, places: t.places.map((p, i) => (i === t.at ? { ...p, ...part } : p)) }));
  const say = (...texts: string[]) => setTrail((t) => ({ ...t, places: t.places.map((p, i) => (i === t.at ? { ...p, messages: [...p.messages, ...texts.map((text) => ({ text }))].slice(-40) } : p)) }));
  /** Adds a step that Back can undo. */
  const step = (to: Spec, talk: Message[], leaving: Partial<Place> = {}) => {
    const left = window.scrollY;
    window.history.pushState({ visit, at: at + 1 }, '');
    setTrail((t) => ({ places: [...t.places.slice(0, t.at), { ...t.places[t.at], y: left, ...leaving }, { spec: to, messages: talk, y: 0, page: 1 }], at: t.at + 1 }));
  };
  const go = (to: Spec, said?: string, extra?: string, stay = false) => {
    turn.current += 1;
    setBusy(false);
    const talk: Message[] = [...messages, ...(said ? [{ me: true, text: said }] : []), ...(extra ? [{ text: extra }] : []), ...speak(to, snap).map((text) => ({ text }))].slice(-40);
    if (stay || sameView(to, spec)) { change({ spec: to, messages: talk, page: 1 }); toTop(); } else step(to, talk);
    const topic = topicOf(to);
    if (to.kind === 'view') store.write(LAST, { ...store.read(LAST, {}), [topic]: to });
  };
  const open = (topic: Exclude<Topic, 'x'>) => {
    const last = topic === 'plan' ? null : normalise(store.read<Record<string, unknown>>(LAST, {})[topic], known);
    const same = !last || topicOf(last) !== topic || JSON.stringify(last) === JSON.stringify(START[topic]);
    go(same ? START[topic] : last, undefined, same ? undefined : 'I have opened this the way you left it.');
  };
  const leave = () => { turn.current += 1; setBusy(false); setTrail({ places: [HOME], at: 0 }); window.history.go(-at); };

  const ask = async (question: string) => {
    const mine = ++turn.current, current = spec, before = messages, asked: Message[] = [...messages, { me: true, text: question }];
    setBusy(true);
    if (current) change({ messages: asked }); else step(START.pf, asked);
    let found: Spec | null = null, reached = false, down = false;
    try {
      const response = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, current }) });
      if (response.status === 401) return window.location.assign('/login');
      if (response.ok) { reached = true; found = normalise((await response.json()).spec, known); }
      else down = response.status !== 501;
    } catch { down = true; }
    if (mine !== turn.current) return; // you moved on while it was thinking
    if (!reached) found = normalise(readSimply(question, current, snap), known);
    setBusy(false);
    const notes = down ? ['I could not reach the AI, so I matched your words to the nearest view.'] : [];
    if (!found) {
      say(...(down ? ['I could not reach the AI just now.'] : []), 'I could not match that to your portfolio data. I can show holdings, closed trades, dividends, deposits and withdrawals, or plan a trade. For example: “profit by year”, “dividends from PM” or “my 5 worst trades”.');
      setTimeout(() => document.querySelector('.chat')?.scrollIntoView({ block: 'nearest' }), 50); // on a phone the conversation is below the view
      return;
    }
    const talk = [...asked, ...[...notes, ...speak(found, snap)].map((text) => ({ text }))].slice(-40);
    if (current && !sameView(found, current)) step(found, talk, { messages: before }); else { change({ spec: found, messages: talk, page: 1 }); toTop(); }
    if (found.kind === 'view') store.write(LAST, { ...store.read(LAST, {}), [topicOf(found)]: found });
  };

  const keep = (views: SavedView[]) => { setSaved(views); store.write(SAVED, views); };
  const previous = at > 1 ? places[at - 1].spec : null;
  const updated = snap.positions.map((p) => p.updated_at).sort().at(-1);

  return (
    <Frame right={<>
      {spec && <Button onClick={leave}>All options</Button>}
      <SchemeButton />
      {!spec && canSignOut && <Button onClick={() => fetch('/api/logout', { method: 'POST' }).then(() => window.location.assign('/login'))}>Sign out</Button>}
    </>}>
      {!spec ? (
        <Home snap={snap} saved={saved} onOpen={open} onAsk={ask} onIdea={go} onForget={(id) => keep(saved.filter((v) => v.id !== id))}
          onSaved={(v) => { const ok = normalise(v.spec, known); if (ok) go(ok); else keep(saved.filter((x) => x.id !== v.id)); }} />
      ) : (
        <main className="work">
          <Chat topic={TOPICS[topicOf(spec)]} messages={messages} busy={busy} replies={busy ? [] : spec.kind === 'plan' ? planWords(spec, snap).replies : evaluate(spec, snap).replies} onReply={(r) => go(r.to, r.label)} onAsk={ask} />
          <Card className="show" component="section" aria-label="Display" aria-busy={busy}>
            {previous && !busy && <div><Button variant="light" title={`Back to ${titleOf(previous, snap)}`} onClick={() => window.history.back()}>← Back</Button></div>}
            {busy ? <><p className="muted">Preparing your view…</p><div className="wait" style={{ height: 34, width: '45%' }} /><div className="wait" style={{ height: 260 }} /></>
              : spec.kind === 'plan' ? <PlanPanel plan={spec} snap={snap} onOpen={(to, label) => go(to, label)} />
              : <ViewPanel spec={spec} snap={snap} page={page} onPage={(n) => change({ page: n })} onOpen={(to, said) => go(to, said)}
                  onChange={(to, said) => (said ? go(to, said, undefined, true) : change({ spec: to, page: 1 }))}
                  isSaved={saved.some((v) => sameView(normalise(v.spec, known), spec))}
                  onSave={(label) => { keep([...saved, { id: `${Date.now()}`, label, spec }]); say('Saved. You will find it on the first page, in this browser.'); }}
                  onUnsave={() => { keep(saved.filter((v) => !sameView(normalise(v.spec, known), spec))); say('Removed from your saved views.'); }} />}
          </Card>
        </main>
      )}
      <p className="muted small">
        {updated ? `Prices and holdings last updated ${new Date(`${updated.replace(' ', 'T')}Z`).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}. ` : ''}
        <button type="button" className="link" onClick={load}>Reload</button>{problem && ` ${problem}`}
      </p>
    </Frame>
  );
}

function Frame({ right, children }: { right?: React.ReactNode; children: React.ReactNode }) {
  return <div className="page"><div className="wrap"><header className="top"><Brand /><div className="tools">{right}</div></header>{children}</div></div>;
}

function SchemeButton() {
  const { setColorScheme } = useMantineColorScheme();
  const dark = useComputedColorScheme('light', { getInitialValueInEffect: true }) === 'dark';
  return (
    <ActionIcon variant="filled" size={36} aria-label={dark ? 'Switch to light' : 'Switch to dark'} onClick={() => setColorScheme(dark ? 'light' : 'dark')}>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M9 2.5 A6.5 6.5 0 0 1 9 15.5 Z" fill="currentColor" /></svg>
    </ActionIcon>
  );
}

function Chat({ topic, messages, busy, replies, onReply, onAsk }: { topic: string; messages: Message[]; busy: boolean; replies: Reply[]; onReply: (r: Reply) => void; onAsk: (q: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [messages, busy]);
  return (
    <Card className="chat" component="section" aria-label="Conversation" padding="md">
      <h2 className="accent" style={{ fontSize: 15 }}>{topic}</h2>
      <div className="msgs" ref={box} aria-live="polite">
        {messages.map((m, i) => <p key={i} className={m.me ? 'me' : undefined}>{m.text}</p>)}
        {busy && <p className="muted">Reading your question…</p>}
      </div>
      <div className="chips">{replies.map((r) => <Button key={r.label} variant="light" onClick={() => onReply(r)}>{r.label}</Button>)}</div>
      <AskBar label="Reply or ask something else" placeholder="Reply or ask…" button="Ask" disabled={busy} onAsk={onAsk} />
    </Card>
  );
}

function ViewPanel({ spec, snap, page, isSaved, onPage, onOpen, onChange, onSave, onUnsave }: {
  spec: Exclude<Spec, PlanView>; snap: Snapshot; page: number; isSaved: boolean; onPage: (page: number) => void;
  onOpen: (to: Spec, said: string) => void; onChange: (to: Spec, said?: string) => void; onSave: (label: string) => void; onUnsave: () => void;
}) {
  const view = useMemo(() => evaluate(spec, snap), [spec, snap]);
  const chart = view.chart && spec.kind !== 'stock' && spec.show === 'chart' ? view.chart : null;
  const onStock = (ticker: string) => onOpen({ kind: 'stock', ticker, currency: spec.currency }, `Tell me about ${ticker}`);
  const label = [view.title, spec.kind === 'view' && spec.measure !== 'yield' ? (spec.groupBy === 'each' ? '' : `by ${GROUP_LABEL[spec.groupBy].toLowerCase()}`) : '', spec.kind === 'view' && spec.year ? String(spec.year) : '', spec.currency === 'AUD' && !(spec.kind === 'view' && spec.source === 'funding') ? 'in AUD' : '', spec.kind !== 'stock' && view.chart && spec.show === 'table' ? 'as a table' : ''].filter(Boolean).join(', ');
  const canConvert = !!snap.fx && !(spec.kind === 'view' && spec.source === 'funding');
  return (
    <>
      <div className="show-head">
        <div><h1>{view.title}</h1><p className="muted small">{view.sub}</p></div>
        <Button variant={isSaved ? 'light' : 'filled'} onClick={() => (isSaved ? onUnsave() : onSave(label))}>{isSaved ? 'Remove from saved' : 'Save this view'}</Button>
      </div>
      {view.kpis.length > 0 && <div className="kpis">{view.kpis.map((k) => <div key={k.label}><span className="muted small">{k.label}</span><b className={k.tone}>{k.value}</b></div>)}</div>}
      <div className="switches">
        <div className="group-by">
          {spec.kind === 'view' && view.groups && view.groups.length > 1 && (
            <SegmentedControl aria-label="Group by" data={view.groups} value={spec.groupBy}
              onChange={(g) => onChange(dataView(spec.source, { ...spec, groupBy: g, sort: undefined, limit: null, show: g === 'each' ? 'table' : 'chart' }), g === 'each' ? 'Show transactions' : `By ${GROUP_LABEL[g].toLowerCase()}`)} />
          )}
        </div>
        <div className="chips">
          {canConvert && <SegmentedControl aria-label="Currency" data={['USD', 'AUD']} value={spec.currency} onChange={(c) => onChange({ ...spec, currency: c as 'USD' | 'AUD' })} />}
          {view.chart && spec.kind !== 'stock' && <SegmentedControl aria-label="Show as" data={[{ value: 'chart', label: 'Chart' }, { value: 'table', label: 'Table' }]} value={spec.show} onChange={(s) => onChange({ ...spec, show: s as 'chart' | 'table' })} />}
        </div>
      </div>
      {chart ? <ChartView key={JSON.stringify(spec)} chart={chart} title={view.title} onStock={onStock} /> : view.rows.length > 0 && <DataTable key={JSON.stringify(spec)} columns={view.columns} rows={view.rows} page={page} onPage={onPage} onStock={onStock} />}
      {view.note && (chart || !view.note.startsWith('Showing')) && <p className="muted small">{view.note}</p>}
    </>
  );
}

function PlanPanel({ plan, snap, onOpen }: { plan: PlanView; snap: Snapshot; onOpen: (to: Spec, said: string) => void }) {
  if (plan.action !== 'choose') {
    const p = snap.positions.find((x) => x.ticker === plan.ticker);
    return (
      <>
        <div><h1>{planTitle(plan, snap)}</h1><p className="muted small">{p && plan.action !== 'new' ? `${p.ticker}, current price ${plain(p.price, 2)}, US dollars` : 'US dollars'}</p></div>
        <PlanForm key={JSON.stringify(plan)} plan={plan} snap={snap} />
        <p className="muted small">This is a calculator, not advice. Nothing is traded or saved. To keep a plan, enter it in the desktop app.</p>
      </>
    );
  }
  return (
    <>
      <div><h1>Plan a trade</h1><p className="muted">Choose a stock in the conversation and the form will be prepared here.</p></div>
      <h2>Plans you have saved</h2>
      {snap.plans.length === 0 && <p className="muted">None yet. Plans saved in the desktop app appear here.</p>}
      <div className="stack" style={{ gap: 20 }}>
        {snap.plans.map((s) => {
          const held = snap.positions.find((p) => p.ticker === s.ticker);
          const to = planView(s.action === 'Buy' ? { action: 'add', ticker: s.ticker, amount: Math.round(s.shares * s.target_price), price: s.target_price } : { action: 'reduce', ticker: s.ticker, percent: held ? Math.round((s.shares / held.shares) * 100) : null, price: s.target_price });
          return (
            <div key={s.plan_id} className="stack">
              <div className="field-row" style={{ margin: 0 }}><strong>{s.action} {s.ticker} at {plain(s.target_price, 2)}</strong><span>{percent(s.distance_pct)} away</span></div>
              <div className="trough"><div className="fill" style={{ left: 0, width: `${Math.max(2, 100 - s.distance_pct)}%`, borderRadius: 999 }} /></div>
              {s.notes && <p className="muted small">{s.notes}</p>}
              {held && <div><Button onClick={() => onOpen(to, `Open my ${s.ticker} plan`)}>Open this plan</Button></div>}
            </div>
          );
        })}
      </div>
    </>
  );
}
