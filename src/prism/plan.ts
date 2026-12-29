import type { Snapshot } from './types.ts';

const dividendFor = (snap: Snapshot, ticker: string) => snap.dividends.find((d) => d.ticker === ticker)?.per_share ?? 0;
const total = (snap: Snapshot) => snap.positions.reduce((s, p) => s + p.value, 0);

export function planAdd(snap: Snapshot, ticker: string, amount: number, price: number) {
  const p = snap.positions.find((x) => x.ticker === ticker)!;
  const bought = price > 0 ? amount / price : 0, shares = p.shares + bought;
  return {
    bought, shares, average: (p.cost + amount) / shares,
    weight: ((shares * p.price) / (total(snap) + bought * p.price)) * 100,
    payment: dividendFor(snap, ticker), position: p,
  };
}

export function planReduce(snap: Snapshot, ticker: string, percent: number, price: number, into: string | null) {
  const p = snap.positions.find((x) => x.ticker === ticker)!, target = snap.positions.find((x) => x.ticker === into) ?? null;
  const sold = (p.shares * percent) / 100, cash = sold * price, left = p.shares - sold;
  const portfolio = total(snap) - sold * p.price + (target ? cash : 0);
  const bought = target ? cash / target.price : 0;
  return {
    sold, cash, left, profit: sold * (price - p.avg_cost), position: p, payment: dividendFor(snap, ticker),
    weight: portfolio > 0 ? ((left * p.price) / portfolio) * 100 : 0,
    target: target && {
      position: target, bought, shares: target.shares + bought, average: (target.cost + cash) / (target.shares + bought),
      weight: (((target.shares + bought) * target.price) / portfolio) * 100, payment: dividendFor(snap, target.ticker),
    },
  };
}

export function planNew(entry: number, stop: number, goal: number, amount: number) {
  const shares = entry > 0 ? amount / entry : 0, risk = entry - stop, reward = goal - entry;
  const problem = risk <= 0 ? 'The stop price needs to be below the entry price.' : reward <= 0 ? 'The target price needs to be above the entry price.' : '';
  return { shares, risk, reward, ratio: problem ? 0 : reward / risk, problem };
}
