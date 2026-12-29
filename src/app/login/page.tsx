'use client';

import { Button, Card, PasswordInput } from '@mantine/core';
import { useState } from 'react';
import { Brand } from '@/components/Brand';

export default function LoginPage() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
      if (response.ok) return window.location.assign('/');
      setError((await response.json()).error);
    } catch {
      setError('No connection. Please try again.');
    }
    setBusy(false);
  }

  return (
    <div className="page">
      <main className="wrap" style={{ maxWidth: 440, paddingTop: '16vh' }}>
        <Card>
          <form onSubmit={signIn} className="stack" style={{ gap: 20 }}>
            <Brand />
            <PasswordInput label="Password" size="md" value={password} onChange={(e) => setPassword(e.currentTarget.value)} error={error} autoComplete="current-password" autoFocus required />
            <Button type="submit" loading={busy}>Sign in</Button>
          </form>
        </Card>
      </main>
    </div>
  );
}
