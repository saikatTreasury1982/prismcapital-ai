/** Run with: npm test. Uses small invented figures, so it needs no database. */
import assert from 'node:assert/strict';
import { evaluate, START } from '../src/prism/engine.ts';
import { planAdd, planNew, planReduce } from '../src/prism/plan.ts';
import { readSimply } from '../src/prism/rules.ts';
import { GROUPS, MEASURES, dataView, normalise, type Source, type Spec } from '../src/prism/spec.ts';
import type { Snapshot } from '../src/prism/types.ts';

const position = (id: number, ticker: string, name: string, shares: number, avg_cost: number, price: number, days_held: number) => ({
  position_id: id, ticker, name, shares, avg_cost, price, cost: shares * avg_cost, value: shares * price, gain: shares * (price - avg_cost), gain_pct: (price / avg_cost - 1) * 100,
  weight_pct: (shares * price) / 20, opened_date: '2025-01-02', days_held, asset_class: 'Shares', asset_type: id === 1 ? 'Food' : 'Technology', strategy: 'Hold', currency: 'USD', updated_at: '2026-06-01 10:00:00',
});
const trade = (id: number, ticker: string, sold_date: string, days_held: number, profit: number) => ({
  trade_id: id, ticker, bought_date: '2025-01-02', sold_date, sold_year: +sold_date.slice(0, 4), days_held, quantity: 10, buy_price: 10, sale_price: 10 + profit / 10, cost: 100, proceeds: 100 + profit, profit, result: '',
});
const snap: Snapshot = {
  today: '2026-06-01',
  positions: [position(1, 'AAA', 'Alpha Foods', 10, 80, 100, 500), position(2, 'BBB', 'Beta Tech', 20, 60, 50, 90)],
  trades: [trade(1, 'CCC', '2025-03-01', 0, 50), trade(2, 'CCC', '2026-02-01', 30, -20), trade(3, 'AAA', '2026-05-01', 400, 70)],
  dividends: [
    { dividend_id: 1, position_id: 1, ticker: 'AAA', name: 'Alpha Foods', ex_date: '2025-12-20', pay_date: '2026-01-05', per_share: 1, shares: 10, amount: 10, state: 'Received', in_last_12_months: 1, still_held: 1, currency: 'USD' },
    { dividend_id: 2, position_id: 1, ticker: 'AAA', name: 'Alpha Foods', ex_date: '2026-07-01', pay_date: '2026-07-10', per_share: 1.2, shares: 10, amount: 12, state: 'Upcoming', in_last_12_months: 0, still_held: 1, currency: 'USD' },
  ],
  funding: [
    { movement_id: 1, move_date: '2025-01-01', direction: 'Deposit', aud_amount: 1000, aud_signed: 1000, usd_amount: 650, usd_signed: 650, usd_per_aud: 0.65, was_exchanged: 1, period_from: '', period_to: '' },
    { movement_id: 2, move_date: '2026-01-01', direction: 'Withdrawal', aud_amount: 200, aud_signed: -200, usd_amount: null, usd_signed: null, usd_per_aud: null, was_exchanged: 0, period_from: '', period_to: '' },
  ],
  plans: [], fx: { usdPerAud: 0.5, asOf: '2026-06-01', from: 'test' },
};
const known = { tickers: new Set(['AAA', 'BBB', 'CCC']), held: new Set(['AAA', 'BBB']), thisYear: 2026 };
const show = (s: Spec) => { assert(s.kind !== 'plan'); return evaluate(s, snap); };
const kpi = (s: Spec, label: string) => show(s).kpis.find((k) => k.label === label)?.value;

// Figures
assert.equal(kpi(START.pf, 'Value'), 'US$2,000');
assert.equal(kpi(START.pf, 'Unrealised P&L'), 'US$0');
assert.equal(kpi(dataView('holdings', { currency: 'AUD' }), 'Value'), 'A$4,000');
assert.equal(kpi(START.cl, 'Realised P&L (gross)'), '+US$100');
assert.equal(kpi(dataView('trades', { year: 2026 }), 'Realised P&L (gross)'), '+US$50');
assert.equal(kpi(START.cl, 'Win rate'), '66.7%');
assert.equal(kpi(START.dv, '2026 to date'), 'US$10'); // counted when paid, not on the ex-dividend date
assert.equal(kpi(START.ca, 'Net funding'), 'A$800');
assert.equal(kpi(START.ca, 'Net converted to USD'), 'US$650'); // AUD that was never exchanged is left out
assert.equal(kpi(dataView('funding', { measure: 'rate' }), 'Weighted average'), '0.6500');
assert.equal(kpi({ kind: 'cover', year: 2026, show: 'chart', currency: 'USD' }, 'Shortfall'), 'US$10');

// Every combination draws, with no broken text
let views = 0;
for (const source of Object.keys(MEASURES) as Source[]) for (const measure of MEASURES[source]) for (const groupBy of GROUPS[source]) for (const year of [0, 2025, 1999, 2031]) for (const ticker of ['', 'AAA', 'CCC']) for (const state of ['received', 'due', 'all']) for (const sort of ['high', 'low', 'time']) for (const limit of [0, 1]) for (const currency of ['USD', 'AUD']) {
  const spec = normalise({ kind: 'view', source, measure, groupBy, year, ticker, state, sort, limit, show: 'chart', currency }, known);
  assert(spec);
  assert.doesNotMatch(JSON.stringify(show(spec)), /NaN|undefined|Infinity/);
  assert.doesNotMatch(JSON.stringify(show(spec)), /\b(I|[Yy]ou|[Yy]our|my)\b/, 'The app states facts and does not chat');
  views += 1;
}

// Nothing unchecked gets through
assert.equal(normalise({ kind: 'view', source: 'users' }, known), null);
assert.equal(normalise({ kind: 'stock', ticker: 'ZZZ' }, known), null);
assert.equal(normalise({ kind: 'unknown' }, known), null);
assert.equal((normalise({ kind: 'plan', action: 'add', ticker: 'ZZZ' }, known) as { action: string }).action, 'new');

// Plans
assert.equal(planAdd(snap, 'AAA', 1000, 100).average, 90);
assert.equal(planReduce(snap, 'AAA', 50, 100, 'BBB').target?.shares, 30);
assert.equal(planReduce(snap, 'AAA', 100, 100, 'CASH').weight, 0);
assert.equal(planNew(100, 90, 120, 1000).ratio, 2);
assert.match(planNew(100, 110, 120, 1000).problem, /stop/);

// Simple questions, without the AI
const read = (q: string, current: Spec | null = null) => readSimply(q, current, snap) as Record<string, unknown> | null;
assert.equal(read('how is Alpha doing?')?.kind, 'stock');
assert.equal(read('dividends by year')?.groupBy, 'year');
assert.equal(read('did dividends cover my losses in 2025')?.year, 2025);
assert.deepEqual([read('my 5 worst trades')?.groupBy, read('my 5 worst trades')?.sort, read('my 5 worst trades')?.limit], ['each', 'low', 5]);
assert.deepEqual([read('trim alpha by 25% into BBB')?.action, read('trim alpha by 25% into BBB')?.percent, read('trim alpha by 25% into BBB')?.into], ['reduce', 25, 'BBB']);
assert.equal(read('in AUD', START.pf)?.currency, 'AUD');
assert.equal(read('by year', START.cl)?.groupBy, 'year');
assert.deepEqual([read('profit by year')?.source, read('profit by year')?.groupBy], ['trades', 'year']);
assert.equal(read('my unrealised profit')?.source, 'holdings');
assert.equal(read('my realised profit')?.source, 'trades');
assert.deepEqual([read('bottom 5 trades')?.sort, read('bottom 5 trades')?.limit, read('top 10 trades')?.limit], ['low', 5, 10]);
assert.deepEqual([read('realised P&L by year')?.source, read('realised P&L by year')?.groupBy], ['trades', 'year']);
assert.equal(read('dividends versus losses, 2025')?.kind, 'cover');
assert.equal(read('sing me a song'), null);

console.log(`All checks passed, ${views.toLocaleString('en-GB')} view combinations drawn.`);
