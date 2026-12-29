'use client';

import { Button } from '@mantine/core';
import { useState } from 'react';

export function AskBar({ label, placeholder, button, disabled, onAsk }: { label: string; placeholder: string; button: string; disabled?: boolean; onAsk: (question: string) => void }) {
  const [text, setText] = useState('');
  return (
    <form
      className="ask"
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim() || disabled) return;
        onAsk(text.trim());
        setText('');
      }}
    >
      <input aria-label={label} placeholder={placeholder} value={text} maxLength={500} onChange={(e) => setText(e.currentTarget.value)} enterKeyHint="send" suppressHydrationWarning />
      <Button type="submit">{button}</Button>
    </form>
  );
}
