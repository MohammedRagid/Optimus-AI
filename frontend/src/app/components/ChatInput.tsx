'use client';

import { KeyboardEvent, useRef, useState, useCallback, useEffect } from 'react';
import Icon from '@/components/ui/AppIcon';

interface ChatInputProps {
  value: string;
  onChange: (val: string) => void;
  onSend?: () => void;
}

export default function ChatInput({ value, onChange, onSend }: ChatInputProps) {
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && value.trim()) onSend?.();
  };

  const handleSend = () => {
    if (value.trim()) onSend?.();
  };

  const toggleVoice = useCallback(() => {
    setVoiceError(null);

    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: typeof window.SpeechRecognition; webkitSpeechRecognition?: typeof window.SpeechRecognition }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: typeof window.SpeechRecognition }).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceError('Not supported. Try Chrome or Edge.');
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false; // final only — no duplicates
    recognition.lang = 'en-US';

    recognition.onstart = () => setIsListening(true);

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      // Take only the single final result
      const transcript = event.results[0][0].transcript.trim();
      if (transcript) {
        onChange(value ? `${value} ${transcript}` : transcript);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      setIsListening(false);
      recognitionRef.current = null;
      if (event.error === 'not-allowed') {
        setVoiceError('Mic access denied.');
      } else if (event.error === 'no-speech') {
        setVoiceError('No speech detected.');
      } else if (event.error !== 'aborted') {
        setVoiceError('Voice error. Try again.');
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  }, [isListening, value, onChange]);

  useEffect(() => () => { recognitionRef.current?.stop(); }, []);

  return (
    <div className="flex flex-col gap-1 w-full">
      {(voiceError || isListening) && (
        <div className="flex items-center gap-2 px-4">
          {isListening && (
            <>
              <span className="flex gap-0.5 items-end h-3">
                {[0,1,2,3].map((i) => (
                  <span
                    key={i}
                    className="w-0.5 rounded-full bg-red-400"
                    style={{ animation: `voiceBar 0.8s ease-in-out ${i * 0.15}s infinite alternate`, minHeight: '3px' }}
                  />
                ))}
              </span>
              <span className="text-xs text-red-400 font-medium">Listening…</span>
            </>
          )}
          {voiceError && <span className="text-xs text-red-400">{voiceError}</span>}
        </div>
      )}
      <div
        className="glass-input rounded-full flex items-center gap-3 px-4 py-3 md:py-3.5 w-full transition-all duration-300"
        style={isListening ? { boxShadow: '0 0 0 1.5px rgba(239,68,68,0.4)' } : {}}
      >
        {/* Mic button — replaces paperclip */}
        <button
          onClick={toggleVoice}
          className="flex-shrink-0 transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-full p-1"
          aria-label={isListening ? 'Stop recording' : 'Voice input'}
          type="button"
          style={{ color: isListening ? '#ef4444' : undefined }}
        >
          {isListening ? (
            <svg width="18" height="18" viewBox="0 0 14 14" fill="currentColor">
              <rect x="2" y="2" width="10" height="10" rx="2" />
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-muted-foreground hover:text-primary">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="23" />
              <line x1="8" y1="23" x2="16" y2="23" />
            </svg>
          )}
        </button>

        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isListening ? 'Listening…' : 'Describe your issue or ask a question...'}
          className="flex-1 bg-transparent text-primary placeholder-muted-foreground text-sm md:text-base font-sans font-normal focus:outline-none min-w-0"
          aria-label="Chat input"
        />

        <button
          onClick={handleSend}
          disabled={!value.trim()}
          className="send-btn flex-shrink-0 w-8 h-8 md:w-9 md:h-9 rounded-full flex items-center justify-center text-white disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          aria-label="Send message"
          type="button"
        >
          <Icon name="ArrowUpIcon" size={16} variant="outline" className="text-white" />
        </button>
      </div>
      <style>{`
        @keyframes voiceBar {
          from { height: 3px; }
          to { height: 12px; }
        }
      `}</style>
    </div>
  );
}
