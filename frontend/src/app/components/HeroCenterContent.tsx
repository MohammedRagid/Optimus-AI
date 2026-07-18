'use client';

import { useState } from 'react';
import ChatInput from './ChatInput';
import SuggestionChips from './SuggestionChips';

interface HeroCenterContentProps {
  onOpenChat?: (initialMessage?: string) => void;
}

export default function HeroCenterContent({ onOpenChat }: HeroCenterContentProps) {
  const [inputValue, setInputValue] = useState('');

  const handleSend = () => {
    if (inputValue.trim() && onOpenChat) {
      onOpenChat(inputValue.trim());
    }
  };

  const handleChipSelect = (val: string) => {
    setInputValue(val);
    if (onOpenChat) onOpenChat(val);
  };

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col items-center gap-6 text-center">
<h1
        className="font-serif text-primary fade-in-up"
        style={{
          fontSize: 'clamp(2.4rem, 6vw, 3.8rem)',
          fontWeight: 400,
          letterSpacing: '-0.02em',
          lineHeight: 1.1,
          animationDelay: '0.35s',
        }}
      >
        Intelligent Multi-Agent Customer Support
      </h1>

      <div className="w-full fade-in-up" style={{ animationDelay: '0.5s' }}>
        <ChatInput value={inputValue} onChange={setInputValue} onSend={handleSend} />
      </div>

      <div className="fade-in-up" style={{ animationDelay: '0.65s' }}>
        <SuggestionChips onSelect={handleChipSelect} />
      </div>
    </div>
  );
}
