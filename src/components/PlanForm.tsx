'use client';

import { Select, Slider, TextInput } from '@mantine/core';
import { useState } from 'react';
import { converter } from '@/prism/engine';
import { money, percent, plain, quantity, shortName, signed, signedMoney } from '@/prism/format';
import { planAdd, planNew, planReduce } from '@/prism/plan';
import type { PlanView } from '@/prism/spec';
import type { Snapshot } from '@/prism/types';

type Field = { label: string; value: number; min: number; max: number; step: number; text: string; hint: string; set: (v: number) => void };

function Control({ label, value, min, max, step, text, hint, set }: Field) {
  return (
    <div>
      <div className="field-row"><span>{label}</span><strong>{text}</strong></div>
      <Slider value={value} min={min} max={max} step={step} onChange={set} thumbLabel={label} />
      <p className="muted small" style={{ marginTop: 10 }}>{hint}</p>
    </div>
  );
}
function Figures({ items }: { items: { label: string; value: string; tone?: string }[] }) {
  return <div className="kpis">{items.map((k) => <div key={k.label}><span className="muted small">{k.label}</span><b className={k.tone}>{k.value}</b></div>)}</div>;
}
function Effects({ heads, rows }: { heads: [string, string, string]; rows: [string, string, string][] }) {
  return (
    <table className="table">
      <thead><tr>{heads.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map(([label, before, after]) => <tr key={label}><th scope="row">{label}</th><td className="muted">{before}</td><td><strong>{after}</strong></td></tr>)}</tbody>
    </table>
  );
}

const away = (price: number, now: number) =>
  Math.abs(price / now - 1) < 0.0005 ? 'At the current price' : `${percent(Math.abs(price / now - 1) * 100)} ${price < now ? 'below' : 'above'} the current price of ${plain(now, 2)}`;
/** 30% either side of today's price, stretched to include a saved target. */
const priceRange = (now: number, target: number) => ({ min: Math.floor(Math.min(now * 0.7, target)), max: Math.ceil(Math.max(now * 1.3, target)), step: 0.01 });

export function PlanForm({ plan, snap }: { plan: PlanView; snap: Snapshot }) {
  const held = snap.positions.find((p) => p.ticker === plan.ticker);
  const [amount, setAmount] = useState(plan.amount ?? (plan.action === 'new' ? 4000 : 3000));
  const [price, setPrice] = useState(plan.price ?? (held ? Math.round(held.price * 100) / 100 : 100));
  const [part, setPart] = useState(Math.min(100, Math.max(1, plan.percent ?? 25)));
  const [into, setInto] = useState(plan.into ?? snap.positions.find((p) => p.ticker !== plan.ticker)?.ticker ?? 'CASH');
  const [name, setName] = useState(plan.ticker ?? '');
  const [stop, setStop] = useState(Math.round((plan.price ?? 100) * 0.9));
  const [goal, setGoal] = useState(Math.round((plan.price ?? 100) * 1.25));
  const aud = converter(snap, 'AUD');
  const inAud = (usd: number) => (aud.currency === 'AUD' ? `About ${money(aud.of(usd), 'AUD')}` : '');
  const amountField: Field = { label: 'Amount to invest', value: amount, min: 100, max: Math.max(20_000, Math.ceil(amount / 1000) * 1000), step: 100, text: money(amount, 'USD'), hint: inAud(amount), set: setAmount };

  if (plan.action === 'new') {
    const r = planNew(price, stop, goal, amount), top = Math.max(300, Math.ceil(Math.max(price, goal) * 1.5));
    return (
      <div className="form">
        <div>
          <TextInput label="Ticker" placeholder="For example, ADBE" maxLength={8} value={name} onChange={(e) => setName(e.currentTarget.value.toUpperCase())} />
          <Control label="Entry price" value={price} min={1} max={top} step={0.5} text={plain(price, 2)} hint="What you would pay" set={setPrice} />
          <Control label="Stop price" value={stop} min={1} max={top} step={0.5} text={plain(stop, 2)} hint="Where you would sell to limit a loss" set={setStop} />
          <Control label="Target price" value={goal} min={1} max={top} step={0.5} text={plain(goal, 2)} hint="Where you would take the profit" set={setGoal} />
          <Control {...amountField} hint={`${quantity(r.shares)} shares. ${inAud(amount)}`} />
        </div>
        <div>
          <Figures items={[{ label: 'Reward for each $1 of risk', value: r.problem ? '–' : plain(r.ratio, 2), tone: r.problem ? '' : r.ratio >= 2 ? 'gain' : r.ratio < 1 ? 'loss' : '' }]} />
          {r.problem ? <p className="warn">{r.problem}</p> : (
            <>
              <Effects heads={['Outcome', 'Per share', 'In total']} rows={[['If it reaches the target', signed(r.reward, 2), signed(r.reward * r.shares)], ['If it falls to the stop', signed(-r.risk, 2), signed(-r.risk * r.shares)]]} />
              {r.ratio < 1 && <p className="warn">You would be risking more than you stand to gain.</p>}
            </>
          )}
        </div>
      </div>
    );
  }
  if (!held) return null;

  if (plan.action === 'add') {
    const r = planAdd(snap, held.ticker, amount, price);
    return (
      <div className="form">
        <div>
          <Control {...amountField} />
          <Control label="Buy price" value={price} {...priceRange(held.price, plan.price ?? held.price)} text={plain(price, 2)} hint={away(price, held.price)} set={setPrice} />
        </div>
        <div>
          <Figures items={[{ label: 'Shares to buy', value: quantity(r.bought) }, { label: 'New average cost', value: plain(r.average, 2) }]} />
          <Effects heads={['Effect', 'Now', 'After']} rows={[
            ['Shares held', quantity(held.shares), quantity(r.shares)], ['Average cost', plain(held.avg_cost, 2), plain(r.average, 2)], ['Share of portfolio', percent(held.weight_pct), percent(r.weight)],
            ...(r.payment ? [['Each dividend payment', plain(r.payment * held.shares, 2), plain(r.payment * r.shares, 2)] as [string, string, string]] : []),
          ]} />
        </div>
      </div>
    );
  }

  const r = planReduce(snap, held.ticker, part, price, into), t = r.target;
  return (
    <div className="form">
      <div>
        <Control label="Portion to sell" value={part} min={1} max={100} step={1} text={`${part}%`} hint={`${quantity(r.sold)} of ${quantity(held.shares)} shares`} set={setPart} />
        <Control label="Sale price" value={price} {...priceRange(held.price, plan.price ?? held.price)} text={plain(price, 2)} hint={away(price, held.price)} set={setPrice} />
        <Select label="Put the proceeds into" value={into} onChange={(v) => v && setInto(v)} data={[...snap.positions.filter((p) => p.ticker !== held.ticker).map((p) => ({ value: p.ticker, label: `${shortName(p.name)} (${p.ticker}) at ${plain(p.price, 2)}` })), { value: 'CASH', label: 'Keep it as cash' }]} />
      </div>
      <div>
        <Figures items={[{ label: 'Cash released', value: money(r.cash, 'USD') }, { label: r.profit < 0 ? 'Loss taken' : 'Profit taken', value: signedMoney(r.profit, 'USD'), tone: r.profit < 0 ? 'loss' : 'gain' }]} />
        <Effects heads={['Effect', 'Now', 'After']} rows={[
          [`${held.ticker} shares`, quantity(held.shares), quantity(r.left)], [`${held.ticker} share of portfolio`, percent(held.weight_pct), percent(r.weight)],
          ...(r.payment ? [[`Each ${held.ticker} dividend`, plain(r.payment * held.shares, 2), plain(r.payment * r.left, 2)] as [string, string, string]] : []),
          ...(t ? ([[`${t.position.ticker} shares`, quantity(t.position.shares), quantity(t.shares)], [`${t.position.ticker} average cost`, plain(t.position.avg_cost, 2), plain(t.average, 2)], [`${t.position.ticker} share of portfolio`, percent(t.position.weight_pct), percent(t.weight)], ...(t.payment ? [[`Each ${t.position.ticker} dividend`, plain(t.payment * t.position.shares, 2), plain(t.payment * t.shares, 2)]] : [])] as [string, string, string][]) : []),
        ]} />
      </div>
    </div>
  );
}
