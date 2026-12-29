import { day, held, money, percent, plain, quantity, short, shortName, signed, signedMoney, signedPercent } from './format.ts';
import { GROUPS, dataView, planView, type Currency, type DataView, type Spec, type StockView, type CoverView } from './spec.ts';
import type { Dividend, Movement, Snapshot, Trade } from './types.ts';

export type Tone = 'gain' | 'loss' | '';
export type Cell = { text: string; tone?: Tone };
export type Row = { head: string; ticker?: string; cells: Cell[] };
export type Kpi = { label: string; value: string; tone?: Tone };
export type Chart =
  | { kind: 'bar'; signed: boolean; items: { label: string; ticker?: string; value: number; text: string }[] }
  | { kind: 'col'; signed: boolean; items: { label: string; value: number; text: string; short: string; below?: number; belowText?: string }[] }
  | { kind: 'line'; name: string; items: { label: string; value: number; text: string }[]; tick: (x: number) => string };
export type Reply = { label: string; to: Spec };
export type Display = {
  title: string; sub: string; kpis: Kpi[]; chart?: Chart; columns: string[]; rows: Row[]; note?: string;
  say: string; ask?: string; replies: Reply[]; groups?: { label: string; value: string }[];
};

const sum = <T,>(list: T[], of: (x: T) => number) => list.reduce((total, x) => total + of(x), 0);
const tone = (x: number): Tone => (x < 0 ? 'loss' : x > 0 ? 'gain' : '');
const plural = (n: number, one: string) => `${n.toLocaleString('en-GB')} ${one}${n === 1 ? '' : 's'}`;
const listOf = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const GROUP_LABEL: Record<string, string> = {
  stock: 'Stock', asset_type: 'Asset type', year: 'Year', quarter: 'Quarter', month: 'Month', time_held: 'Holding period', each: 'Transactions',
};
const HELD: [string, (days: number) => boolean][] = [
  ['Intraday', (d) => d < 1], ['1–7 days', (d) => d >= 1 && d <= 7], ['8 days–3 months', (d) => d > 7 && d <= 91],
  ['3–12 months', (d) => d > 91 && d <= 365], ['Over 12 months', (d) => d > 365],
];

/* ---------- Periods ---------- */
type Period = 'year' | 'quarter' | 'month';
const isPeriod = (g: string): g is Period => g === 'year' || g === 'quarter' || g === 'month';
const index = (iso: string, by: Period) => {
  const y = +iso.slice(0, 4), m = +iso.slice(5, 7) - 1;
  return by === 'year' ? y : by === 'quarter' ? y * 4 + Math.floor(m / 3) : y * 12 + m;
};
const periodLabel = (i: number, by: Period) =>
  by === 'year' ? String(i) : by === 'quarter' ? `Q${(i % 4) + 1} ${String(Math.floor(i / 4)).slice(2)}` : `${MONTHS[i % 12]} ${String(Math.floor(i / 12)).slice(2)}`;

/** Groups by period with no gaps, so a quiet quarter shows as empty instead of vanishing. */
function byPeriod<T>(list: T[], date: (x: T) => string, by: Period): [string, T[]][] {
  if (!list.length) return [];
  const all = list.map((x) => index(date(x), by));
  const from = Math.min(...all), to = Math.max(...all);
  return Array.from({ length: to - from + 1 }, (_, k) => [periodLabel(from + k, by), list.filter((_, n) => all[n] === from + k)]);
}
function groupBy<T>(list: T[], key: (x: T) => string): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const x of list) map.set(key(x), [...(map.get(key(x)) ?? []), x]);
  return [...map];
}

/* ---------- Currency ---------- */
export type Converter = { currency: Currency; of: (usd: number) => number; label: string };
export function converter(snap: Snapshot, wanted: Currency): Converter {
  if (wanted === 'AUD' && snap.fx) {
    const { usdPerAud, asOf } = snap.fx;
    return { currency: 'AUD', of: (usd) => usd / usdPerAud, label: `Australian dollars at ${usdPerAud.toFixed(4)} (rate as of ${day(asOf)})` };
  }
  return { currency: 'USD', of: (usd) => usd, label: 'US dollars' };
}

/** Long lists: the 12 largest, or the best 6 and worst 6 when some are losses. The table always has everything. */
function forChart<T>(sorted: T[], value: (x: T) => number, isSigned: boolean, what: string): { shown: T[]; note?: string } {
  if (sorted.length <= 12) return { shown: sorted };
  if (isSigned && sorted.some((x) => value(x) < 0) && sorted.some((x) => value(x) > 0)) {
    return { shown: [...sorted.slice(0, 6), ...sorted.slice(-6)], note: `Showing the first 6 and last 6 of ${sorted.length} ${what}. The table view lists all.` };
  }
  return { shown: sorted.slice(0, 12), note: `Showing 12 of ${sorted.length} ${what}. The table view lists all.` };
}
function order<T>(list: T[], value: (x: T) => number, spec: DataView): T[] {
  const sorted = spec.sort === 'time' ? list : [...list].sort((a, b) => (spec.sort === 'low' ? value(a) - value(b) : value(b) - value(a)));
  return spec.limit ? (spec.sort === 'time' && isPeriod(spec.groupBy) ? sorted.slice(-spec.limit) : sorted.slice(0, spec.limit)) : sorted;
}
const withPart = (spec: DataView, part: Partial<DataView>) => dataView(spec.source, { ...spec, sort: undefined, limit: null, ...part });
const groupsFor = (spec: DataView) =>
  (GROUPS[spec.source] as readonly string[])
    .filter((g) => !(spec.ticker && g === 'stock'))
    .map((g) => ({ label: GROUP_LABEL[g], value: g }));
const span = (dates: string[], year: number | null) => {
  if (year) return String(year);
  const years = dates.map((d) => d.slice(0, 4)).sort();
  return years.length ? (years[0] === years[years.length - 1] ? years[0] : `${years[0]} to ${years[years.length - 1]}`) : '';
};
const nothing = (title: string, sub: string, say: string, replies: Reply[]): Display => ({ title, sub, kpis: [], columns: [], rows: [], say, replies });

/* ---------- Holdings ---------- */
function holdings(spec: DataView, snap: Snapshot): Display {
  const c = converter(snap, spec.currency), all = snap.positions;
  if (!all.length) return nothing('Open positions', '', 'There are no open positions.', []);
  const value = sum(all, (p) => p.value), cost = sum(all, (p) => p.cost), gain = value - cost;
  const overview: Kpi[] = [
    { label: 'Value', value: money(c.of(value), c.currency) },
    { label: 'Cost', value: money(c.of(cost), c.currency) },
    { label: 'Unrealised P&L', value: signedMoney(c.of(gain), c.currency), tone: tone(gain) },
  ];

  if (spec.groupBy === 'asset_type') {
    const groups = groupBy(all, (p) => p.asset_type).map(([label, list]) => ({
      label, list, value: sum(list, (p) => p.value), gain: sum(list, (p) => p.gain), cost: sum(list, (p) => p.cost), days: sum(list, (p) => p.days_held) / list.length,
    }));
    const of = (g: (typeof groups)[number]) => (spec.measure === 'gain' ? g.gain : spec.measure === 'gain_pct' ? (g.gain / g.cost) * 100 : spec.measure === 'days_held' ? g.days : g.value);
    const sorted = order(groups, of, spec), top = [...groups].sort((a, b) => b.value - a.value)[0];
    return {
      title: spec.measure === 'value' ? 'Portfolio allocation' : 'Open positions by asset type',
      sub: `${{ value: 'Portfolio weight', gain: 'Unrealised profit or loss', gain_pct: 'Return since purchase', days_held: 'Average holding period' }[spec.measure]}, by asset type, ${c.label}`, kpis: overview, groups: groupsFor(spec),
      chart: { kind: 'bar', signed: spec.measure.startsWith('gain'), items: sorted.map((g) => ({ label: g.label, value: of(g), text: spec.measure === 'value' ? percent((g.value / value) * 100) : spec.measure === 'gain' ? signed(c.of(g.gain)) : spec.measure === 'gain_pct' ? signedPercent((g.gain / g.cost) * 100) : held(Math.round(g.days)) })) },
      columns: ['Asset type', 'Positions', 'Value', 'Weight', 'Unrealised P&L'],
      rows: sorted.map((g) => ({ head: g.label, cells: [{ text: String(g.list.length) }, { text: plain(c.of(g.value)) }, { text: percent((g.value / value) * 100) }, { text: signed(c.of(g.gain)), tone: tone(g.gain) }] })),
      say: `${top.label} is the largest allocation, at ${percent((top.value / value) * 100)} of the portfolio.`,
      replies: [{ label: 'By stock', to: withPart(spec, { groupBy: 'stock' }) }, { label: 'Unrealised P&L', to: withPart(spec, { groupBy: 'stock', measure: 'gain' }) }],
    };
  }

  const key = { value: 'value', gain: 'gain', gain_pct: 'gain_pct', days_held: 'days_held' }[spec.measure] as 'value';
  const sorted = order(all, (p) => p[key], spec);
  const best = [...all].sort((a, b) => b[key] - a[key])[0], down = all.filter((p) => p.gain < 0);
  const text = (p: (typeof all)[number]) => (key === 'value' ? percent(p.weight_pct) : spec.measure === 'gain' ? signed(c.of(p.gain)) : spec.measure === 'gain_pct' ? signedPercent(p.gain_pct) : held(p.days_held));
  const belowCost = down.length ? `${listOf(down.map((p) => p.ticker))} ${down.length === 1 ? 'is' : 'are'} trading below cost.` : 'No positions are trading below cost.';
  return {
    title: { value: 'Portfolio allocation', gain: 'Unrealised P&L by position', gain_pct: 'Open positions by return', days_held: 'Holding period by position' }[spec.measure]!,
    sub: `${{ value: 'Portfolio weight', gain: 'Unrealised profit or loss', gain_pct: 'Return since purchase', days_held: 'Time since the position was opened' }[spec.measure]}, by stock, ${c.label}`,
    kpis: overview, groups: groupsFor(spec),
    chart: { kind: 'bar', signed: spec.measure.startsWith('gain'), items: sorted.map((p) => ({ label: p.ticker, ticker: p.ticker, value: p[key], text: text(p) })) },
    columns: ['Stock', 'Shares', 'Average cost', 'Price', 'Value', 'Weight', 'Unrealised P&L', 'Return', 'Holding period'],
    rows: sorted.map((p) => ({ head: p.ticker, ticker: p.ticker, cells: [
      { text: quantity(p.shares) }, { text: plain(c.of(p.avg_cost), 2) }, { text: plain(c.of(p.price), 2) }, { text: plain(c.of(p.value)) }, { text: percent(p.weight_pct) },
      { text: signed(c.of(p.gain)), tone: tone(p.gain) }, { text: signedPercent(p.gain_pct), tone: tone(p.gain) }, { text: held(p.days_held) },
    ] })),
    say: {
      value: `Portfolio value is ${money(c.of(value), c.currency)}, with an unrealised ${gain < 0 ? 'loss' : 'gain'} of ${money(Math.abs(c.of(gain)), c.currency)}. ${best.ticker} is the largest position at ${percent(best.weight_pct)}.`,
      gain: `${best.ticker} contributes the most, at ${signedMoney(c.of(best.gain), c.currency)}. ${belowCost}`,
      gain_pct: `${best.ticker} has the highest return at ${signedPercent(best.gain_pct)}. ${belowCost}`,
      days_held: `${best.ticker} has the longest holding period, at ${held(best.days_held).toLowerCase()}.`,
    }[spec.measure]!,
    ask: spec.measure === 'value' ? undefined : 'Select a stock for its full summary.',
    replies: spec.measure === 'value'
      ? [{ label: 'Unrealised P&L', to: withPart(spec, { measure: 'gain' }) }, { label: 'By asset type', to: withPart(spec, { groupBy: 'asset_type' }) }]
      : [{ label: 'Portfolio allocation', to: withPart(spec, { measure: 'value' }) }, ...(spec.measure === 'gain_pct' ? [{ label: 'P&L by value', to: withPart(spec, { measure: 'gain' }) }] : [{ label: 'Return (%)', to: withPart(spec, { measure: 'gain_pct' }) }])],
  };
}

/* ---------- Closed trades ---------- */
const tally = (list: Trade[]) => {
  const won = list.filter((t) => t.profit > 0).length, lost = list.filter((t) => t.profit < 0).length;
  return { n: list.length, won, lost, rate: won + lost ? (won / (won + lost)) * 100 : 0, profit: sum(list, (t) => t.profit), proceeds: sum(list, (t) => t.proceeds) };
};
function trades(spec: DataView, snap: Snapshot): Display {
  const c = converter(snap, spec.currency);
  const list = snap.trades.filter((t) => (!spec.year || t.sold_year === spec.year) && (!spec.ticker || t.ticker === spec.ticker));
  const title = `${spec.measure === 'win_rate' ? 'Win rate' : spec.measure === 'count' ? 'Closed trades' : spec.measure === 'proceeds' ? 'Sale proceeds' : 'Realised P&L'}${spec.ticker ? `, ${spec.ticker}` : ''}`;
  const when = span(list.map((t) => t.sold_date), spec.year);
  if (!list.length) return nothing(title, when, `No closed trades to display${spec.ticker ? ` for ${spec.ticker}` : ''}${spec.year ? ` in ${spec.year}` : ''}.`, [{ label: 'All closed trades', to: dataView('trades', { currency: spec.currency }) }]);
  const all = tally(list);
  const kpis: Kpi[] = [
    { label: 'Realised P&L (gross)', value: signedMoney(c.of(all.profit), c.currency), tone: tone(all.profit) },
    { label: 'Profitable trades', value: `${all.won} of ${all.won + all.lost}` }, { label: 'Win rate', value: percent(all.rate) }, { label: 'Closed trades', value: all.n.toLocaleString('en-GB') },
  ];
  const result = `${plural(all.n, `${spec.ticker ? `${spec.ticker} ` : ''}trade`)} closed${spec.year ? ` in ${spec.year}` : ''}, with a gross realised ${all.profit < 0 ? 'loss' : 'profit'} of ${money(Math.abs(c.of(all.profit)), c.currency)}.`;
  const narrow: Reply[] = [
    ...(spec.groupBy !== 'time_held' ? [{ label: 'By holding period', to: withPart(spec, { groupBy: 'time_held', measure: 'profit' }) }] : []),
    ...(spec.groupBy !== 'year' && !spec.year ? [{ label: 'By year', to: withPart(spec, { groupBy: 'year' }) }] : []),
    ...(spec.groupBy !== 'stock' && !spec.ticker ? [{ label: 'By stock', to: withPart(spec, { groupBy: 'stock' }) }] : []),
    ...(spec.groupBy !== 'each' ? [{ label: 'View all trades', to: withPart(spec, { groupBy: 'each' }) }] : []),
    ...(spec.year || spec.ticker ? [{ label: 'All closed trades', to: dataView('trades', { currency: spec.currency }) }] : []),
  ].slice(0, 3);

  if (spec.groupBy === 'each') {
    const rows = order(list, (t) => t.profit, spec), some = spec.limit && rows.length < list.length ? tally(rows) : null;
    return {
      title: spec.limit && spec.sort !== 'time' ? `${spec.sort === 'low' ? 'Bottom' : 'Top'} ${plural(rows.length, 'trade').replace(/^1 /, '')}${spec.ticker ? `, ${spec.ticker}` : ''}` : title,
      sub: `${some ? 'Selected trades' : 'All trades'}, ${when}, ${c.label}, before fees`,
      kpis: some ? [{ label: 'Selected trades', value: signedMoney(c.of(some.profit), c.currency), tone: tone(some.profit) }, { label: `All ${list.length} trades`, value: signedMoney(c.of(all.profit), c.currency), tone: tone(all.profit) }] : kpis, groups: groupsFor(spec),
      columns: ['Stock', 'Bought', 'Sold', 'Holding period', 'Quantity', 'Purchase price', 'Sale price', 'Realised P&L'],
      rows: rows.map((t) => ({ head: t.ticker, ticker: t.ticker, cells: [{ text: day(t.bought_date) }, { text: day(t.sold_date) }, { text: held(t.days_held) }, { text: quantity(t.quantity) }, { text: plain(c.of(t.buy_price), 2) }, { text: plain(c.of(t.sale_price), 2) }, { text: signed(c.of(t.profit), 2), tone: tone(t.profit) }] })),
      say: some ? `${some.n === 1 ? 'Gross' : 'Combined gross'} ${some.profit < 0 ? 'loss' : 'profit'} on ${some.n === 1 ? 'this trade' : `these ${some.n} trades`}: ${money(Math.abs(c.of(some.profit)), c.currency)}.` : result, replies: narrow,
    };
  }

  const period = isPeriod(spec.groupBy) ? spec.groupBy : null;
  const groups = (period ? byPeriod(list, (t) => t.sold_date, period) : spec.groupBy === 'time_held' ? HELD.map(([label, test]) => [label, list.filter((t) => test(t.days_held))] as [string, Trade[]]).filter(([, l]) => l.length) : groupBy(list, (t) => t.ticker))
    .map(([label, l]) => ({ label, ...tally(l) }));
  const of = (g: (typeof groups)[number]) => ({ profit: g.profit, win_rate: g.rate, count: g.n, proceeds: g.proceeds }[spec.measure]!);
  const text = (g: (typeof groups)[number]) => ({ profit: signed(c.of(g.profit)), win_rate: g.won + g.lost ? percent(g.rate, 0) : '–', count: String(g.n), proceeds: plain(c.of(g.proceeds)) }[spec.measure]!);
  const sorted = order(groups, of, spec.groupBy === 'time_held' ? { ...spec, sort: 'time' } : spec), isSigned = spec.measure === 'profit';
  const { shown, note } = period ? { shown: sorted, note: undefined } : forChart(sorted, of, isSigned, 'stocks');
  const ranked = [...groups].sort((a, b) => b.profit - a.profit), best = ranked[0], worst = ranked[ranked.length - 1];
  const isMoney = spec.measure === 'profit' || spec.measure === 'proceeds';
  return {
    title, sub: `By ${GROUP_LABEL[spec.groupBy].toLowerCase()}, ${when}${isMoney ? `, ${c.label}, before fees` : ''}`, kpis, groups: groupsFor(spec), note,
    chart: period
      ? { kind: 'col', signed: isSigned, items: shown.map((g) => ({ label: g.label, value: isMoney ? c.of(of(g)) : of(g), text: text(g), short: isMoney ? short(c.of(of(g))) : text(g) })) }
      : { kind: 'bar', signed: isSigned, items: shown.map((g) => ({ label: g.label, ticker: spec.groupBy === 'stock' ? g.label : undefined, value: of(g), text: text(g) })) },
    columns: [GROUP_LABEL[spec.groupBy], 'Trades', 'Profitable', 'Loss-making', 'Win rate', 'Realised P&L'],
    rows: sorted.map((g) => ({ head: g.label, ticker: spec.groupBy === 'stock' ? g.label : undefined, cells: [{ text: String(g.n) }, { text: String(g.won) }, { text: String(g.lost) }, { text: g.won + g.lost ? percent(g.rate, 0) : '–' }, { text: signed(c.of(g.profit)), tone: tone(g.profit) }] })),
    say: groups.length < 2 ? result
      : spec.groupBy === 'time_held' ? `Strongest holding period: ${best.label}, at ${signedMoney(c.of(best.profit), c.currency)} from ${plural(best.n, 'trade')}. ${worst.profit < 0 ? `Weakest: ${worst.label}, at ${signedMoney(c.of(worst.profit), c.currency)}.` : 'All holding periods were profitable overall.'}`
      : period ? `${result} ${best.label} was the strongest ${period} and ${worst.label} the weakest.`
      : `${result} ${best.label} contributed the most and ${worst.label} the least.`,
    replies: narrow,
  };
}

/* ---------- Dividends ---------- */
/** One stock is measured per share, so buying or selling part of it during the year does not distort its yield. */
const shareYield = (snap: Snapshot, p: Snapshot['positions'][number]) => {
  const mine = snap.dividends.filter((d) => d.in_last_12_months && d.ticker === p.ticker), perShare = sum(mine, (d) => d.per_share);
  return { paid: sum(mine, (d) => d.amount), perShare, cost: p.avg_cost ? (perShare / p.avg_cost) * 100 : 0, value: p.price ? (perShare / p.price) * 100 : 0 };
};
const yieldOn = (snap: Snapshot) => {
  const paid = sum(snap.dividends.filter((d) => d.in_last_12_months), (d) => d.amount);
  const mine = snap.positions;
  return { paid, cost: (paid / (sum(mine, (p) => p.cost) || Infinity)) * 100, value: (paid / (sum(mine, (p) => p.value) || Infinity)) * 100 };
};
export const nextDividend = (snap: Snapshot, ticker?: string): Dividend | undefined =>
  snap.dividends.filter((d) => d.state === 'Upcoming' && (!ticker || d.ticker === ticker)).sort((a, b) => a.ex_date.localeCompare(b.ex_date))[0];
const paidOn = (d: Dividend) => d.pay_date || d.ex_date;

function dividends(spec: DataView, snap: Snapshot): Display {
  const c = converter(snap, spec.currency);
  const suffix = spec.ticker ? `, ${spec.ticker}` : '';
  if (spec.measure === 'yield') {
    const total = yieldOn(snap), rows = order(snap.positions.map((p) => ({ p, y: shareYield(snap, p) })), (x) => x.y.cost, spec);
    const recent = snap.positions.filter((p) => p.days_held < 365).map((p) => p.ticker);
    if (!rows.length) return nothing('Dividend yield', '', 'There are no open positions.', []);
    return {
      title: 'Dividend yield by stock', sub: 'Trailing 12-month dividends per share, against average cost',
      kpis: [{ label: 'Yield on cost', value: percent(total.cost, 2) }, { label: 'Yield on value', value: percent(total.value, 2) }, { label: 'Dividends, last 12 months', value: money(c.of(total.paid), c.currency) }],
      chart: { kind: 'bar', signed: false, items: rows.map(({ p, y }) => ({ label: p.ticker, ticker: p.ticker, value: y.cost, text: percent(y.cost, 2) })) },
      columns: ['Stock', 'Dividends, 12 months', 'Per share', 'Yield on cost', 'Yield on value'],
      rows: rows.map(({ p, y }) => ({ head: p.ticker, ticker: p.ticker, cells: [{ text: plain(c.of(y.paid), 2) }, { text: plain(c.of(y.perShare), 2) }, { text: percent(y.cost, 2) }, { text: percent(y.value, 2) }] })),
      note: recent.length ? `${listOf(recent)} ${recent.length === 1 ? 'has' : 'have'} been held for less than 12 months, so the ${recent.length === 1 ? 'yield shown understates' : 'yields shown understate'} a full year.` : undefined,
      say: `Trailing 12-month yield on cost is ${percent(total.cost, 2)}. ${rows[0].p.ticker} has the ${spec.sort === 'low' ? 'lowest' : 'highest'} yield, at ${percent(rows[0].y.cost, 2)}.`,
      replies: [{ label: 'Dividends received', to: dataView('dividends', { currency: spec.currency }) }, { label: 'Upcoming dividends', to: dataView('dividends', { state: 'due', groupBy: 'each', currency: spec.currency }) }],
    };
  }

  const inState = (d: Dividend) => spec.state === 'all' || (spec.state === 'received' ? d.state === 'Received' : d.state !== 'Received');
  const list = snap.dividends.filter((d) => inState(d) && (!spec.year || paidOn(d).startsWith(String(spec.year))) && (!spec.ticker || d.ticker === spec.ticker));
  const title = { received: 'Dividends received', due: 'Upcoming dividends', all: 'All dividends' }[spec.state] + suffix;
  const due = snap.dividends.filter((d) => d.state !== 'Received'), next = nextDividend(snap);
  const base = dataView('dividends', { currency: spec.currency, ticker: spec.ticker });
  const replies: Reply[] = [
    ...(spec.state !== 'due' ? [{ label: 'Upcoming dividends', to: { ...base, state: 'due' as const, groupBy: 'each', show: 'table' as const, sort: 'time' as const } }] : [{ label: 'Dividends received', to: base }]),
    { label: 'Yield by stock', to: dataView('dividends', { measure: 'yield', currency: spec.currency }) },
    ...(spec.groupBy !== 'quarter' && spec.state !== 'due' ? [{ label: 'By quarter', to: { ...base, groupBy: 'quarter', sort: 'time' as const } }] : []),
  ];
  if (!list.length) return nothing(title, '', `No dividends to display${spec.ticker ? ` for ${spec.ticker}` : ''}${spec.year ? ` in ${spec.year}` : ''}.`, replies);
  const total = sum(list, (d) => d.amount), thisYear = snap.today.slice(0, 4), lastYear = String(+thisYear - 1);
  const received = snap.dividends.filter((d) => d.state === 'Received' && (!spec.ticker || d.ticker === spec.ticker));
  const inYear = (y: string) => sum(received.filter((d) => paidOn(d).startsWith(y)), (d) => d.amount);
  const kpis: Kpi[] = spec.state === 'due'
    ? [{ label: 'Expected', value: money(c.of(total), c.currency, 2) }, ...(next && !spec.ticker ? [{ label: 'Next ex-dividend date', value: `${day(next.ex_date).slice(0, -5)}, ${next.ticker}` }] : [])]
    : [{ label: spec.state === 'all' ? (spec.year ? `Total, ${spec.year}` : 'Total') : spec.year ? `Received in ${spec.year}` : 'Total received', value: money(c.of(total), c.currency) }, ...(spec.year ? [] : [{ label: `${thisYear} to date`, value: money(c.of(inYear(thisYear)), c.currency) }, { label: lastYear, value: money(c.of(inYear(lastYear)), c.currency) }])];
  const comingSay = `${plural(due.length, 'payment')} totalling ${money(c.of(sum(due, (d) => d.amount)), c.currency)} ${due.length === 1 ? 'is' : 'are'} scheduled.${next ? ` The next ex-dividend date is ${day(next.ex_date)}, for ${next.ticker}.` : ''}`;

  if (spec.groupBy === 'each') {
    const byDate = [...list].sort((a, b) => (spec.state === 'due' ? 1 : -1) * paidOn(a).localeCompare(paidOn(b)));
    const rows = order(byDate, (d) => d.amount, spec);
    return {
      title, sub: `All payments, ${c.label}`, kpis, groups: spec.state === 'due' ? undefined : groupsFor(spec),
      columns: ['Stock', 'Ex-dividend date', 'Payment date', 'Per share', 'Shares', 'Amount', 'Status'],
      rows: rows.map((d) => ({ head: d.ticker, ticker: d.ticker, cells: [{ text: day(d.ex_date) }, { text: day(d.pay_date) }, { text: plain(c.of(d.per_share), 2) }, { text: quantity(d.shares) }, { text: plain(c.of(d.amount), 2) }, { text: d.state }] })),
      say: spec.state === 'due' && !spec.ticker ? comingSay : `${plural(list.length, 'payment')} totalling ${money(c.of(total), c.currency)}.`, replies,
    };
  }
  const period = isPeriod(spec.groupBy) ? spec.groupBy : null;
  const groups = (period ? byPeriod(list, paidOn, period) : groupBy(list, (d) => d.ticker)).map(([label, l]) => ({ label, n: l.length, amount: sum(l, (d) => d.amount) }));
  const sorted = order(groups, (g) => g.amount, spec), best = [...groups].sort((a, b) => b.amount - a.amount)[0];
  const { shown, note } = period ? { shown: sorted, note: undefined } : forChart(sorted, (g) => g.amount, false, 'stocks');
  return {
    title, sub: `By ${GROUP_LABEL[spec.groupBy].toLowerCase()}${period ? ' of payment' : ''}, ${span(list.map(paidOn), spec.year)}, ${c.label}`, kpis, groups: groupsFor(spec), note,
    chart: period
      ? { kind: 'col', signed: false, items: shown.map((g) => ({ label: g.label, value: c.of(g.amount), text: plain(c.of(g.amount)), short: short(c.of(g.amount)) })) }
      : { kind: 'bar', signed: false, items: shown.map((g) => ({ label: g.label, ticker: g.label, value: g.amount, text: plain(c.of(g.amount)) })) },
    columns: [GROUP_LABEL[spec.groupBy], 'Payments', 'Amount'],
    rows: sorted.map((g) => ({ head: g.label, ticker: period ? undefined : g.label, cells: [{ text: String(g.n) }, { text: plain(c.of(g.amount), 2) }] })),
    say: spec.year || spec.state !== 'received'
      ? `${plural(list.length, 'payment')} totalling ${money(c.of(total), c.currency)}. ${best.label} was the largest.`
      : `Dividends received${spec.ticker ? ` from ${spec.ticker}` : ''} in ${thisYear} to date: ${money(c.of(inYear(thisYear)), c.currency)}, compared with ${money(c.of(inYear(lastYear)), c.currency)} in ${lastYear}.${period ? '' : ` ${best.label} is the largest contributor overall.`}`,
    replies,
  };
}

/* ---------- Funding (always in Australian dollars) ---------- */
function funding(spec: DataView, snap: Snapshot): Display {
  const list = snap.funding.filter((m) => !spec.year || m.move_date.startsWith(String(spec.year)));
  if (!list.length) return nothing('Deposits and withdrawals', '', `No deposits or withdrawals to display${spec.year ? ` in ${spec.year}` : ''}.`, [{ label: 'All years', to: dataView('funding') }]);
  const flows = (l: Movement[]) => {
    const ins = l.filter((m) => m.direction === 'Deposit'), outs = l.filter((m) => m.direction === 'Withdrawal'), swapped = ins.filter((m) => m.was_exchanged);
    return {
      n: l.length, in: sum(ins, (m) => m.aud_amount), out: sum(outs, (m) => m.aud_amount), net: sum(l, (m) => m.aud_signed), usd: sum(l, (m) => m.usd_signed ?? 0),
      rate: swapped.length ? sum(swapped, (m) => m.usd_amount ?? 0) / sum(swapped, (m) => m.aud_amount) : null,
    };
  };
  const all = flows(list), when = span(list.map((m) => m.move_date), spec.year);
  const kpis: Kpi[] = [
    { label: 'Deposits', value: money(all.in, 'AUD') }, { label: 'Withdrawals', value: money(all.out, 'AUD') }, { label: 'Net funding', value: money(all.net, 'AUD') },
    { label: 'Net converted to USD', value: money(all.usd, 'USD') },
  ];
  const replies: Reply[] = [
    spec.measure === 'rate' ? { label: 'Deposits and withdrawals', to: withPart(spec, { measure: 'flows' }) } : { label: 'Achieved AUD/USD rate', to: withPart(spec, { measure: 'rate', groupBy: 'quarter' }) },
    ...(spec.groupBy !== 'year' && !spec.year ? [{ label: 'By year', to: withPart(spec, { groupBy: 'year' }) }] : []),
    { label: 'Current portfolio value', to: dataView('holdings', { currency: 'AUD' }) },
  ];
  if (spec.groupBy === 'each') {
    const rows = order(list, (m) => m.aud_amount, spec);
    return {
      title: 'Deposits and withdrawals', sub: `${when}, Australian dollars, with US dollars converted`, kpis, groups: groupsFor(spec),
      columns: ['Date', 'Type', 'AUD', 'USD', 'Rate'],
      rows: rows.map((m) => ({ head: day(m.move_date), cells: [{ text: m.direction }, { text: signed(m.aud_signed, 2), tone: tone(m.aud_signed) }, { text: m.usd_signed == null ? 'Not converted' : signed(m.usd_signed, 2) }, { text: m.usd_per_aud ? m.usd_per_aud.toFixed(4) : '–' }] })),
      say: `${plural(list.length, 'movement')}, with net funding of ${money(all.net, 'AUD')}.`, replies,
    };
  }
  const groups = byPeriod(list, (m) => m.move_date, spec.groupBy as Period).map(([label, l]) => ({ label, ...flows(l) }));
  const sorted = order(groups, (g) => (spec.measure === 'rate' ? g.rate ?? 0 : g.net), spec);
  const rates = sorted.filter((g) => g.rate != null) as ((typeof sorted)[number] & { rate: number })[];
  const isRate = spec.measure === 'rate' && rates.length > 0, best = [...rates].sort((a, b) => b.rate - a.rate)[0];
  return {
    title: isRate ? 'Achieved AUD/USD rate' : spec.measure === 'net' ? 'Net funding' : 'Deposits and withdrawals',
    sub: isRate ? `US dollars received per Australian dollar, by ${spec.groupBy}, ${when}` : `By ${spec.groupBy}, ${when}, Australian dollars`,
    kpis: isRate && all.rate ? [{ label: 'Weighted average', value: all.rate.toFixed(4) }, { label: 'Best rate', value: best.rate.toFixed(4) }, { label: 'Latest rate', value: rates[rates.length - 1].rate.toFixed(4) }] : kpis,
    groups: groupsFor(spec).filter((g) => !(isRate && g.value === 'each')),
    chart: isRate
      ? { kind: 'line', name: 'Rate', tick: (x) => x.toFixed(2), items: rates.map((g) => ({ label: g.label, value: g.rate, text: g.rate.toFixed(4) })) }
      : { kind: 'col', signed: spec.measure === 'net', items: sorted.map((g) => (spec.measure === 'net' ? { label: g.label, value: g.net, text: signed(g.net), short: short(g.net) } : { label: g.label, value: g.in, text: plain(g.in), short: short(g.in), below: g.out, belowText: g.out ? plain(g.out) : '' })) },
    columns: [GROUP_LABEL[spec.groupBy], 'Deposits', 'Withdrawals', 'Net funding', 'Net converted to USD', 'Achieved rate'],
    rows: sorted.map((g) => ({ head: g.label, cells: [{ text: plain(g.in) }, { text: g.out ? plain(g.out) : '–' }, { text: signed(g.net), tone: tone(g.net) }, { text: signed(g.usd) }, { text: g.rate ? g.rate.toFixed(4) : '–' }] })),
    note: spec.measure === 'rate' && !isRate ? 'No deposits were converted in this period, so no rate is available.' : undefined,
    say: isRate ? `Weighted average rate is ${all.rate?.toFixed(4) ?? 'not available'}. The most favourable ${spec.groupBy} was ${best?.label ?? '–'}.` : `Deposits of ${money(all.in, 'AUD')} less withdrawals of ${money(all.out, 'AUD')}${spec.year ? ` in ${spec.year}` : ''} give net funding of ${money(all.net, 'AUD')}.`,
    replies,
  };
}

/* ---------- One stock ---------- */
function stock(spec: StockView, snap: Snapshot): Display {
  const c = converter(snap, spec.currency), t = spec.ticker;
  const p = snap.positions.find((x) => x.ticker === t), closed = snap.trades.filter((x) => x.ticker === t), divs = snap.dividends.filter((d) => d.ticker === t);
  const got = tally(closed), paid = sum(divs.filter((d) => d.state === 'Received'), (d) => d.amount), next = nextDividend(snap, t), plan = snap.plans.find((x) => x.ticker === t);
  const name = shortName(p?.name ?? divs[0]?.name ?? t);
  const rows: [string, string, Tone?][] = [
    ...(p ? [['Position', `${quantity(p.shares)} shares, average cost ${plain(c.of(p.avg_cost), 2)}, price ${plain(c.of(p.price), 2)}`], ['Return since purchase', signedPercent(p.gain_pct), tone(p.gain)], ['Opened', `${day(p.opened_date)} (${held(p.days_held)})`], ['Asset type', p.asset_type], ['Strategy', p.strategy]] as [string, string, Tone?][] : []),
    ['Closed trades', closed.length ? `${got.n}, of which ${got.won} profitable` : 'None'],
    ...(closed.length ? [['Realised P&L (gross)', signed(c.of(got.profit)), tone(got.profit)] as [string, string, Tone]] : []),
    ['Dividends received', paid ? plain(c.of(paid), 2) : 'None'],
    ...(next ? [['Next ex-dividend date', `${day(next.ex_date)}, ${plain(c.of(next.amount), 2)}`] as [string, string]] : []),
    ...(plan ? [['Saved plan', `${plan.action} at ${plain(c.of(plan.target_price), 2)}, ${percent(plan.distance_pct)} from target`] as [string, string]] : []),
  ];
  return {
    title: name, sub: `${t}, ${p ? 'position summary' : 'trading history'}, ${c.label}`,
    kpis: p ? [{ label: 'Value', value: money(c.of(p.value), c.currency) }, { label: 'Unrealised P&L', value: signedMoney(c.of(p.gain), c.currency), tone: tone(p.gain) }, { label: 'Portfolio weight', value: percent(p.weight_pct) }]
      : [{ label: 'Realised P&L (gross)', value: signedMoney(c.of(got.profit), c.currency), tone: tone(got.profit) }, { label: 'Closed trades', value: String(got.n) }],
    columns: ['Item', 'Detail'], rows: rows.map(([head, text, tn]) => ({ head, cells: [{ text, tone: tn }] })),
    say: p ? `${name} has returned ${signedPercent(p.gain_pct)} since purchase and represents ${percent(p.weight_pct)} of the portfolio.`
      : `${t} is no longer held.${closed.length ? ` Closed trades produced a gross realised ${got.profit < 0 ? 'loss' : 'profit'} of ${money(Math.abs(c.of(got.profit)), c.currency)}.` : ''}`,
    replies: [
      ...(p ? [{ label: `Add to ${t}`, to: planView({ action: 'add', ticker: t }) }, { label: `Reduce ${t}`, to: planView({ action: 'reduce', ticker: t }) }] : []),
      ...(closed.length ? [{ label: `${t} closed trades`, to: dataView('trades', { ticker: t, groupBy: 'each', currency: spec.currency }) }] : []),
      ...(divs.length ? [{ label: `${t} dividends`, to: dataView('dividends', { ticker: t, groupBy: 'quarter', currency: spec.currency }) }] : []),
    ],
  };
}

/* ---------- Dividends against losses ---------- */
function cover(spec: CoverView, snap: Snapshot): Display {
  const c = converter(snap, spec.currency), y = String(spec.year);
  const got = sum(snap.dividends.filter((d) => d.state === 'Received' && paidOn(d).startsWith(y)), (d) => d.amount);
  const losses = groupBy(snap.trades.filter((t) => t.sold_year === spec.year && t.profit < 0), (t) => t.ticker).map(([label, l]) => ({ label, value: sum(l, (t) => t.profit) })).sort((a, b) => a.value - b.value);
  const lost = -sum(losses, (l) => l.value), left = got - lost, shown = losses.slice(0, 11);
  return {
    title: `Dividends versus realised losses, ${y}`, sub: `Dividends received and loss-making trades, ${c.label}, before fees`,
    kpis: [{ label: 'Dividends', value: money(c.of(got), c.currency) }, { label: 'Realised losses', value: money(c.of(lost), c.currency) }, { label: left < 0 ? 'Shortfall' : 'Surplus', value: money(Math.abs(c.of(left)), c.currency), tone: tone(left) }],
    chart: { kind: 'bar', signed: true, items: [{ label: 'Dividends', value: got, text: signed(c.of(got)) }, ...shown.map((l) => ({ label: l.label, ticker: l.label, value: l.value, text: signed(c.of(l.value)) }))] },
    note: losses.length > shown.length ? `Showing the ${shown.length} largest losses of ${losses.length}. The table view lists all.` : undefined,
    columns: ['Item', 'Amount'],
    rows: [{ head: 'Dividends received', cells: [{ text: signed(c.of(got), 2), tone: tone(got) }] }, ...losses.map((l) => ({ head: l.label, ticker: l.label, cells: [{ text: signed(c.of(l.value), 2), tone: 'loss' as Tone }] }))],
    say: lost === 0 ? `There were no realised losses in ${y}. Dividends received totalled ${money(c.of(got), c.currency)}.`
      : `Dividends of ${money(c.of(got), c.currency)} ${left >= 0 ? 'covered' : 'did not cover'} realised losses of ${money(c.of(lost), c.currency)}. Profitable trades are excluded.`,
    replies: [{ label: `Closed trades, ${y}`, to: dataView('trades', { year: spec.year, currency: spec.currency }) }, { label: 'Dividends received', to: dataView('dividends', { currency: spec.currency }) }, { label: `View ${spec.year - 1}`, to: { ...spec, year: spec.year - 1 } }],
  };
}

export function evaluate(spec: Exclude<Spec, { kind: 'plan' }>, snap: Snapshot): Display {
  if (spec.kind === 'stock') return stock(spec, snap);
  if (spec.kind === 'cover') return cover(spec, snap);
  return { holdings, trades, dividends, funding }[spec.source](spec, snap);
}

/** The name of a saved view. It is worked out each time, so a change of wording reaches views saved earlier. */
export function viewLabel(spec: Exclude<Spec, { kind: 'plan' }>, snap: Snapshot): string {
  const view = evaluate(spec, snap), data = spec.kind === 'view' ? spec : null;
  return [
    view.title, data && data.groupBy !== 'each' && !/ by /.test(view.title) ? `by ${GROUP_LABEL[data.groupBy].toLowerCase()}` : '', data?.year ? String(data.year) : '',
    spec.currency === 'AUD' && data?.source !== 'funding' ? 'in AUD' : '', view.chart && spec.kind !== 'stock' && spec.show === 'table' ? 'as a table' : '',
  ].filter(Boolean).join(', ');
}

export type Topic = 'pf' | 'ca' | 'dv' | 'op' | 'cl' | 'plan' | 'x';
export const TOPICS: Record<Topic, string> = { pf: 'Portfolio overview', ca: 'Cash movement', dv: 'Dividends', op: 'Open positions', cl: 'Closed trades', plan: 'Trade planner', x: 'Analysis' };
export function topicOf(spec: Spec): Topic {
  if (spec.kind === 'plan') return 'plan';
  if (spec.kind === 'cover') return 'x';
  if (spec.kind === 'stock') return 'op';
  return spec.source === 'holdings' ? (spec.measure === 'value' || spec.measure === 'gain' ? 'pf' : 'op') : ({ trades: 'cl', dividends: 'dv', funding: 'ca' } as const)[spec.source];
}
export const START: Record<Exclude<Topic, 'x'>, Spec> = {
  pf: dataView('holdings'), ca: dataView('funding'), dv: dataView('dividends', { groupBy: 'quarter' }), op: dataView('holdings', { measure: 'gain_pct' }), cl: dataView('trades'), plan: planView(),
};
