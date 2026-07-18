'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { AccountStats, getAccountStats } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { StartupState } from '@/components/ui/StartupState';
import {
  Shield, MessageSquare, Zap, Calendar,
  LogOut, RefreshCw, AlertCircle, Loader2, Mail, Clock, User, TrendingUp,
  ChevronRight,
} from 'lucide-react';

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
}

function fmtShort(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

function StatCard({ icon, label, value, accent }: {
  icon: React.ReactNode; label: string; value: string | number; accent?: string;
}) {
  const color = accent ?? '#4A7FA5';
  return (
    <div
      className="rounded-2xl p-4 flex flex-col gap-2.5 transition-all duration-250 group relative overflow-hidden hover:-translate-y-0.5"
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
      <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: `${color}12`, color }}>
        {icon}
      </div>
      <div>
        <p className="text-[10px] font-black uppercase tracking-[0.12em]" style={{ color: '#4A6080' }}>{label}</p>
        <p className="text-2xl font-black mt-0.5 tabular-nums leading-none" style={{ color: '#1B2B4B' }}>{value}</p>
      </div>
    </div>
  );
}

function InfoRow({ icon, label, value, last }: { icon: React.ReactNode; label: string; value: string; last?: boolean }) {
  return (
    <div
      className="flex items-center gap-3.5 py-3.5"
      style={!last ? { borderBottom: '1px solid rgba(27,43,75,0.05)' } : {}}
    >
      <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(74,127,165,0.07)', color: '#6B8AA5' }}>
        {icon}
      </div>
      <span className="text-[12px] flex-1 font-medium" style={{ color: '#4A6080' }}>{label}</span>
      <span className="text-[13px] font-semibold" style={{ color: '#1B2B4B' }}>{value}</span>
    </div>
  );
}

export default function AccountPanel() {
  const { user, token, signOut } = useAuth();
  const [stats, setStats] = useState<AccountStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true); setError(null); setIsStarting(false);
    try { setStats(await getAccountStats(token)); }
    catch (e: any) {
      if (e?.isStarting) { setIsStarting(true); }
      else { setError('Could not load account info.'); }
    }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center h-60 gap-5">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: 'rgba(27,43,75,0.05)', border: '1px solid rgba(27,43,75,0.08)' }}>
          <AlertCircle className="w-7 h-7" style={{ color: '#5A7090' }} />
        </div>
        <div className="text-center">
          <p className="text-sm font-bold" style={{ color: '#1B2B4B' }}>Not signed in</p>
          <p className="text-[12px] mt-1" style={{ color: '#4A6080' }}>Sign in to view your account.</p>
        </div>
      </div>
    );
  }

  const initials = user.email.slice(0, 2).toUpperCase();
  const isAdmin = user.role === 'admin';
  const username = user.email.split('@')[0];

  return (
    <div className="space-y-4 max-w-lg">

      {/* Profile Card */}
      <div
        className="rounded-2xl overflow-hidden"
        style={{
          background: 'rgba(255,255,255,0.8)',
          border: '1px solid rgba(255,255,255,0.95)',
          boxShadow: '0 2px 12px rgba(27,43,75,0.07), 0 1px 3px rgba(27,43,75,0.04)',
        }}
      >
        {/* Banner */}
        <div
          className="h-20 w-full relative"
          style={{
            background: isAdmin
              ? 'linear-gradient(135deg, rgba(74,127,165,0.18) 0%, rgba(139,92,246,0.1) 100%)'
              : 'linear-gradient(135deg, rgba(74,127,165,0.12) 0%, rgba(27,58,92,0.08) 100%)',
          }}
        >
          {/* Subtle grid texture */}
          <div
            className="absolute inset-0 opacity-30"
            style={{
              backgroundImage: 'radial-gradient(circle, rgba(74,127,165,0.15) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          />
        </div>

        <div className="px-5 pb-5">
          <div className="flex items-end justify-between -mt-9 mb-4">
            {/* Avatar */}
            <div
              className="w-[68px] h-[68px] rounded-2xl flex items-center justify-center text-white font-black text-xl flex-shrink-0 select-none"
              style={{
                background: isAdmin
                  ? 'linear-gradient(135deg, #8B5CF6 0%, #4A7FA5 100%)'
                  : 'linear-gradient(135deg, #5B8EC4 0%, #1B3A5C 100%)',
                boxShadow: '0 8px 24px rgba(74,127,165,0.35), 0 0 0 3px rgba(255,255,255,0.95)',
                letterSpacing: '-0.01em',
              }}
            >
              {initials}
            </div>
            <button
              onClick={load}
              className="mb-1 w-8 h-8 flex items-center justify-center rounded-xl transition-all hover:scale-110 active:scale-95"
              title="Refresh"
              style={{ background: 'rgba(74,127,165,0.08)', color: '#4A7FA5' }}
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-start justify-between flex-wrap gap-2">
            <div>
              <p className="text-[16px] font-black" style={{ color: '#1B2B4B' }}>{username}</p>
              <p className="text-[12px] mt-0.5 font-medium" style={{ color: '#4A6080' }}>{user.email}</p>
            </div>
            <span
              className="inline-flex items-center gap-1.5 text-[10px] font-black px-2.5 py-1.5 rounded-full mt-0.5"
              style={{
                background: isAdmin ? 'rgba(139,92,246,0.1)' : 'rgba(27,43,75,0.06)',
                color: isAdmin ? '#8B5CF6' : '#7A90A8',
                border: `1px solid ${isAdmin ? 'rgba(139,92,246,0.2)' : 'rgba(27,43,75,0.1)'}`,
              }}
            >
              {isAdmin ? <Shield className="w-2.5 h-2.5" /> : <User className="w-2.5 h-2.5" />}
              {isAdmin ? 'Admin' : 'Member'}
            </span>
          </div>
        </div>
      </div>

      {/* Stats / loading / error */}
      {loading ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="rounded-2xl h-24 animate-pulse" style={{ background: 'rgba(255,255,255,0.6)', animationDelay: `${i * 70}ms` }} />
            ))}
          </div>
          <div className="rounded-2xl h-32 animate-pulse" style={{ background: 'rgba(255,255,255,0.6)' }} />
        </div>
      ) : isStarting ? (
        <StartupState onRetry={load} />
      ) : error ? (
        <div className="flex flex-col items-center gap-4 py-10 rounded-2xl" style={{ background: 'rgba(239,68,68,0.04)', border: '1px solid rgba(239,68,68,0.1)' }}>
          <AlertCircle className="w-6 h-6" style={{ color: '#EF4444' }} />
          <div className="text-center">
            <p className="text-sm font-semibold" style={{ color: '#1B2B4B' }}>Could not load stats</p>
            <p className="text-[12px] mt-1" style={{ color: '#4A6080' }}>{error}</p>
          </div>
          <button onClick={load} className="text-xs font-bold px-4 py-2 rounded-xl transition-all hover:scale-105" style={{ background: 'rgba(74,127,165,0.1)', color: '#4A7FA5' }}>
            Try again
          </button>
        </div>
      ) : stats ? (
        <>
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.14em] mb-3 px-1" style={{ color: '#5A7090' }}>Activity</p>
            <div className="grid grid-cols-2 gap-3">
              <StatCard icon={<MessageSquare className="w-3.5 h-3.5" />} label="Conversations" value={stats.total_conversations} />
              <StatCard icon={<Zap className="w-3.5 h-3.5" />} label="Messages Sent" value={stats.total_messages} accent="#F59E0B" />
              <StatCard icon={<TrendingUp className="w-3.5 h-3.5" />} label="This Week" value={stats.conversations_this_week} accent="#10B981" />
              <StatCard
                icon={<Calendar className="w-3.5 h-3.5" />}
                label="Member Since"
                value={fmtShort(stats.joined)}
                accent="#8B5CF6"
              />
            </div>
          </div>

          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.14em] mb-3 px-1" style={{ color: '#5A7090' }}>Account Details</p>
            <div
              className="rounded-2xl px-5 overflow-hidden"
              style={{
                background: 'rgba(255,255,255,0.8)',
                border: '1px solid rgba(255,255,255,0.95)',
                boxShadow: '0 2px 12px rgba(27,43,75,0.07), 0 1px 3px rgba(27,43,75,0.04)',
              }}
            >
              <InfoRow icon={<Mail className="w-3 h-3" />} label="Email" value={user.email} />
              <InfoRow icon={<Shield className="w-3 h-3" />} label="Role" value={isAdmin ? 'Administrator' : 'Standard User'} />
              <InfoRow icon={<Calendar className="w-3 h-3" />} label="Joined" value={fmtDate(stats.joined)} last />
            </div>
          </div>
        </>
      ) : null}

      {/* Sign out */}
      <div className="pt-1 pb-2">
        {confirmSignOut ? (
          <div
            className="rounded-2xl p-5 space-y-4"
            style={{
              background: 'rgba(239,68,68,0.04)',
              border: '1px solid rgba(239,68,68,0.15)',
              boxShadow: '0 4px 16px rgba(239,68,68,0.07)',
            }}
          >
            <div className="text-center">
              <p className="text-[13px] font-black" style={{ color: '#DC2626' }}>Sign out of Optimus AI?</p>
              <p className="text-[11px] mt-1 font-medium" style={{ color: '#4A6080' }}>You'll need to sign back in to continue.</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => { signOut(); setConfirmSignOut(false); }}
                className="flex-1 py-2.5 rounded-xl text-[13px] font-black text-white transition-all hover:scale-[0.98]"
                style={{ background: 'linear-gradient(135deg, #F87171, #DC2626)', boxShadow: '0 4px 14px rgba(220,38,38,0.25)' }}
              >
                Sign out
              </button>
              <button
                onClick={() => setConfirmSignOut(false)}
                className="flex-1 py-2.5 rounded-xl text-[13px] font-semibold transition-all hover:scale-[0.98]"
                style={{
                  background: 'rgba(255,255,255,0.8)',
                  color: '#4A6080',
                  border: '1px solid rgba(27,43,75,0.1)',
                  boxShadow: '0 2px 8px rgba(27,43,75,0.05)',
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setConfirmSignOut(true)}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl text-[13px] font-bold transition-all hover:scale-[0.99] group"
            style={{
              background: 'rgba(255,255,255,0.8)',
              color: '#4A6080',
              border: '1px solid rgba(27,43,75,0.09)',
              boxShadow: '0 2px 8px rgba(27,43,75,0.05)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = '#DC2626';
              e.currentTarget.style.borderColor = 'rgba(239,68,68,0.2)';
              e.currentTarget.style.background = 'rgba(239,68,68,0.03)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = '#4A6080';
              e.currentTarget.style.borderColor = 'rgba(27,43,75,0.09)';
              e.currentTarget.style.background = 'rgba(255,255,255,0.8)';
            }}
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        )}
      </div>
    </div>
  );
}
