'use client';

import React, { useEffect, useState } from 'react';
import { Bot, MessageSquare, Save, RotateCcw, CheckCircle, Sliders } from 'lucide-react';

export interface AppSettings {
  aiTone: 'formal' | 'neutral' | 'friendly';
  confidenceThreshold: number;
  showAgentBadge: boolean;
  enableQuickActions: boolean;
  chatFontSize: 'sm' | 'md' | 'lg';
  sendOnEnter: boolean;
  maxHistoryDisplay: number;
}

const DEFAULTS: AppSettings = {
  aiTone: 'neutral',
  confidenceThreshold: 0.65,
  showAgentBadge: true,
  enableQuickActions: true,
  chatFontSize: 'md',
  sendOnEnter: true,
  maxHistoryDisplay: 20,
};

const STORAGE_KEY = 'optimusai_settings';

export function loadSettings(): AppSettings {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS;
  } catch { return DEFAULTS; }
}

function saveSettings(s: AppSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

function Toggle({ checked, onChange, accent = '#4A7FA5' }: { checked: boolean; onChange: (v: boolean) => void; accent?: string }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      aria-checked={checked}
      role="switch"
      style={{
        position: 'relative',
        width: 44,
        height: 24,
        borderRadius: 9999,
        flexShrink: 0,
        border: 'none',
        cursor: 'pointer',
        padding: 0,
        outline: 'none',
        backgroundColor: checked ? accent : 'rgba(27,43,75,0.1)',
        transition: 'background-color 0.2s ease',
        boxShadow: checked
          ? `0 0 0 3px ${accent}20`
          : 'inset 0 1px 3px rgba(0,0,0,0.07)',
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 3,
          left: 3,
          width: 18,
          height: 18,
          borderRadius: '50%',
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 4px rgba(0,0,0,0.18)',
          transform: checked ? 'translateX(20px)' : 'translateX(0px)',
          transition: 'transform 0.22s cubic-bezier(0.34,1.56,0.64,1)',
          display: 'block',
        }}
      />
    </button>
  );
}

function Section({ title, icon, children, description }: {
  title: string; icon: React.ReactNode; children: React.ReactNode; description?: string;
}) {
  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{
        border: '1px solid rgba(255,255,255,0.95)',
        background: 'rgba(255,255,255,0.8)',
        boxShadow: '0 2px 12px rgba(27,43,75,0.07), 0 1px 3px rgba(27,43,75,0.04)',
      }}
    >
      <div className="px-5 py-4 flex items-center gap-3" style={{ borderBottom: '1px solid rgba(27,43,75,0.05)' }}>
        <div
          className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(74,127,165,0.1)', color: '#4A7FA5' }}
        >
          {icon}
        </div>
        <div>
          <p className="text-[13px] font-black" style={{ color: '#1B2B4B' }}>{title}</p>
          {description && <p className="text-[11px] mt-0.5 font-medium" style={{ color: '#4A6080' }}>{description}</p>}
        </div>
      </div>
      <div className="px-5 py-2">{children}</div>
    </div>
  );
}

function Row({ label, sub, children, last }: { label: string; sub?: string; children: React.ReactNode; last?: boolean }) {
  return (
    <div
      className="flex items-center justify-between gap-4 py-4"
      style={!last ? { borderBottom: '1px solid rgba(27,43,75,0.05)' } : {}}
    >
      <div className="min-w-0">
        <p className="text-[13px] font-semibold" style={{ color: '#1B2B4B' }}>{label}</p>
        {sub && <p className="text-[11px] mt-0.5 leading-relaxed font-medium" style={{ color: '#4A6080' }}>{sub}</p>}
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  );
}

function ChipGroup<T extends string>({
  options, value, onChange, labels,
}: { options: readonly T[]; value: T; onChange: (v: T) => void; labels?: Partial<Record<T, string>> }) {
  return (
    <div
      className="flex gap-1 p-1 rounded-xl"
      style={{ background: 'rgba(27,43,75,0.06)' }}
    >
      {options.map((opt) => (
        <button
          key={opt}
          onClick={() => onChange(opt)}
          className="px-3 py-1.5 rounded-lg text-[11px] font-bold capitalize transition-all duration-200"
          style={{
            background: value === opt ? '#ffffff' : 'transparent',
            color: value === opt ? '#4A7FA5' : '#4A6080',
            boxShadow: value === opt ? '0 1px 6px rgba(27,43,75,0.1)' : 'none',
            transform: value === opt ? 'scale(1.02)' : 'scale(1)',
          }}
        >
          {labels?.[opt] ?? opt}
        </button>
      ))}
    </div>
  );
}

const TONE_LABELS = { formal: 'Formal', neutral: 'Neutral', friendly: 'Friendly' };
const TONE_DESCRIPTIONS: Record<string, string> = {
  formal: 'Professional and precise',
  neutral: 'Balanced and clear',
  friendly: 'Warm and conversational',
};

export default function SettingsPanel({ onOpenHistory }: { onOpenHistory?: () => void }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULTS);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => { setSettings(loadSettings()); }, []);

  const update = (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    setSaved(false);
    setDirty(true);
  };

  const handleSave = () => {
    saveSettings(settings);
    setSaved(true);
    setDirty(false);
    setTimeout(() => setSaved(false), 2500);
  };

  const handleReset = () => {
    setSettings(DEFAULTS);
    saveSettings(DEFAULTS);
    setSaved(false);
    setDirty(false);
  };

  const pct = (settings.confidenceThreshold * 100).toFixed(0);

  return (
    <div className="space-y-4 max-w-lg">
      {/* Header */}
      <div className="flex items-start justify-between mb-2">
        <div>
          <h2 className="text-base font-black" style={{ color: '#1B2B4B' }}>Settings</h2>
          <p className="text-[11px] mt-0.5 font-medium" style={{ color: '#4A6080' }}>Customize your experience</p>
        </div>
        {dirty && (
          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full" style={{ background: 'rgba(245,158,11,0.1)', color: '#F59E0B', border: '1px solid rgba(245,158,11,0.2)' }}>
            Unsaved changes
          </span>
        )}
      </div>

      <Section title="AI Preferences" icon={<Bot className="w-4 h-4" />} description="Control how the AI responds">
        <Row label="Response Tone" sub={TONE_DESCRIPTIONS[settings.aiTone]}>
          <ChipGroup
            options={['formal', 'neutral', 'friendly'] as const}
            value={settings.aiTone}
            onChange={(v) => update({ aiTone: v })}
            labels={TONE_LABELS}
          />
        </Row>

        <Row label="Confidence Threshold" sub={`Below ${pct}% → escalated to a human`}>
          <div className="flex items-center gap-3">
            <div className="relative w-32">
              <input
                type="range" min={0.4} max={0.95} step={0.05}
                value={settings.confidenceThreshold}
                onChange={(e) => update({ confidenceThreshold: parseFloat(e.target.value) })}
                className="w-full"
                style={{ accentColor: '#4A7FA5' }}
              />
            </div>
            <span
              className="text-[13px] font-black w-9 text-right tabular-nums"
              style={{ color: '#4A7FA5' }}
            >
              {pct}%
            </span>
          </div>
        </Row>

        <Row label="Agent Badge" sub="Show specialist label on each AI reply" last>
          <Toggle checked={settings.showAgentBadge} onChange={(v) => update({ showAgentBadge: v })} />
        </Row>
      </Section>

      <Section title="Chat" icon={<MessageSquare className="w-4 h-4" />} description="Customize your chat experience">
        <Row label="Font Size" sub="Text size inside the chat window">
          <ChipGroup
            options={['sm', 'md', 'lg'] as const}
            value={settings.chatFontSize}
            onChange={(v) => update({ chatFontSize: v })}
            labels={{ sm: 'Small', md: 'Medium', lg: 'Large' }}
          />
        </Row>

        <Row label="Send on Enter" sub="Press ⏎ to send; Shift+⏎ for new line">
          <Toggle checked={settings.sendOnEnter} onChange={(v) => update({ sendOnEnter: v })} />
        </Row>

        <Row label="Quick Actions" sub="Topic shortcuts on an empty chat screen">
          <Toggle checked={settings.enableQuickActions} onChange={(v) => update({ enableQuickActions: v })} />
        </Row>

        <Row label="History Limit" sub="Max past conversations to show" last>
          <div className="flex items-center gap-2">
            <ChipGroup
              options={[10, 20, 50] as unknown as readonly string[]}
              value={String(settings.maxHistoryDisplay)}
              onChange={(v) => update({ maxHistoryDisplay: Number(v) })}
            />
            {onOpenHistory && (
              <button
                onClick={onOpenHistory}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all hover:scale-105"
                style={{ background: 'rgba(74,127,165,0.1)', color: '#4A7FA5', border: '1px solid rgba(74,127,165,0.15)' }}
              >
                View
              </button>
            )}
          </div>
        </Row>
      </Section>

      {/* Action bar */}
      <div
        className="rounded-2xl p-1.5 flex gap-1.5"
        style={{
          background: 'rgba(255,255,255,0.8)',
          border: '1px solid rgba(255,255,255,0.95)',
          boxShadow: '0 2px 12px rgba(27,43,75,0.07)',
        }}
      >
        <button
          onClick={handleSave}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-[13px] font-black transition-all duration-250"
          style={{
            background: saved
              ? 'linear-gradient(135deg, #22C55E, #16A34A)'
              : 'linear-gradient(135deg, #5B8EC4, #3A6E96)',
            color: '#ffffff',
            boxShadow: saved
              ? '0 4px 16px rgba(22,163,74,0.3)'
              : '0 4px 16px rgba(74,127,165,0.3)',
            transform: saved ? 'scale(0.99)' : 'scale(1)',
          }}
        >
          {saved ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
          {saved ? 'Saved!' : 'Save settings'}
        </button>
        <button
          onClick={handleReset}
          className="px-4 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-1.5 transition-all hover:scale-[0.98]"
          style={{
            color: '#4A6080',
            background: 'transparent',
          }}
          title="Reset to defaults"
          onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(27,43,75,0.04)')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      {/* Version note */}
      <p className="text-center text-[10px] font-medium pb-1" style={{ color: '#5A7090' }}>
        Settings are saved to this browser
      </p>
    </div>
  );
}
