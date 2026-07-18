'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  MessageSquare, Trash2, RefreshCw, AlertCircle, Clock,
  ExternalLink, Search, ChevronRight,
} from 'lucide-react';
import { listConversations, deleteConversation, ConversationSummary } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { StartupState } from '@/components/ui/StartupState';

function timeAgo(iso: string): string {
  const normalized = /Z|[+-]\d{2}:\d{2}$/.test(iso) ? iso : iso + 'Z';
  const diff = Date.now() - new Date(normalized).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(normalized).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function groupByDate(conversations: ConversationSummary[]): { label: string; items: ConversationSummary[] }[] {
  const now = Date.now();
  const groups: Record<string, ConversationSummary[]> = {};
  for (const c of conversations) {
    const norm = /Z|[+-]\d{2}:\d{2}$/.test(c.updated_at) ? c.updated_at : c.updated_at + 'Z';
    const diff = now - new Date(norm).getTime();
    const d = Math.floor(diff / 86400000);
    const label = d === 0 ? 'Today' : d === 1 ? 'Yesterday' : d < 7 ? 'This week' : d < 30 ? 'This month' : 'Older';
    if (!groups[label]) groups[label] = [];
    groups[label].push(c);
  }
  const order = ['Today', 'Yesterday', 'This week', 'This month', 'Older'];
  return order.filter((l) => groups[l]).map((label) => ({ label, items: groups[label] }));
}

interface HistoryPanelProps {
  onOpenConversation?: (conversationId: string) => void;
}

export default function HistoryPanel({ onOpenConversation }: HistoryPanelProps) {
  const { token } = useAuth();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true); setError(null); setIsStarting(false);
    try { setConversations(await listConversations(token)); }
    catch (e: any) {
      if (e?.isStarting) { setIsStarting(true); }
      else { setError('Could not load history.'); }
    }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  const openConversation = async (id: string) => {
    if (!token) return;
    setLoadingId(id);
    try { onOpenConversation?.(id); }
    catch (e: any) { setError(e.message ?? 'Failed to open conversation.'); }
    finally { setLoadingId(null); }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!token) return;
    setDeletingId(id);
    try {
      await deleteConversation(token, id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
    } catch (e: any) { setError(e.message ?? 'Delete failed.'); }
    finally { setDeletingId(null); }
  };

  if (!token) return (
    <div className="flex flex-col items-center justify-center h-56 gap-4">
      <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: 'rgba(27,43,75,0.05)', border: '1px solid rgba(27,43,75,0.08)' }}>
        <AlertCircle className="w-6 h-6" style={{ color: '#5A7090' }} />
      </div>
      <div className="text-center">
        <p className="text-sm font-bold" style={{ color: '#1B2B4B' }}>Not signed in</p>
        <p className="text-[12px] mt-1" style={{ color: '#4A6080' }}>Sign in to view history.</p>
      </div>
    </div>
  );

  if (loading) return (
    <div className="space-y-3">
      {/* Search skeleton */}
      <div className="h-10 rounded-xl animate-pulse" style={{ background: 'rgba(255,255,255,0.6)' }} />
      {[...Array(5)].map((_, i) => (
        <div key={i} className="h-16 rounded-2xl animate-pulse" style={{ background: 'rgba(255,255,255,0.6)', animationDelay: `${i * 60}ms` }} />
      ))}
    </div>
  );

  if (isStarting) return <StartupState onRetry={load} />;

  if (error) return (
    <div className="flex flex-col items-center gap-4 py-14">
      <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.12)' }}>
        <AlertCircle className="w-6 h-6" style={{ color: '#EF4444' }} />
      </div>
      <div className="text-center">
        <p className="text-sm font-semibold" style={{ color: '#1B2B4B' }}>Something went wrong</p>
        <p className="text-[12px] mt-1" style={{ color: '#4A6080' }}>{error}</p>
      </div>
      <button
        onClick={load}
        className="text-xs font-bold px-4 py-2 rounded-xl transition-all hover:scale-105"
        style={{ background: 'rgba(74,127,165,0.1)', color: '#4A7FA5', border: '1px solid rgba(74,127,165,0.15)' }}
      >
        Try again
      </button>
    </div>
  );

  const filtered = query.trim()
    ? conversations.filter((c) => c.title.toLowerCase().includes(query.toLowerCase()))
    : conversations;

  const groups = groupByDate(filtered);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-black" style={{ color: '#1B2B4B' }}>Conversations</h2>
          <p className="text-[11px] mt-0.5 font-medium" style={{ color: '#4A6080' }}>
            {conversations.length} total
          </p>
        </div>
        <button
          onClick={load}
          className="w-8 h-8 flex items-center justify-center rounded-xl transition-all hover:scale-110 active:scale-95"
          title="Refresh"
          style={{ background: 'rgba(74,127,165,0.08)', color: '#4A7FA5' }}
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none" style={{ color: '#4A6080' }} />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search conversations…"
          className="w-full pl-9 pr-4 py-2.5 rounded-xl text-[13px] font-medium outline-none transition-all"
          style={{
            background: 'rgba(255,255,255,0.75)',
            border: '1px solid rgba(27,43,75,0.1)',
            color: '#1B2B4B',
            boxShadow: '0 1px 4px rgba(27,43,75,0.05)',
          }}
          onFocus={(e) => (e.currentTarget.style.boxShadow = '0 0 0 3px rgba(74,127,165,0.12), 0 1px 4px rgba(27,43,75,0.05)')}
          onBlur={(e) => (e.currentTarget.style.boxShadow = '0 1px 4px rgba(27,43,75,0.05)')}
        />
      </div>

      {/* Empty state */}
      {conversations.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-48 gap-4">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: 'rgba(74,127,165,0.06)', border: '1px solid rgba(74,127,165,0.1)' }}>
            <MessageSquare className="w-6 h-6" style={{ color: '#5A7090' }} />
          </div>
          <div className="text-center">
            <p className="text-sm font-bold" style={{ color: '#1B2B4B' }}>No conversations yet</p>
            <p className="text-[12px] mt-1" style={{ color: '#4A6080' }}>Start chatting to see your history here.</p>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-36 gap-3">
          <Search className="w-8 h-8" style={{ color: '#5A7090' }} />
          <p className="text-sm font-medium" style={{ color: '#4A6080' }}>No results for "{query}"</p>
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map(({ label, items }) => (
            <div key={label}>
              <p className="text-[10px] font-black uppercase tracking-[0.14em] mb-2 px-1" style={{ color: '#5A7090' }}>{label}</p>
              <div className="space-y-1.5">
                {items.map((conv) => (
                  <div
                    key={conv.id}
                    onClick={() => openConversation(conv.id)}
                    className="group flex items-center gap-3 px-4 py-3.5 rounded-2xl cursor-pointer transition-all duration-150"
                    style={{
                      background: 'rgba(255,255,255,0.7)',
                      border: '1px solid rgba(255,255,255,0.9)',
                      boxShadow: '0 1px 4px rgba(27,43,75,0.04)',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = 'rgba(255,255,255,0.95)';
                      e.currentTarget.style.boxShadow = '0 4px 12px rgba(27,43,75,0.08)';
                      e.currentTarget.style.transform = 'translateY(-1px)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = 'rgba(255,255,255,0.7)';
                      e.currentTarget.style.boxShadow = '0 1px 4px rgba(27,43,75,0.04)';
                      e.currentTarget.style.transform = 'translateY(0)';
                    }}
                  >
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ background: 'rgba(74,127,165,0.08)' }}
                    >
                      {loadingId === conv.id
                        ? <RefreshCw className="w-3.5 h-3.5 animate-spin" style={{ color: '#4A7FA5' }} />
                        : <MessageSquare className="w-3.5 h-3.5" style={{ color: '#4A7FA5' }} />}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold truncate" style={{ color: '#1B2B4B' }}>{conv.title}</p>
                      <p className="text-[11px] mt-0.5 flex items-center gap-1 font-medium" style={{ color: '#4A6080' }}>
                        <Clock className="w-2.5 h-2.5" />
                        {timeAgo(conv.updated_at)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        onClick={(e) => handleDelete(e, conv.id)}
                        className="w-7 h-7 flex items-center justify-center rounded-lg opacity-0 group-hover:opacity-100 transition-all duration-150"
                        style={{ color: '#EF4444' }}
                        title="Delete"
                        onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(239,68,68,0.08)')}
                        onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                      >
                        {deletingId === conv.id
                          ? <RefreshCw className="w-3 h-3 animate-spin" />
                          : <Trash2 className="w-3 h-3" />}
                      </button>
                      <ChevronRight
                        className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity duration-150 -translate-x-1 group-hover:translate-x-0"
                        style={{ color: '#4A6080', transition: 'all 0.15s' }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
