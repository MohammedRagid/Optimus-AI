'use client';

import { useState } from 'react';
import Icon from '@/components/ui/AppIcon';
import { useAuth } from '@/context/AuthContext';
import DashboardPanel from '@/components/panels/DashboardPanel';
import KBPanel from '@/components/panels/KBPanel';
import SettingsPanel from '@/components/panels/SettingsPanel';
import AccountPanel from '@/components/panels/AccountPanel';
import HistoryPanel from '@/components/panels/HistoryPanel';

interface DashboardProps {
  onClose: () => void;
  onOpenConversation?: (conversationId: string) => void;
}

type NavItem = 'Dashboard' | 'History' | 'Knowledge Base' | 'Settings' | 'Account';

const navItems: { icon: string; label: NavItem }[] = [
  { icon: 'Squares2X2Icon',  label: 'Dashboard'      },
  { icon: 'ClockIcon',       label: 'History'        },
  { icon: 'BookOpenIcon',    label: 'Knowledge Base' },
  { icon: 'CogIcon',         label: 'Settings'       },
  { icon: 'UserIcon',        label: 'Account'        },
];

export default function Dashboard({ onClose, onOpenConversation }: DashboardProps) {
  const { user, signOut } = useAuth();
  const [activeNav, setActiveNav] = useState<NavItem>('Dashboard');

  const username = user ? user.email.split('@')[0] : 'Guest';

  const handleSignOut = () => { signOut(); onClose(); };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ backgroundColor: 'rgba(27,43,75,0.35)', backdropFilter: 'blur(8px)' }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="relative flex h-[90vh] w-[88vw] max-w-4xl rounded-2xl overflow-hidden"
        style={{
          background: 'rgba(238,238,228,0.92)',
          backdropFilter: 'blur(32px) saturate(1.5)',
          WebkitBackdropFilter: 'blur(32px) saturate(1.5)',
          boxShadow: '0 32px 80px rgba(27,43,75,0.22), 0 0 0 1px rgba(255,255,255,0.6)',
          border: '1px solid rgba(255,255,255,0.7)',
        }}
      >
        {/* Sidebar */}
        <aside
          className="flex flex-col w-60 h-full flex-shrink-0"
          style={{
            background: 'rgba(255,255,255,0.45)',
            borderRight: '1px solid rgba(255,255,255,0.55)',
            backdropFilter: 'blur(20px)',
          }}
        >
          {/* User info */}
          <div className="px-5 pt-6 pb-4" style={{ borderBottom: '1px solid rgba(27,43,75,0.08)' }}>
            <div className="flex items-center gap-3 mb-3">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm text-white flex-shrink-0"
                style={{ background: 'linear-gradient(135deg, #4A7FA5, #1B3A5C)' }}
              >
                {username.slice(0,2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium truncate" style={{ color: '#1B2B4B' }}>{username}</p>
                <p className="text-xs truncate" style={{ color: '#4A6080' }}>{user?.email}</p>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs px-2.5 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(27,43,75,0.08)', color: '#4A6080' }}>
                {user?.role === 'admin' ? 'Admin' : 'Free Plan'}
              </span>
            </div>
          </div>

          {/* Nav items */}
          <div className="flex-1 px-4 py-4 space-y-0.5">
            {navItems.map(({ icon, label }) => (
              <button
                key={label}
                onClick={() => setActiveNav(label)}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition-all duration-150"
                style={{
                  background: activeNav === label ? 'rgba(74,127,165,0.12)' : 'transparent',
                  color: activeNav === label ? '#4A7FA5' : '#4A6080',
                  fontWeight: activeNav === label ? 600 : 400,
                }}
              >
                <Icon name={icon as never} size={15} variant="outline" />
                {label}
              </button>
            ))}
          </div>

          {/* Sign out */}
          <div className="px-4 pb-4" style={{ borderTop: '1px solid rgba(27,43,75,0.08)' }}>
            <button
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition-all duration-150 hover:bg-white/40"
              style={{ color: '#A8C0D0' }}
              onClick={handleSignOut}
            >
              <Icon name="ArrowLeftStartOnRectangleIcon" size={15} variant="outline" />
              Sign out
            </button>
          </div>
        </aside>

        {/* Main content */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {/* Header */}
          <div
            className="flex items-center justify-between px-6 py-4 flex-shrink-0"
            style={{ borderBottom: '1px solid rgba(27,43,75,0.07)', background: 'rgba(255,255,255,0.3)' }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: 'rgba(74,127,165,0.1)' }}
              >
                <Icon
                  name={navItems.find(n => n.label === activeNav)?.icon as never ?? 'Squares2X2Icon'}
                  size={14}
                  variant="outline"
                  style={{ color: '#4A7FA5' }}
                />
              </div>
              <div>
                <h1 className="font-serif text-lg font-semibold" style={{ color: '#1B2B4B', letterSpacing: '-0.01em' }}>{activeNav}</h1>
                <p className="text-[11px] mt-0 font-medium" style={{ color: '#1B2B4B' }}>
                  {activeNav === 'Dashboard'      ? `Welcome back, ${username}`
                  : activeNav === 'History'        ? 'Your past conversations'
                  : activeNav === 'Knowledge Base' ? 'Manage documents and knowledge sources'
                  : activeNav === 'Settings'       ? 'Customize AI behaviour and chat preferences'
                  : activeNav === 'Account'        ? 'Profile, activity and sign out'
                  : ''}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center rounded-xl transition-all duration-150 hover:scale-105"
              style={{ color: '#4A6080', background: 'rgba(27,43,75,0.06)' }}
              aria-label="Close dashboard"
            >
              <Icon name="XMarkIcon" size={15} variant="outline" />
            </button>
          </div>

          {/* Panel content — scrollable */}
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {activeNav === 'Dashboard'      && <DashboardPanel />}
            {activeNav === 'History'        && <HistoryPanel onOpenConversation={onOpenConversation} />}
            {activeNav === 'Knowledge Base' && <KBPanel />}
            {activeNav === 'Settings'       && <SettingsPanel onOpenHistory={() => setActiveNav('History')} />}
            {activeNav === 'Account'        && <AccountPanel />}
          </div>
        </main>
      </div>
    </div>
  );
}
