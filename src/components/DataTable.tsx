'use client';

import { Pagination } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { useLayoutEffect, useRef, useState } from 'react';
import type { Row } from '@/prism/engine';

const PER_PAGE = 15;

export function DataTable({ columns, rows, page: wanted, onPage, onStock }: { columns: string[]; rows: Row[]; page: number; onPage: (page: number) => void; onStock: (ticker: string) => void }) {
  const [height, setHeight] = useState<number>();
  const phone = useMediaQuery('(max-width: 40em)');
  const box = useRef<HTMLDivElement>(null);
  const pages = Math.ceil(rows.length / PER_PAGE), page = Math.min(wanted, Math.max(1, pages)), from = (page - 1) * PER_PAGE;
  const shown = rows.slice(from, from + PER_PAGE);

  // The last page is often short: keep the first page's height so the page buttons stay where they are
  useLayoutEffect(() => {
    if (page === 1 && pages > 1) setHeight(box.current?.offsetHeight);
  }, [page, pages]);

  // On a phone the page buttons sit below the screen's first view: go back to the top of the table
  function turnTo(next: number) {
    onPage(next);
    if ((box.current?.getBoundingClientRect().top ?? 76) < 76) box.current?.scrollIntoView();
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="scroll" ref={box} style={{ minHeight: page > 1 ? height : undefined }}>
        <table className={`table${columns.length === 2 ? ' detail' : ''}`}>
          <thead><tr>{columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
          <tbody>
            {shown.map((row, i) => (
              <tr key={from + i}>
                <th scope="row">{row.ticker ? <button type="button" className="link" onClick={() => onStock(row.ticker!)}>{row.head}</button> : row.head}</th>
                {row.cells.map((cell, k) => <td key={k} className={cell.tone}>{cell.text}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="pager">
          <span className="muted small" aria-live="polite">{from + 1}–{from + shown.length} of {rows.length.toLocaleString('en-GB')}</span>
          <Pagination total={pages} value={page} onChange={turnTo} size={34} siblings={phone ? 0 : 1} boundaries={1} getControlProps={(control) => ({ 'aria-label': control === 'previous' ? 'Previous page' : 'Next page' })} getItemProps={(n) => ({ 'aria-label': `Page ${n}` })} />
        </div>
      )}
    </div>
  );
}
