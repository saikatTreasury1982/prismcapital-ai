'use client';

import { Button } from '@mantine/core';
import { AskBar } from './AskBar';
import { START, TOPICS, evaluate, nextDividend, type Topic } from '@/prism/engine';
import { day, money, percent, shortName, signedMoney, signedPercent } from '@/prism/format';
import { dataView, type Spec } from '@/prism/spec';
import type { Snapshot } from '@/prism/types';

export type SavedView = { id: string; label: string; spec: Spec };
type Mark = { size: number; height: number; colour: string };

const MAIN = 'var(--tw-primary)';
const columns = (values: number[]): Mark[] => {
  const top = Math.max(1, ...values.map(Math.abs));
  return values.map((v) => ({ size: 1, height: Math.max(8, (Math.abs(v) / top) * 100), colour: v < 0 ? 'var(--pr-loss)' : MAIN }));
};
const strip = (parts: [number, string][]): Mark[] => parts.filter(([size]) => size > 0).map(([size, colour]) => ({ size, height: 36, colour }));
const shade = (i: number) => `color-mix(in srgb, ${MAIN} ${Math.max(20, 100 - i * 15)}%, var(--tw-surface))`;

/** The bars on a tile come from the same view the tile opens. */
function lastBars(spec: Spec, snap: Snapshot, count: number): number[] {
  if (spec.kind === 'plan') return [];
  const chart = evaluate(spec, snap).chart;
  return chart?.items.slice(-count).map((i) => i.value) ?? [];
}

export function Home({ snap, saved, onOpen, onAsk, onIdea, onSaved, onForget }: {
  snap: Snapshot; saved: SavedView[]; onOpen: (topic: Exclude<Topic, 'x'>) => void; onAsk: (q: string) => void; onIdea: (spec: Spec, said: string) => void; onSaved: (view: SavedView) => void; onForget: (id: string) => void;
}) {
  const value = snap.positions.reduce((s, p) => s + p.value, 0), gain = snap.positions.reduce((s, p) => s + p.gain, 0);
  const net = snap.funding.reduce((s, m) => s + m.aud_signed, 0), year = snap.today.slice(0, 4);
  const received = snap.dividends.filter((d) => d.state === 'Received' && (d.pay_date || d.ex_date).startsWith(year)).reduce((s, d) => s + d.amount, 0);
  const next = nextDividend(snap), best = [...snap.positions].sort((a, b) => b.gain_pct - a.gain_pct)[0];
  const won = snap.trades.filter((t) => t.profit > 0).length, lost = snap.trades.filter((t) => t.profit < 0).length, profit = snap.trades.reduce((s, t) => s + t.profit, 0);
  const closest = [...snap.plans].sort((a, b) => a.distance_pct - b.distance_pct)[0];

  const tiles: { id: Exclude<Topic, 'x'>; big: string; note: string; marks: Mark[] }[] = [
    { id: 'pf', big: money(value, 'USD'), note: `Unrealised P&L: ${signedMoney(gain, 'USD')}`, marks: strip(snap.positions.map((p, i) => [p.value, shade(i)])) },
    { id: 'ca', big: money(net, 'AUD'), note: 'Net funding to date', marks: columns(lastBars(dataView('funding', { measure: 'net' }), snap, 12)) },
    { id: 'dv', big: money(received, 'USD'), note: `Received in ${year}.${next ? ` Next ex-date: ${day(next.ex_date).slice(0, -5)}, ${next.ticker}` : ''}`, marks: columns(lastBars(START.dv, snap, 12)) },
    { id: 'op', big: `${snap.positions.length} position${snap.positions.length === 1 ? '' : 's'}`, note: best ? `Best performer: ${best.ticker}, ${signedPercent(best.gain_pct)}` : 'No open positions', marks: columns([...snap.positions].sort((a, b) => b.gain_pct - a.gain_pct).map((p) => p.gain_pct)) },
    { id: 'cl', big: signedMoney(profit, 'USD'), note: `Realised P&L (gross).${won + lost ? ` Win rate: ${percent((won / (won + lost)) * 100)}` : ''}`, marks: strip([[won, 'var(--pr-gain)'], [lost, 'var(--pr-loss)']]) },
    { id: 'plan', big: snap.plans.length ? `${snap.plans.length} saved plan${snap.plans.length === 1 ? '' : 's'}` : 'Plan a trade', note: closest ? `${closest.ticker}: ${percent(closest.distance_pct)} from target ${closest.action === 'Buy' ? 'buy' : 'sale'} price` : 'Model a purchase, reduction or reallocation', marks: closest ? strip([[Math.max(0, 100 - closest.distance_pct), MAIN], [Math.min(100, closest.distance_pct), 'var(--tw-track)']]) : [] },
  ];

  const ideas: [string, Spec][] = [
    [`Dividends versus losses, ${year}`, { kind: 'cover', year: +year, show: 'chart', currency: 'USD' }],
    ['Top 10 trades', dataView('trades', { groupBy: 'each', sort: 'high', limit: 10 })],
    ['Portfolio value in AUD', dataView('holdings', { currency: 'AUD' })],
  ];

  return (
    <main className="stack" style={{ gap: 28 }}>
      <h1 style={{ fontSize: 32, lineHeight: 1.2, marginTop: 12 }}>Investment summary</h1>
      <div className="tiles">
        {tiles.map((t) => (
          <button type="button" key={t.id} className="tile" onClick={() => onOpen(t.id)}>
            <span className="tile-name">{TOPICS[t.id]}</span>
            <span className="tile-row">
              <span className="tile-big">{t.big}</span>
              <span className="mini" aria-hidden="true">{t.marks.map((m, i) => <span key={i} className="fill" style={{ '--c': m.colour, flex: `${m.size} 1 0`, height: `${m.height}%` } as React.CSSProperties} />)}</span>
            </span>
            <span className="muted small">{t.note}</span>
          </button>
        ))}
      </div>
      <section className="stack">
        <h2>Ask Prism</h2>
        <AskBar label="Ask a question about the portfolio" placeholder={best ? `e.g. ${shortName(best.name)} performance, or realised P&L by year` : 'e.g. realised P&L by year'} button="Ask" onAsk={onAsk} />
        <div className="chips">
          {ideas.map(([label, spec]) => <Button key={label} variant="light" onClick={() => onIdea(spec, label)}>{label}</Button>)}
        </div>
      </section>
      <section className="stack">
        <h2>Saved views</h2>
        {saved.length ? (
          <div className="chips">
            {saved.map((v) => (
              <Button.Group key={v.id}>
                <Button onClick={() => onSaved(v)}>{v.label}</Button>
                <Button px={12} aria-label={`Remove ${v.label}`} onClick={() => onForget(v.id)}>×</Button>
              </Button.Group>
            ))}
          </div>
        ) : <p className="muted">Saved views appear here and always show current figures.</p>}
      </section>
    </main>
  );
}
