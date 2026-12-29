'use client';

import './login.css';
import { Button, PasswordInput } from '@mantine/core';
import { useRef, useState } from 'react';
import { PrismMark } from '@/components/Brand';

/** Light enters on the left, passes through a large copy of the icon and fans out on the right. */
function Art() {
  const fade = (id: string, from: number, to: number, down = false) => (
    <linearGradient id={id} x1="0" y1="0" x2={down ? 0 : 1} y2={down ? 1 : 0}>
      <stop stopColor="var(--tw-primary)" stopOpacity={from} /><stop offset="1" stopColor="var(--tw-primary)" stopOpacity={to} />
    </linearGradient>
  );
  return (
    <svg className="door-art" viewBox="0 0 1600 1000" aria-hidden="true">
      <defs>{fade('light-in', 0, 0.5)}{fade('light-out', 0.42, 0)}{fade('glass', 0.75, 0.12, true)}</defs>
      <path className="beam-in" d="M0 640 L800 470 L800 494 L0 676 Z" fill="url(#light-in)" />
      <g className="beam-out">
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M${1052 + i * 9} ${420 + i * 34} L1600 ${215 + i * 128} L1600 ${315 + i * 128} L${1060 + i * 9} ${450 + i * 34} Z`} fill="url(#light-out)" opacity={1 - i * 0.15} />
        ))}
      </g>
      <g transform="translate(264 104) scale(16)" fill="url(#glass)">
        <path d="M4 56 L21 36.2 V56 Z" opacity=".45" />
        <path d="M24.5 56 V32.1 L38 16.3 V56 Z" opacity=".7" />
        <path d="M41.5 56 V12.3 L46 7 L60 56 Z" />
      </g>
    </svg>
  );
}

export default function LoginPage() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
      if (response.ok) return window.location.assign('/');
      setError((await response.json()).error);
    } catch {
      setError('Connection failed. Please try again.');
    }
    setBusy(false);
    field.current?.select(); // ready to type it again
  }

  return (
    <main className="door">
      <Art />
      <div className={`door-card${error ? ' wrong' : ''}`}>
        <div className="door-head">
          <PrismMark size={52} />
          <h1>Prism Capital</h1>
          <p className="muted">Portfolio analysis and planning</p>
        </div>
        <form onSubmit={signIn}>
          <input type="text" name="username" autoComplete="username" value="Prism Capital" readOnly hidden /> {/* password managers save under this name */}
          <PasswordInput ref={field} name="password" aria-label="Password" placeholder="Password" size="md" value={password} onChange={(e) => setPassword(e.currentTarget.value)} error={error} autoComplete="current-password" autoFocus required />
          <Button type="submit" size="md" fullWidth loading={busy}>Sign in</Button>
        </form>
        <p className="muted small" style={{ textAlign: 'center' }}>You stay signed in on this device for 30 days.</p>
      </div>
    </main>
  );
}
