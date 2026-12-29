import type { Currency } from './spec.ts';

const MINUS = '−';
const CODE: Record<Currency, string> = { USD: 'US$', AUD: 'A$' };
const num = (x: number, places: number) =>
  Math.abs(x).toLocaleString('en-GB', { minimumFractionDigits: places, maximumFractionDigits: places });

/** US$1,234 in sentences and headline figures; $1,234 inside charts and tables, where the subtitle names the currency. */
export const money = (x: number, currency: Currency, places = 0) => `${roundsToZero(x, places) ? '' : x < 0 ? MINUS : ''}${CODE[currency]}${num(x, places)}`;
export const plain = (x: number, places = 0) => `${roundsToZero(x, places) ? '' : x < 0 ? MINUS : ''}$${num(x, places)}`;
export const signed = (x: number, places = 0) => `${roundsToZero(x, places) ? '' : x < 0 ? MINUS : '+'}$${num(x, places)}`;
export const signedMoney = (x: number, currency: Currency) => `${roundsToZero(x, 0) ? '' : x < 0 ? MINUS : '+'}${CODE[currency]}${num(x, 0)}`;
export const percent = (x: number, places = 1) => `${roundsToZero(x, places) ? '' : x < 0 ? MINUS : ''}${num(x, places)}%`;
export const signedPercent = (x: number, places = 1) => `${roundsToZero(x, places) ? '' : x < 0 ? MINUS : '+'}${num(x, places)}%`;
export const quantity = (x: number) => x.toLocaleString('en-GB', { maximumFractionDigits: 4 });
export const day = (iso: string | null | undefined) =>
  iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '–';
export const short = (x: number) =>
  `${x < 0 ? MINUS : ''}$${Math.abs(x) >= 10_000 ? `${Math.round(Math.abs(x) / 1000)}k` : Math.abs(x) >= 1000 ? `${(Math.abs(x) / 1000).toFixed(1)}k` : num(x, 0)}`;
export const held = (days: number) =>
  days < 1 ? 'Same day' : days < 60 ? `${days} day${days === 1 ? '' : 's'}` : days < 730 ? `${Math.round(days / 30.44)} months` : `${(days / 365.25).toFixed(1)} years`;

/** "Philip Morris International Inc." reads better as "Philip Morris International". */
export const shortName = (name: string) => name.replace(/,?\s+(Inc|Incorporated|Corp|Corporation|Ltd|Limited|Plc|SE|SA|NV|AG|Co)\.?$/i, '');

function roundsToZero(x: number, places: number) {
  return Math.abs(x) < 0.5 * 10 ** -places;
}
