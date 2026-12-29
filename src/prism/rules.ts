import { dataView, planView, type DataView, type Spec } from './spec.ts';
import type { Snapshot } from './types.ts';

/** Understands simple questions without the AI: used when no API key is set or the AI cannot be reached. */
export function readSimply(question: string, current: Spec | null, snap: Snapshot): Spec | null {
  const q = ` ${question.toLowerCase().replace(/[?!,;:]/g, ' ')} `;
  const has = (re: RegExp) => re.test(q);
  const tickers = new Set([...snap.positions, ...snap.trades, ...snap.dividends].map((x) => x.ticker));
  const words = question.replace(/[^A-Za-z0-9. ]/g, ' ').split(/\s+/);
  const names = [...snap.positions, ...snap.dividends].map((x) => ({ ticker: x.ticker, first: x.name.toLowerCase().split(' ')[0] }));
  // In the order they were written, so "trim A into B" sells A and buys B
  const lower = question.toLowerCase();
  const found = [
    ...words.filter((w) => tickers.has(w.toUpperCase()) && (w === w.toUpperCase() || w.length > 3)).map((w) => ({ ticker: w.toUpperCase(), at: question.indexOf(w) })),
    ...names.filter((n) => n.first.length > 2 && q.includes(` ${n.first}`)).map((n) => ({ ticker: n.ticker, at: lower.indexOf(n.first) })),
  ].sort((a, b) => a.at - b.at).map((f) => f.ticker);
  const ticker = found[0] ?? null, second = found.find((t) => t !== ticker) ?? null;
  const yearText = q.match(/\b(20\d\d)\b/)?.[1], thisYear = +snap.today.slice(0, 4);
  const year = yearText ? +yearText : has(/this year/) ? thisYear : has(/last year/) ? thisYear - 1 : null;
  const currency = has(/\baud\b|australian/) ? 'AUD' : has(/\busd\b|us dollar/) ? 'USD' : undefined;
  const show = has(/table|figures/) ? 'table' : has(/chart|graph/) ? 'chart' : undefined;
  const groupBy = has(/by stock|each stock|per stock|by company/) ? 'stock' : has(/by asset|asset type|by type/) ? 'asset_type' : has(/quarter/) ? 'quarter' : has(/month(?!s)/) ? 'month' : has(/by year|each year|yearly|annual/) ? 'year' : has(/held|holding longer|hold longer|time held/) ? 'time_held' : has(/\blist\b|every/) ? 'each' : undefined;
  const limit = q.match(/\b(?:top|best|bottom|worst|last|biggest|largest)\s+(\d{1,2})\b|\b(\d{1,2})\s+(?:best|worst|biggest|largest)\b/);
  const part: Partial<DataView> = {
    ...(groupBy && { groupBy }), ...(year && { year }), ...(ticker && { ticker }), ...(currency && { currency }), ...(show && { show }),
    ...(limit && { limit: +(limit[1] ?? limit[2]) }), ...(has(/worst|bottom|weakest|lowest|smallest/) ? { sort: 'low' as const } : has(/best|top|highest|biggest|largest/) ? { sort: 'high' as const } : {}),
  };

  if (has(/(cover|offset|against|versus|\bvs\b).*loss|loss.*(cover|offset).*dividend/)) return { kind: 'cover', year: year ?? thisYear, show: show ?? 'chart', currency: currency ?? 'USD' };
  const percent = q.match(/(\d{1,3})\s*(?:%|per ?cent)/)?.[1], amount = q.match(/\$\s?([\d][\d,.]*)/)?.[1]?.replace(/,/g, '') ?? question.replace(/,/g, '').match(/\$\s?(\d+)/)?.[1];
  if (has(/\b(trim|sell|reduce|cut)\b/) && ticker) return planView({ action: 'reduce', ticker, percent: percent ? +percent : null, into: second });
  if (has(/\b(buy|add|invest|top up)\b/)) return planView({ action: ticker ? 'add' : 'choose', ticker, amount: amount ? +amount : null });
  if (has(/\bplan\b/)) return planView();

  if (has(/yield/)) return dataView('dividends', { measure: 'yield', ...part, groupBy: 'stock', ticker: null, year: null });
  if (has(/dividend|income/)) return dataView('dividends', { groupBy: 'quarter', ...(has(/next|coming|upcoming|due|expect/) ? { state: 'due' as const, groupBy: 'each' } : {}), ...part });
  if (has(/exchange rate|\brates?\b|\bfx\b/) && !has(/win/)) return dataView('funding', { measure: 'rate', ...part, ticker: null, currency: 'AUD' });
  if (has(/deposit|withdr|cash|funded|put in|funding/)) return dataView('funding', { ...part, ticker: null, currency: 'AUD' });
  if (has(/win rate|success rate/)) return dataView('trades', { measure: 'win_rate', groupBy: 'year', ...part });
  if (has(/unreali[sz]ed|paper (gain|profit|loss)/) && !ticker) return dataView('holdings', { measure: 'gain', ...part, year: null });
  if (has(/closed|sold|\breali[sz]ed|\btrades?\b|holding longer|hold longer/)) return dataView('trades', { ...(limit && !groupBy ? { groupBy: 'each' } : {}), ...(ticker && !groupBy ? { groupBy: 'each' } : {}), ...part });
  if (ticker) return { kind: 'stock', ticker, currency: currency ?? 'USD' };
  if (has(/profit|\bloss(es)?\b|\bp&l\b/)) return dataView('trades', { ...(limit && !groupBy ? { groupBy: 'each' } : {}), ...part });
  if (has(/drove|driv/)) return dataView('holdings', { measure: 'gain', ...part, year: null });
  if (has(/spread|share of|concentrat|allocation|worth|portfolio|value/)) return dataView('holdings', { ...part, year: null });
  if (has(/holding|position|gain|perform/)) return dataView('holdings', { measure: 'gain_pct', ...part, year: null });

  // A short follow-up, such as "by year" or "in AUD", changes the view on screen
  if (current && Object.keys(part).length) {
    if (current.kind === 'view') return dataView(current.source, { ...current, sort: undefined, limit: null, ...part });
    if (current.kind === 'cover') return { ...current, ...(year && { year }), ...(show && { show }), ...(currency && { currency }) };
    if (current.kind === 'stock' && currency) return { ...current, currency };
  }
  return null;
}
