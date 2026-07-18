'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { AnalyticsResponse, AccountStats, getAnalytics, getAccountStats } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { StartupState } from '@/components/ui/StartupState';
import {
  Users, MessageSquare, Zap, Activity, Database, Server,
  TrendingUp, Clock, RefreshCw, AlertCircle, CheckCircle,
  ArrowUpRight, Sparkles,
} from 'lucide-react';

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

const AGENT_CONFIG: Record<string, { color: string; gradient: string }> = {
  billing:      { color: '#10B981', gradient: 'linear-gradient(90deg, #6EE7B7, #10B981)' },
  technical:    { color: '#4A7FA5', gradient: 'linear-gradient(90deg, #7DB8DC, #4A7FA5)' },
  product:      { color: '#8B5CF6', gradient: 'linear-gradient(90deg, #C4B5FD, #8B5CF6)' },
  complaint:    { color: '#F59E0B', gradient: 'linear-gradient(90deg, #FCD34D, #F59E0B)' },
  escalation:   { color: '#EF4444', gradient: 'linear-gradient(90deg, #FCA5A5, #EF4444)' },
  out_of_scope: { color: '#7A90A8', gradient: 'linear-gradient(90deg, #A8BACC, #7A90A8)' },
};

function StatCard({ icon, label, value, sub, accent, trend }: {
  icon: React.ReactNode; label: string; value: string | number; sub?: string; accent?: string; trend?: string;
}) {
  const color = accent ?? '#4A7FA5';
  return (
    <div
      className="rounded-2xl p-5 flex flex-col gap-3 group relative overflow-hidden transition-all duration-300 hover:-translate-y-0.5"
      style={{
        background: 'rgba(255,255,255,0.8)',
        border: '1px solid rgba(255,255,255,0.95)',
        boxShadow: '0 2px 12px rgba(27,43,75,0.07), 0 1px 3px rgba(27,43,75,0.04)',
      }}
    >
      <div
        className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-2xl pointer-events-none"
        style={{ background: `radial-gradient(ellipse at top left, ${color}08 0%, transparent 70%)` }}
      />
      <div className="flex items-center justify-between">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center"
          style={{ background: `${color}15`, color }}
        >
          {icon}
        </div>
        {trend && (
          <span className="flex items-center gap-0.5 text-[10px] font-bold" style={{ color: '#10B981' }}>
            <ArrowUpRight className="w-3 h-3" />{trend}
          </span>
        )}
      </div>
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: '#4A6080' }}>{label}</p>
        <p className="text-[28px] font-black mt-0.5 tabular-nums leading-none" style={{ color: '#1B2B4B', fontVariantNumeric: 'tabular-nums' }}>{value}</p>
        {sub && <p className="text-[11px] mt-1.5 font-medium" style={{ color: '#4A6080' }}>{sub}</p>}
      </div>
    </div>
  );
}

function StatusDot({ ok }: { ok: boolean }) {
  return (
    <span className="relative flex w-2.5 h-2.5">
      {ok && <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-40" style={{ background: '#10B981' }} />}
      <span className="relative inline-flex rounded-full w-2.5 h-2.5" style={{ background: ok ? '#10B981' : '#EF4444' }} />
    </span>
  );
}

function StatusPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className="inline-flex items-center gap-2 text-[11px] font-semibold px-3 py-1.5 rounded-full"
      style={{
        background: ok ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.08)',
        color: ok ? '#10B981' : '#EF4444',
        border: `1px solid ${ok ? 'rgba(16,185,129,0.18)' : 'rgba(239,68,68,0.18)'}`,
      }}
    >
      <StatusDot ok={ok} />
      {label}
    </span>
  );
}

function AgentBars({ dist }: { dist: { agent: string; count: number }[] }) {
  const total = dist.reduce((s, a) => s + a.count, 0);
  if (!dist.length) return <p className="text-sm py-4 text-center" style={{ color: '#4A6080' }}>No queries yet.</p>;
  return (
    <div className="space-y-4">
      {dist.map((a, i) => {
        const pct = total ? Math.round((a.count / total) * 100) : 0;
        const cfg = AGENT_CONFIG[a.agent] ?? { color: '#4A7FA5', gradient: 'linear-gradient(90deg, #7DB8DC, #4A7FA5)' };
        return (
          <div key={a.agent} style={{ animationDelay: `${i * 60}ms` }}>
            <div className="flex justify-between items-center mb-2">
              <span className="text-[12px] font-semibold capitalize" style={{ color: '#1B2B4B' }}>
                {a.agent.replace('_', ' ')}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] tabular-nums font-medium" style={{ color: '#4A6080' }}>{a.count}</span>
                <span
                  className="text-[10px] font-black px-2 py-0.5 rounded-full tabular-nums"
                  style={{ background: `${cfg.color}12`, color: cfg.color }}
                >
                  {pct}%
                </span>
              </div>
            </div>
            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(27,43,75,0.06)' }}>
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, background: cfg.gradient, transition: 'width 0.9s cubic-bezier(0.34,1.1,0.64,1)' }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Card({ title, children, action, noPad }: { title: string; children: React.ReactNode; action?: React.ReactNode; noPad?: boolean }) {
  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{
        background: 'rgba(255,255,255,0.8)',
        border: '1px solid rgba(255,255,255,0.95)',
        boxShadow: '0 2px 12px rgba(27,43,75,0.07), 0 1px 3px rgba(27,43,75,0.04)',
      }}
    >
      <div className="px-5 py-3.5 flex items-center justify-between" style={{ borderBottom: '1px solid rgba(27,43,75,0.05)' }}>
        <p className="text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: '#4A6080' }}>{title}</p>
        {action}
      </div>
      <div className={noPad ? '' : 'px-5 py-4'}>{children}</div>
    </div>
  );
}

function LoadingShell() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="rounded-2xl p-5 h-28 animate-pulse" style={{ background: 'rgba(255,255,255,0.6)' }} />
        ))}
      </div>
      {[...Array(2)].map((_, i) => (
        <div key={i} className="rounded-2xl h-32 animate-pulse" style={{ background: 'rgba(255,255,255,0.6)' }} />
      ))}
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 py-14">
      <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.12)' }}>
        <AlertCircle className="w-6 h-6" style={{ color: '#EF4444' }} />
      </div>
      <div className="text-center">
        <p className="text-sm font-semibold" style={{ color: '#1B2B4B' }}>Something went wrong</p>
        <p className="text-xs mt-1" style={{ color: '#4A6080' }}>{message}</p>
      </div>
      <button
        onClick={onRetry}
        className="text-xs font-bold px-4 py-2 rounded-xl transition-all hover:scale-105"
        style={{ background: 'rgba(74,127,165,0.1)', color: '#4A7FA5', border: '1px solid rgba(74,127,165,0.15)' }}
      >
        Try again
      </button>
    </div>
  );
}

function SectionHeader({ title, sub, onRefresh }: { title: string; sub: string; onRefresh: () => void }) {
  return (
    <div className="flex items-start justify-between mb-5">
      <div>
        <h2 className="text-base font-black" style={{ color: '#1B2B4B' }}>{title}</h2>
        <p className="text-[11px] mt-0.5 font-medium" style={{ color: '#4A6080' }}>{sub}</p>
      </div>
      <button
        onClick={onRefresh}
        className="w-8 h-8 flex items-center justify-center rounded-xl transition-all hover:scale-110 active:scale-95"
        title="Refresh"
        style={{ background: 'rgba(74,127,165,0.08)', color: '#4A7FA5' }}
      >
        <RefreshCw className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function AdminDashboard({ token }: { token: string }) {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null); setIsStarting(false);
    try { setData(await getAnalytics(token)); }
    catch (e: any) {
      if (e?.isStarting) { setIsStarting(true); }
      else { setError('Could not load analytics.'); }
    }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  if (loading) return <LoadingShell />;
  if (isStarting) return <StartupState onRetry={load} />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  const mongoOk  = data.system_health.mongodb === 'connected';
  const chromaOk = data.system_health.chromadb.startsWith('ready');

  return (
    <div className="space-y-4">
      <SectionHeader title="Platform Overview" sub="Live analytics" onRefresh={load} />

      <div className="grid grid-cols-2 gap-3">
        <StatCard icon={<Users className="w-4 h-4" />} label="Total Users" value={data.total_users} accent="#8B5CF6" />
        <StatCard icon={<MessageSquare className="w-4 h-4" />} label="Conversations" value={data.total_conversations} sub={`${data.conversations_last_7d} this week`} />
        <StatCard icon={<Zap className="w-4 h-4" />} label="Messages" value={data.total_messages} accent="#F59E0B" />
        <StatCard icon={<TrendingUp className="w-4 h-4" />} label="Last 30 Days" value={data.conversations_last_30d} sub="conversations" accent="#10B981" />
      </div>

      <Card title="Customer Satisfaction">
        {data.satisfaction.total === 0 ? (
          <p className="text-sm py-2 text-center" style={{ color: '#4A6080' }}>No feedback collected yet.</p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-4xl font-black tabular-nums" style={{ color: '#1B2B4B' }}>{data.satisfaction.score_pct}%</p>
                <p className="text-[11px] mt-1 font-medium" style={{ color: '#4A6080' }}>{data.satisfaction.total} responses</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <span
                  className="text-[11px] font-black px-3 py-1.5 rounded-full"
                  style={{
                    background: data.satisfaction.score_pct >= 70 ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.1)',
                    color: data.satisfaction.score_pct >= 70 ? '#10B981' : '#F59E0B',
                    border: `1px solid ${data.satisfaction.score_pct >= 70 ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)'}`,
                  }}
                >
                  {data.satisfaction.score_pct >= 70 ? '✓ Good standing' : '⚠ Needs attention'}
                </span>
                <p className="text-[11px] font-medium" style={{ color: '#4A6080' }}>
                  👍 {data.satisfaction.helpful} · 👎 {data.satisfaction.not_helpful}
                </p>
              </div>
            </div>
            <div className="w-full rounded-full overflow-hidden" style={{ height: 5, background: 'rgba(239,68,68,0.1)' }}>
              <div
                className="h-full rounded-full"
                style={{ width: `${data.satisfaction.score_pct}%`, background: 'linear-gradient(90deg, #6EE7B7, #10B981)', transition: 'width 1s ease' }}
              />
            </div>
          </div>
        )}
      </Card>

      {data.agent_distribution.length > 0 && (
        <Card title="Queries by Agent">
          <AgentBars dist={data.agent_distribution} />
        </Card>
      )}

      <Card title="System Health">
        <div className="space-y-1">
          {[
            { icon: <Server className="w-3.5 h-3.5" />, label: 'MongoDB', ok: mongoOk, status: mongoOk ? 'Connected' : 'Disconnected' },
            { icon: <Database className="w-3.5 h-3.5" />, label: 'ChromaDB', ok: chromaOk, status: chromaOk ? 'Ready' : 'Unavailable' },
          ].map(({ icon, label, ok, status }) => (
            <div key={label} className="flex items-center justify-between py-2.5 rounded-xl px-1">
              <span className="flex items-center gap-2.5 text-[13px] font-semibold" style={{ color: '#1B2B4B' }}>
                <span style={{ color: '#6B8AA5' }}>{icon}</span>{label}
              </span>
              <StatusPill ok={ok} label={status} />
            </div>
          ))}
          <div className="flex items-center justify-between py-2.5 px-1">
            <span className="flex items-center gap-2.5 text-[13px] font-semibold" style={{ color: '#1B2B4B' }}>
              <Activity className="w-3.5 h-3.5" style={{ color: '#6B8AA5' }} />Knowledge Base
            </span>
            <span className="text-[11px] font-black px-3 py-1.5 rounded-full" style={{ background: 'rgba(74,127,165,0.08)', color: '#4A7FA5', border: '1px solid rgba(74,127,165,0.15)' }}>
              {data.system_health.kb_documents} PDFs
            </span>
          </div>
        </div>
      </Card>

      {data.recent_activity.length > 0 && (
        <Card title="Recent Activity">
          <div className="divide-y" style={{ '--tw-divide-opacity': 1 } as any}>
            {data.recent_activity.slice(0, 8).map((act, i) => (
              <div
                key={i}
                className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(74,127,165,0.07)' }}>
                  <Clock className="w-3 h-3" style={{ color: '#6B8AA5' }} />
                </div>
                <p className="text-[12px] font-medium flex-1 truncate" style={{ color: '#1B2B4B' }}>{act.label}</p>
                <p className="text-[10px] font-semibold flex-shrink-0" style={{ color: '#5A7090' }}>{timeAgo(act.time)}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function UserDashboard({ token }: { token: string }) {
  const [stats, setStats] = useState<AccountStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null); setIsStarting(false);
    try { setStats(await getAccountStats(token)); }
    catch (e: any) {
      if (e?.isStarting) { setIsStarting(true); }
      else { setError('Could not load stats.'); }
    }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  if (loading) return <LoadingShell />;
  if (isStarting) return <StartupState onRetry={load} />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!stats) return null;

  return (
    <div className="space-y-4">
      <SectionHeader title="My Overview" sub="Your activity at a glance" onRefresh={load} />

      <div className="grid grid-cols-2 gap-3">
        <StatCard icon={<MessageSquare className="w-4 h-4" />} label="Conversations" value={stats.total_conversations} />
        <StatCard icon={<Zap className="w-4 h-4" />} label="Messages Sent" value={stats.total_messages} accent="#F59E0B" />
        <StatCard icon={<TrendingUp className="w-4 h-4" />} label="This Week" value={stats.conversations_this_week} accent="#10B981" />
        <StatCard
          icon={<Activity className="w-4 h-4" />}
          label="Member Since"
          value={new Date(stats.joined).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
          accent="#8B5CF6"
        />
      </div>

      {stats.agent_distribution.length > 0 && (
        <Card title="My Queries by Agent">
          <AgentBars dist={stats.agent_distribution} />
        </Card>
      )}

      <Card title="My Satisfaction">
        {stats.satisfaction.total === 0 ? (
          <p className="text-sm py-2 text-center" style={{ color: '#4A6080' }}>No feedback collected yet.</p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-4xl font-black tabular-nums" style={{ color: '#1B2B4B' }}>{stats.satisfaction.score_pct}%</p>
                <p className="text-[11px] mt-1 font-medium" style={{ color: '#4A6080' }}>{stats.satisfaction.total} responses</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <span
                  className="text-[11px] font-black px-3 py-1.5 rounded-full"
                  style={{
                    background: stats.satisfaction.score_pct >= 70 ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.1)',
                    color: stats.satisfaction.score_pct >= 70 ? '#10B981' : '#F59E0B',
                    border: `1px solid ${stats.satisfaction.score_pct >= 70 ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)'}`,
                  }}
                >
                  {stats.satisfaction.score_pct >= 70 ? '✓ Good standing' : '⚠ Needs attention'}
                </span>
                <p className="text-[11px] font-medium" style={{ color: '#4A6080' }}>
                  👍 {stats.satisfaction.helpful} · 👎 {stats.satisfaction.not_helpful}
                </p>
              </div>
            </div>
            <div className="w-full rounded-full overflow-hidden" style={{ height: 5, background: 'rgba(239,68,68,0.1)' }}>
              <div
                className="h-full rounded-full"
                style={{ width: `${stats.satisfaction.score_pct}%`, background: 'linear-gradient(90deg, #6EE7B7, #10B981)', transition: 'width 1s ease' }}
              />
            </div>
          </div>
        )}
      </Card>

      <Card title="System Status" noPad>
        <div className="flex items-center gap-4 px-5 py-4">
          <div className="relative">
            <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.15)' }}>
              <CheckCircle className="w-5 h-5" style={{ color: '#10B981' }} />
            </div>
          </div>
          <div className="flex-1">
            <p className="text-[13px] font-bold" style={{ color: '#1B2B4B' }}>All systems operational</p>
            <p className="text-[11px] mt-0.5 font-medium" style={{ color: '#4A6080' }}>Optimus AI is ready to assist you</p>
          </div>
          <span className="inline-flex items-center gap-2 text-[10px] font-black px-2.5 py-1.5 rounded-full flex-shrink-0" style={{ background: 'rgba(16,185,129,0.08)', color: '#10B981', border: '1px solid rgba(16,185,129,0.15)' }}>
            <StatusDot ok={true} />
            Live
          </span>
        </div>
      </Card>

      <div
        className="rounded-2xl p-5 flex items-center gap-4"
        style={{
          background: 'linear-gradient(135deg, rgba(74,127,165,0.08) 0%, rgba(139,92,246,0.06) 100%)',
          border: '1px solid rgba(74,127,165,0.12)',
        }}
      >
        <Sparkles className="w-5 h-5 flex-shrink-0" style={{ color: '#8B5CF6' }} />
        <div>
          <p className="text-[12px] font-bold" style={{ color: '#1B2B4B' }}>Tip</p>
          <p className="text-[11px] mt-0.5 leading-relaxed" style={{ color: '#6B8AA5' }}>Try the voice input feature to ask questions hands-free.</p>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPanel() {
  const { token, user } = useAuth();

  if (!token) return (
    <div className="flex flex-col items-center justify-center h-60 gap-5">
      <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: 'rgba(27,43,75,0.05)', border: '1px solid rgba(27,43,75,0.08)' }}>
        <AlertCircle className="w-7 h-7" style={{ color: '#5A7090' }} />
      </div>
      <div className="text-center">
        <p className="text-sm font-bold" style={{ color: '#1B2B4B' }}>Not signed in</p>
        <p className="text-[12px] mt-1" style={{ color: '#4A6080' }}>Sign in to view your dashboard.</p>
      </div>
    </div>
  );

  return user?.role === 'admin'
    ? <AdminDashboard token={token} />
    : <UserDashboard token={token} />;
}
