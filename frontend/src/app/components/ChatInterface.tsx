'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Image from 'next/image';
import Icon from '@/components/ui/AppIcon';
import {
  sendChatMessage, ChatMessage, AgentLabel,
  listConversations, getConversation, deleteConversation,
  ConversationSummary, submitFeedback, ApiError,
} from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  agent?: AgentLabel;
  agents?: AgentLabel[];
  isError?: boolean;
  isStartingUp?: boolean;
  retryText?: string;
}

const AGENT_LABELS: Record<AgentLabel, { label: string; color: string }> = {
  billing:      { label: 'Billing',       color: 'rgba(74,160,120,0.15)'  },
  technical:    { label: 'Technical',     color: 'rgba(74,127,200,0.15)'  },
  product:      { label: 'Product',       color: 'rgba(180,100,200,0.15)' },
  complaint:    { label: 'Complaint',     color: 'rgba(220,140,60,0.15)'  },
  escalation:   { label: 'Escalation',   color: 'rgba(220,80,80,0.15)'   },
  out_of_scope: { label: 'Out of Scope', color: 'rgba(150,150,150,0.15)' },
  refund:       { label: 'Refund',        color: 'rgba(240,180,50,0.15)'  },
  faq:          { label: 'FAQ',           color: 'rgba(80,200,200,0.15)'  },
};

interface ChatInterfaceProps {
  onClose: () => void;
  initialMessage?: string;
  initialConversationId?: string;
}

export default function ChatInterface({ onClose, initialMessage, initialConversationId }: ChatInterfaceProps) {
  const { token } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [showSidebar, setShowSidebar] = useState(false);
  const [feedbackGiven, setFeedbackGiven] = useState<Record<string, 'helpful' | 'not_helpful'>>({});
  const [copied, setCopied] = useState<Record<string, boolean>>({});

  // ── Voice state ─────────────────────────────────────────────────────────────
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const initialSent = useRef(false);
  const isNewChat = useRef(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 180) + 'px';
  }, [input]);

  const loadConversations = useCallback(async () => {
    if (!token) return;
    try {
      const list = await listConversations(token);
      setConversations(list);
    } catch { /* silent */ }
  }, [token]);

  useEffect(() => { void loadConversations(); }, [loadConversations]);

  const buildHistory = (msgs: Message[]): ChatMessage[] =>
    msgs.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', content: m.content }));

  // ── Voice input ─────────────────────────────────────────────────────────────
  const toggleVoice = useCallback(() => {
    setVoiceError(null);

    const SpeechRecognition =
      (window as typeof window & { SpeechRecognition?: typeof window.SpeechRecognition; webkitSpeechRecognition?: typeof window.SpeechRecognition }).SpeechRecognition ||
      (window as typeof window & { webkitSpeechRecognition?: typeof window.SpeechRecognition }).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceError('Speech recognition not supported in this browser. Try Chrome or Edge.');
      return;
    }

    // Stop if already listening
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false; // final only — prevents duplicates
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      setIsListening(true);
      setVoiceError(null);
    };

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      // Only process the single final result
      const transcript = event.results[0][0].transcript.trim();
      if (transcript) {
        setInput((prev) => {
          const base = prev.trim();
          return base ? `${base} ${transcript}` : transcript;
        });
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
      setTimeout(() => textareaRef.current?.focus(), 50);
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      setIsListening(false);
      recognitionRef.current = null;
      if (event.error === 'not-allowed') {
        setVoiceError('Microphone access denied. Please allow microphone in browser settings.');
      } else if (event.error === 'no-speech') {
        setVoiceError('No speech detected. Try again.');
      } else if (event.error !== 'aborted') {
        setVoiceError('Voice input error. Please try again.');
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  }, [isListening]);

  // Cleanup on unmount
  useEffect(() => {
    return () => { recognitionRef.current?.stop(); };
  }, []);

  // ── Chat logic (unchanged) ───────────────────────────────────────────────────
  const sendMessage = useCallback(async (text: string, currentMessages: Message[]) => {
    setIsLoading(true);
    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: text };
    const updated = [...currentMessages, userMsg];
    setMessages(updated);

    try {
      const history = buildHistory(updated);
      const res = await sendChatMessage(history, conversationId, token ?? undefined);
      const assistantMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: res.reply,
        agent: res.agent,
        agents: res.agents,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      if (res.conversation_id) {
        setConversationId(res.conversation_id);
        void loadConversations();
      }
    } catch (err) {
      const isStarting = err instanceof ApiError && err.isStarting;
      const errorMsg = isStarting
        ? 'Optimus AI is starting up… This usually takes 1–2 minutes. Please try again shortly.'
        : err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.';
      const errorBubble: Message = {
        id: (Date.now() + 2).toString(),
        role: 'assistant',
        content: errorMsg,
        isError: !isStarting,
        isStartingUp: isStarting,
        retryText: text,
      };
      setMessages((prev) => [...prev, errorBubble]);
    } finally {
      setIsLoading(false);
    }
  }, [conversationId, token, loadConversations]);

  useEffect(() => {
    if (initialMessage && !initialSent.current && !isNewChat.current) {
      initialSent.current = true;
      void sendMessage(initialMessage, []);
    }
  }, [initialMessage, sendMessage]);

  const initialConvLoaded = useRef(false);
  useEffect(() => {
    if (initialConversationId && !initialConvLoaded.current && token) {
      initialConvLoaded.current = true;
      void handleLoadConversation(initialConversationId);
    }
  }, [initialConversationId, token]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    // Stop voice if still listening
    if (isListening) recognitionRef.current?.stop();
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    void sendMessage(trimmed, messages);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handleNewChat = () => {
    isNewChat.current = true;
    setMessages([]);
    setConversationId(undefined);
    setFeedbackGiven({});
    setCopied({});
    if (isListening) recognitionRef.current?.stop();
  };

  const handleCopy = (id: string, content: string) => {
    navigator.clipboard.writeText(content).then(() => {
      setCopied((prev) => ({ ...prev, [id]: true }));
      setTimeout(() => setCopied((prev) => ({ ...prev, [id]: false })), 2000);
    });
  };

  const handleLoadConversation = async (id: string) => {
    if (!token) return;
    setShowSidebar(false);
    try {
      const detail = await getConversation(token, id);
      const msgs: Message[] = detail.messages.map((m, i) => ({
        id: i.toString(),
        role: m.role === 'model' ? 'assistant' : 'user',
        content: m.content,
        agent: m.agent,
        agents: m.agents,
      }));
      setMessages(msgs);
      setConversationId(id);
    } catch { /* silent */ }
  };

  const handleDeleteConversation = async (id: string) => {
    if (!token) return;
    try {
      await deleteConversation(token, id);
      if (conversationId === id) handleNewChat();
      void loadConversations();
    } catch { /* silent */ }
  };

  const handleFeedback = async (msgId: string, type: 'helpful' | 'not_helpful') => {
    setFeedbackGiven((prev) => ({ ...prev, [msgId]: type }));
    await submitFeedback(type, conversationId ?? null, token);
  };

  return (
    <div className="fixed inset-0 z-40 flex chat-bg-wrapper">

      {/* Sidebar */}
      {showSidebar && (
        <aside
          className="flex-shrink-0 w-64 h-full flex flex-col"
          style={{
            background: 'rgba(255,255,255,0.55)',
            borderRight: '1px solid rgba(27,43,75,0.08)',
            backdropFilter: 'blur(20px)',
          }}
        >
          <div className="px-4 pt-5 pb-3" style={{ borderBottom: '1px solid rgba(27,43,75,0.08)' }}>
            <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: '#A8C0D0' }}>Conversations</p>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-0.5">
            <button
              onClick={handleNewChat}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-left transition-all"
              style={{ background: 'rgba(74,127,165,0.08)', color: '#1B2B4B' }}
            >
              <Icon name="PlusCircleIcon" size={14} variant="outline" />
              New Chat
            </button>
            {conversations.map((conv) => (
              <div key={conv.id} className="flex items-center gap-1 group">
                <button
                  onClick={() => handleLoadConversation(conv.id)}
                  className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs transition-all hover:bg-white/50 truncate"
                  style={{ color: conversationId === conv.id ? '#1B2B4B' : '#4A6080' }}
                >
                  <Icon name="ChatBubbleLeftIcon" size={12} variant="outline" className="flex-shrink-0" />
                  <span className="truncate">{conv.title}</span>
                </button>
                <button
                  onClick={() => handleDeleteConversation(conv.id)}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded text-red-400 hover:text-red-600 transition-all"
                  title="Delete"
                >
                  <Icon name="TrashIcon" size={11} variant="outline" />
                </button>
              </div>
            ))}
            {conversations.length === 0 && (
              <p className="text-xs text-center py-4" style={{ color: '#A8C0D0' }}>No history yet</p>
            )}
          </div>
        </aside>
      )}

      {/* Main chat area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header
          className="flex items-center justify-between px-5 py-4 flex-shrink-0"
          style={{
            borderBottom: '1px solid rgba(0,0,0,0.08)',
            backgroundColor: 'rgba(238,237,228,0.55)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center rounded-full text-gray-500 hover:text-gray-800 hover:bg-black/8 transition-colors duration-200 focus:outline-none"
              aria-label="Back to home"
            >
              <Icon name="ArrowLeftIcon" size={18} variant="outline" />
            </button>
            <Image
              src="/assets/images/app_logo_128.png"
              alt="Optimus AI"
              width={28}
              height={28}
              style={{ borderRadius: '7px', flexShrink: 0 }}
            />
            <span className="font-serif text-xl font-light text-gray-800" style={{ fontStyle: 'italic' }}>
              Optimus AI
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowSidebar((s) => !s)}
              className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 px-3 py-1.5 rounded-full hover:bg-black/8 transition-colors duration-200 focus:outline-none"
            >
              <Icon name="Bars3Icon" size={14} variant="outline" />
              History
            </button>
            <button
              onClick={handleNewChat}
              className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 px-3 py-1.5 rounded-full hover:bg-black/8 transition-colors duration-200 focus:outline-none"
            >
              <Icon name="PencilSquareIcon" size={14} variant="outline" />
              New chat
            </button>
          </div>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-6">
          <div className="max-w-2xl mx-auto space-y-5">

            {messages.length === 0 && !isLoading && (
              <div className="flex flex-col items-center py-10 px-4">
                <div
                  className="w-16 h-16 rounded-2xl overflow-hidden mb-6 flex-shrink-0"
                  style={{
                    boxShadow: '0 8px 24px rgba(74,127,165,0.18)',
                    border: '1px solid rgba(74,127,165,0.15)',
                  }}
                >
                  <Image
                    src="/assets/images/app_logo.png"
                    alt="Optimus AI"
                    width={64}
                    height={64}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>

                <p className="font-serif text-3xl font-light text-center" style={{ color: '#1B2B4B', fontStyle: 'italic', letterSpacing: '-0.02em' }}>
                  How can I help?
                </p>
                <p className="text-sm text-center mt-2 max-w-xs leading-relaxed" style={{ color: '#1B2B4B' }}>
                  Ask about billing, technical support, products, or anything else.
                </p>

                <div className="flex flex-wrap gap-2 mt-8 justify-center max-w-sm">
                  {[
                    { label: '💳 Billing question', msg: 'I have a question about my bill' },
                    { label: '🔧 Technical issue', msg: 'I need help with a technical issue' },
                    { label: '📦 Track my order', msg: 'I want to track my order' },
                    { label: '↩️ Return & refunds', msg: 'How do I return a product?' },
                    { label: '🛠️ Product info', msg: 'Tell me about your products' },
                    { label: '📞 Talk to a human', msg: 'I want to speak with a human agent' },
                  ].map(({ label, msg }) => (
                    <button
                      key={label}
                      onClick={() => {
                        setInput(msg);
                        setTimeout(() => {
                          setInput('');
                          void sendMessage(msg, messages);
                        }, 0);
                      }}
                      className="px-4 py-2 rounded-full text-xs font-medium transition-all duration-200 hover:scale-105 active:scale-95"
                      style={{
                        background: 'rgba(255,255,255,0.85)',
                        color: '#4A6080',
                        border: '1px solid rgba(74,127,165,0.18)',
                        boxShadow: '0 2px 8px rgba(27,43,75,0.06)',
                        backdropFilter: 'blur(8px)',
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} items-start`}>

                {msg.role === 'assistant' && (
                  <div
                    className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mr-2.5 mt-1"
                    style={{ backgroundColor: 'rgba(27,43,75,0.08)' }}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="text-gray-600">
                      <path d="M12 2L2 7l10 5 10-5-10-5z" />
                      <path d="M2 17l10 5 10-5" />
                      <path d="M2 12l10 5 10-5" />
                    </svg>
                  </div>
                )}

                <div style={{ maxWidth: msg.role === 'assistant' ? '88%' : '78%', minWidth: 0 }}>

                  {msg.role === 'assistant' && (() => {
                    const activeAgents: AgentLabel[] = (msg.agents && msg.agents.length > 0)
                      ? msg.agents.filter((a) => AGENT_LABELS[a])
                      : (msg.agent && AGENT_LABELS[msg.agent] ? [msg.agent] : []);
                    if (activeAgents.length === 0) return null;
                    return (
                      <div className="flex flex-wrap gap-1 mb-1">
                        {activeAgents.map((a) => (
                          <span
                            key={a}
                            className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: AGENT_LABELS[a].color, color: '#1B2B4B' }}
                          >
                            {AGENT_LABELS[a].label} Agent
                          </span>
                        ))}
                      </div>
                    );
                  })()}

                  <div
                    className={`text-sm leading-relaxed ${msg.role === 'user' ? 'rounded-2xl rounded-br-sm' : 'rounded-2xl'}`}
                    style={{
                      display: 'block',
                      padding: '14px 18px',
                      boxSizing: 'border-box',
                      backgroundColor: msg.isStartingUp
                        ? 'rgba(235,245,255,0.97)'
                        : msg.isError
                          ? 'rgba(254,242,242,0.95)'
                          : msg.role === 'user'
                            ? 'rgba(45,45,45,0.88)'
                            : 'rgba(255,255,255,0.95)',
                      border: msg.isStartingUp
                        ? '1px solid rgba(74,127,165,0.25)'
                        : msg.isError
                          ? '1px solid rgba(239,68,68,0.2)'
                          : msg.role === 'assistant'
                            ? '1px solid rgba(0,0,0,0.08)'
                            : 'none',
                      boxShadow: msg.role === 'assistant' ? '0 2px 12px rgba(0,0,0,0.07)' : '0 1px 6px rgba(0,0,0,0.08)',
                      color: msg.isStartingUp ? '#2563A8' : msg.isError ? '#b91c1c' : msg.role === 'user' ? '#ffffff' : '#1B2B4B',
                      wordBreak: 'break-word',
                      overflowWrap: 'break-word',
                    }}
                  >
                    {msg.isStartingUp && (
                      <span
                        className="inline-block w-2 h-2 rounded-full mr-2 animate-pulse"
                        style={{ background: '#4A7FA5', verticalAlign: 'middle' }}
                      />
                    )}
                    {msg.content}
                    {(msg.isError || msg.isStartingUp) && msg.retryText && (
                      <button
                        onClick={() => {
                          setMessages((prev) => prev.filter((m) => m.id !== msg.id));
                          void sendMessage(msg.retryText!, messages.filter((m) => m.id !== msg.id));
                        }}
                        className="block mt-2 text-xs font-semibold underline"
                        style={{ color: msg.isStartingUp ? '#4A7FA5' : '#b91c1c' }}
                      >
                        {msg.isStartingUp ? 'Try again' : 'Retry'}
                      </button>
                    )}
                  </div>

                  {msg.role === 'assistant' && (
                    <div className="flex items-center gap-3 mt-2 ml-1">
                      <button
                        onClick={() => handleCopy(msg.id, msg.content)}
                        className={`p-1.5 rounded-full transition-colors ${
                          copied[msg.id]
                            ? 'text-emerald-600'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                        title="Copy response"
                      >
                        {copied[msg.id] ? (
                          <Icon name="CheckIcon" size={18} variant="outline" />
                        ) : (
                          <Icon name="ClipboardDocumentIcon" size={18} variant="outline" />
                        )}
                      </button>
                      <button
                        onClick={() => handleFeedback(msg.id, 'helpful')}
                        disabled={!!feedbackGiven[msg.id]}
                        className={`p-1.5 rounded-full transition-colors ${feedbackGiven[msg.id] === 'helpful' ? 'text-emerald-600' : 'text-gray-600 hover:text-gray-900'}`}
                        title="Helpful"
                      >
                        <Icon name="HandThumbUpIcon" size={20} variant="outline" />
                      </button>
                      <button
                        onClick={() => handleFeedback(msg.id, 'not_helpful')}
                        disabled={!!feedbackGiven[msg.id]}
                        className={`p-1.5 rounded-full transition-colors ${feedbackGiven[msg.id] === 'not_helpful' ? 'text-red-500' : 'text-gray-600 hover:text-gray-900'}`}
                        title="Not helpful"
                      >
                        <Icon name="HandThumbDownIcon" size={20} variant="outline" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex justify-start items-start">
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mr-2.5 mt-1"
                  style={{ backgroundColor: 'rgba(27,43,75,0.08)' }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="text-gray-600">
                    <path d="M12 2L2 7l10 5 10-5-10-5z" />
                    <path d="M2 17l10 5 10-5" />
                    <path d="M2 12l10 5 10-5" />
                  </svg>
                </div>
                <div
                  className="px-4 py-3 rounded-2xl rounded-tl-sm"
                  style={{ backgroundColor: 'rgba(255,255,255,0.82)', backdropFilter: 'blur(8px)', boxShadow: '0 1px 6px rgba(0,0,0,0.08)' }}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex gap-1 items-center" style={{ height: '20px' }}>
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          className="w-1.5 h-1.5 rounded-full"
                          style={{
                            backgroundColor: '#4A7FA5',
                            animation: `dotBounce 1.2s ease-in-out ${i * 0.2}s infinite`,
                          }}
                        />
                      ))}
                    </div>
                    <span
                      className="text-xs font-medium"
                      style={{ color: '#7A90A8', animation: 'fadeInOut 2s ease-in-out infinite' }}
                    >
                      Optimus AI is typing…
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Input area */}
        <div
          className="px-4 pb-6 pt-3 flex-shrink-0"
          style={{ backgroundColor: 'transparent' }}
        >
          <div className="max-w-2xl mx-auto">

            {/* Voice error */}
            {voiceError && (
              <p className="text-xs text-red-500 mb-2 ml-1">{voiceError}</p>
            )}

            {/* Listening indicator */}
            {isListening && (
              <div className="flex items-center gap-2 mb-2 ml-1">
                <span className="flex gap-0.5 items-end h-4">
                  {[0, 1, 2, 3].map((i) => (
                    <span
                      key={i}
                      className="w-0.5 rounded-full bg-red-400"
                      style={{
                        animation: `voiceBar 0.8s ease-in-out ${i * 0.15}s infinite alternate`,
                        minHeight: '4px',
                      }}
                    />
                  ))}
                </span>
                <span className="text-xs font-medium text-red-400">Listening… speak now</span>
                <button
                  onClick={toggleVoice}
                  className="text-xs text-gray-400 hover:text-gray-600 underline ml-1"
                >
                  stop
                </button>
              </div>
            )}

            <div
              className="flex items-end gap-3 px-4 py-3 rounded-2xl"
              style={{
                backgroundColor: 'rgba(255,255,255,0.82)',
                backdropFilter: 'blur(12px)',
                boxShadow: isListening
                  ? '0 2px 16px rgba(239,68,68,0.15), 0 0 0 1.5px rgba(239,68,68,0.3)'
                  : '0 2px 16px rgba(0,0,0,0.08), 0 0 0 1px rgba(0,0,0,0.06)',
                transition: 'box-shadow 0.2s ease',
              }}
            >
              {/* Mic button */}
              <button
                onClick={toggleVoice}
                disabled={isLoading}
                title={isListening ? 'Stop recording' : 'Voice input'}
                aria-label={isListening ? 'Stop recording' : 'Start voice input'}
                className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 focus:outline-none disabled:opacity-40"
                style={{
                  backgroundColor: isListening ? 'rgba(239,68,68,0.12)' : 'transparent',
                  color: isListening ? '#ef4444' : '#9a9994',
                  alignSelf: 'flex-end',
                  marginBottom: '2px',
                }}
              >
                {isListening ? (
                  /* Stop/square icon when recording */
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
                    <rect x="2" y="2" width="10" height="10" rx="2" />
                  </svg>
                ) : (
                  /* Mic icon */
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" y1="19" x2="12" y2="23" />
                    <line x1="8" y1="23" x2="16" y2="23" />
                  </svg>
                )}
              </button>

              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={isListening ? 'Listening…' : 'Ask anything…'}
                rows={1}
                className="flex-1 bg-transparent text-gray-800 placeholder-gray-400 text-sm font-sans resize-none focus:outline-none leading-relaxed"
                style={{
                  overflow: 'hidden',
                  minHeight: '24px',
                  maxHeight: '180px',
                }}
                disabled={isLoading}
              />

              <button
                onClick={handleSend}
                disabled={!input.trim() || isLoading}
                className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 focus:outline-none disabled:opacity-35 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: input.trim() && !isLoading ? '#2d2d2d' : '#9a9994',
                  alignSelf: 'flex-end',
                  marginBottom: '2px',
                }}
                aria-label="Send message"
              >
                <Icon name="ArrowUpIcon" size={15} variant="outline" className="text-white" />
              </button>
            </div>
            <p className="text-center text-xs text-gray-700 mt-2.5">
              OptimusAI · Intelligent Multi-Agent Customer Support
            </p>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes dotBounce {
          0%, 80%, 100% { transform: translateY(0); }
          40% { transform: translateY(-5px); }
        }
        @keyframes fadeInOut {
          0%, 100% { opacity: 0.5; }
          50% { opacity: 1; }
        }
        @keyframes voiceBar {
          from { height: 4px; }
          to { height: 14px; }
        }
        @keyframes chatBgFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .chat-bg-wrapper {
          background-color: rgb(238, 237, 228);
          animation: chatBgFadeIn 0.6s ease-out forwards;
        }
        .chat-bg-wrapper::before {
          content: '';
          position: fixed;
          inset: 0;
          z-index: -1;
          background-image: url('/assets/images/chat-bg.png');
          background-size: cover;
          background-position: center;
          background-repeat: no-repeat;
          background-attachment: fixed;

        }
        .chat-bg-wrapper::after {
          content: '';
          position: fixed;
          inset: 0;
          z-index: -1;
          background-color: rgba(238, 237, 228, 0.18);
        }
      `}</style>
    </div>
  );
}
