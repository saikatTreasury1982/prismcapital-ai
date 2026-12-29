'use client';

import { Button } from '@mantine/core';
import { useState } from 'react';
import type { Row } from '@/prism/engine';

const FIRST = 50;

export function DataTable({ columns, rows, onStock }: { columns: string[]; rows: Row[]; onStock: (ticker: string) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, FIRST);
  return (
    <div className="stack">
      <div className="scroll">
        <table className={`table${columns.length === 2 ? ' detail' : ''}`}>
          <thead><tr>{columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
          <tbody>
            {shown.map((row, i) => (
              <tr key={i}>
                <th scope="row">{row.ticker ? <button type="button" className="link" onClick={() => onStock(row.ticker!)}>{row.head}</button> : row.head}</th>
                {row.cells.map((cell, k) => <td key={k} className={cell.tone}>{cell.text}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > shown.length && <div><Button variant="default" onClick={() => setAll(true)}>Show all {rows.length}</Button></div>}
    </div>
  );
}
