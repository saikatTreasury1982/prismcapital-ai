'use client';

import { useState } from 'react';
import type { Chart } from '@/prism/engine';

const GAIN = 'var(--pr-gain)', LOSS = 'var(--pr-loss)', MAIN = 'var(--tw-primary)';
const colour = (signed: boolean, value: number) => (signed ? (value < 0 ? LOSS : GAIN) : MAIN);
const css = (c: string, more: React.CSSProperties) => ({ '--c': c, ...more }) as React.CSSProperties;

export function ChartView({ chart, title, onStock }: { chart: Chart; title: string; onStock: (ticker: string) => void }) {
  if (chart.kind === 'bar') return <Bars chart={chart} onStock={onStock} />;
  if (chart.kind === 'col') return <Columns chart={chart} />;
  return <Line chart={chart} title={title} />;
}

function Bars({ chart, onStock }: { chart: Extract<Chart, { kind: 'bar' }>; onStock: (ticker: string) => void }) {
  const high = Math.max(0, ...chart.items.map((i) => i.value)), low = Math.min(0, ...chart.items.map((i) => i.value));
  const span = high - low || 1, zero = (-low / span) * 100;
  return (
    <div className="bars">
      {chart.items.map((item) => {
        const width = (Math.abs(item.value) / span) * 100, negative = item.value < 0;
        return (
          <div className="bar-row" key={item.label}>
            {item.ticker ? <button type="button" className="link" onClick={() => onStock(item.ticker!)}>{item.label}</button> : <strong>{item.label}</strong>}
            <div className="trough">
              <div className="fill" style={css(colour(chart.signed, item.value), { left: `${negative ? zero - width : zero}%`, width: `${width}%`, borderRadius: negative ? '999px 2px 2px 999px' : zero ? '2px 999px 999px 2px' : 999 })} />
              <div className="zero" style={{ left: `${zero}%` }} />
            </div>
            <span className={chart.signed ? (negative ? 'loss' : item.value > 0 ? 'gain' : '') : ''}>{item.text}</span>
          </div>
        );
      })}
    </div>
  );
}

function Columns({ chart }: { chart: Extract<Chart, { kind: 'col' }> }) {
  const [hover, setHover] = useState<number | null>(null);
  const { items } = chart, n = items.length, many = n > 12, flows = items.some((i) => i.below != null);
  const up = Math.max(0, ...items.map((i) => i.value)), down = Math.max(0, ...items.map((i) => Math.max(-i.value, i.below ?? 0)));
  const height = 210, unit = height / (up + down || 1), room = many ? 6 : 28, every = Math.ceil(n / 12);
  const at = items[hover ?? n - 1];
  return (
    <div>
      <div className="readout" aria-hidden="true">
        <strong>{at.label}</strong>
        <span>{flows && <i style={{ background: MAIN }} />}{flows ? 'Deposits ' : ''}<strong>{at.text}</strong></span>
        {flows && <span><i style={{ background: LOSS }} />Withdrawals <strong>{at.belowText || '$0'}</strong></span>}
      </div>
      <div className={`cols${many ? ' many' : ''}`} onMouseLeave={() => setHover(null)}>
        {items.map((item, i) => {
          const below = item.below ?? Math.max(0, -item.value), above = Math.max(0, item.value);
          const label = (value: string, brief: string) => !many && <span className="col-text"><span className="wide">{value}</span>{n <= 8 && <span className="narrow">{brief}</span>}</span>;
          return (
            <div className="col" key={item.label} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              <div className="up" style={{ height: up * unit + room }}>
                {item.value >= 0 && label(item.text, item.short)}
                <div className="fill" style={css(chart.signed ? GAIN : MAIN, { height: above * unit, borderRadius: '4px 4px 0 0' })} />
              </div>
              {down > 0 && (
                <div style={{ height: down * unit + room }}>
                  <div className="fill" style={css(LOSS, { height: below * unit, borderRadius: '0 0 4px 4px' })} />
                  {below > 0 && label(item.belowText ?? item.text, item.below != null ? '' : item.short)}
                </div>
              )}
              <span className="col-label muted">{i % every === 0 && item.label.split(' ').map((part) => <span key={part} style={{ display: 'block', lineHeight: 1.25 }}>{part}</span>)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Line({ chart, title }: { chart: Extract<Chart, { kind: 'line' }>; title: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const { items } = chart, n = items.length, values = items.map((i) => i.value);
  const step = [0.005, 0.01, 0.02, 0.05, 0.1].find((s) => (Math.max(...values) - Math.min(...values)) / s <= 6) ?? 0.2;
  const low = Math.floor(Math.min(...values) / step) * step, high = Math.max(low + step, Math.ceil(Math.max(...values) / step) * step);
  const x = (i: number) => ((i + 0.5) / n) * 100, y = (v: number) => (1 - (v - low) / (high - low)) * 100;
  const at = Math.min(hover ?? n - 1, n - 1), every = Math.ceil(n / 8);
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step);
  return (
    <div>
      <div className="readout" aria-hidden="true"><strong>{items[at].label}</strong><span>{chart.name} <strong>{items[at].text}</strong></span></div>
      <div className="line" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => <div className="tick" key={t} style={{ top: `${y(t)}%` }}><span className="muted">{chart.tick(t)}</span></div>)}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={title}>
          <path d={items.map((item, i) => `${i ? 'L' : 'M'}${x(i)} ${y(item.value)}`).join(' ')} fill="none" stroke={MAIN} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="cursor" style={{ left: `${x(at)}%` }} />
        <div className="dot" style={{ left: `${x(at)}%`, top: `${y(items[at].value)}%` }} />
        <div className="bands">{items.map((item, i) => <div key={item.label} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />)}</div>
      </div>
      <div className="line-labels muted">{items.map((item, i) => <span key={item.label}>{i % every === 0 ? item.label : ''}</span>)}</div>
    </div>
  );
}
