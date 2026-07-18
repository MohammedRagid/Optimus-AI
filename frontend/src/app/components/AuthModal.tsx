'use client';

import { useState, useEffect, useRef } from 'react';
import Icon from '@/components/ui/AppIcon';
import {
  sendLoginOtp, verifyLoginOtp, sendSignupOtp, verifySignupOtp, saveSession,
} from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

interface AuthModalProps {
  mode: 'login' | 'signup';
  onClose: () => void;
  onSuccess?: () => void; // called after successful login/signup
}

const OTP_LENGTH = 6;
const RESEND_COOLDOWN = 60;

export default function AuthModal({ mode, onClose, onSuccess }: AuthModalProps) {
  const { refreshSession } = useAuth();

  const [activeMode, setActiveMode] = useState<'login' | 'signup'>(mode);
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  const isLogin = activeMode === 'login';
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const canSubmit = isValidEmail && (isLogin || agreed) && !isSubmitting;

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  useEffect(() => {
    setStep('email'); setEmail(''); setAgreed(false);
    setOtpDigits(Array(OTP_LENGTH).fill('')); setError(null);
  }, [activeMode]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null); setIsSubmitting(true);
    try {
      isLogin ? await sendLoginOtp(email) : await sendSignupOtp(email);
      setStep('otp'); setCooldown(RESEND_COOLDOWN);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send code. Try again.');
    } finally { setIsSubmitting(false); }
  };

  const handleResend = async () => {
    if (cooldown > 0 || isSubmitting) return;
    setError(null); setIsSubmitting(true);
    try {
      isLogin ? await sendLoginOtp(email) : await sendSignupOtp(email);
      setCooldown(RESEND_COOLDOWN);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      otpRefs.current[0]?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend code.');
    } finally { setIsSubmitting(false); }
  };

  const submitOtp = async (code: string) => {
    setError(null); setIsSubmitting(true);
    try {
      const result = isLogin
        ? await verifyLoginOtp(email, code)
        : await verifySignupOtp(email, code);
      saveSession(result);
      refreshSession();
      // Call onSuccess if provided (opens chat with pending message), else just close
      if (onSuccess) onSuccess();
      else onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code incorrect or expired.');
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } finally { setIsSubmitting(false); }
  };

  const handleOtpChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits]; next[index] = digit; setOtpDigits(next);
    if (digit && index < OTP_LENGTH - 1) otpRefs.current[index + 1]?.focus();
    if (next.every((d) => d !== '')) void submitOtp(next.join(''));
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) otpRefs.current[index - 1]?.focus();
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    const next = Array(OTP_LENGTH).fill('');
    pasted.split('').forEach((d, i) => (next[i] = d));
    setOtpDigits(next);
    if (pasted.length === OTP_LENGTH) void submitOtp(pasted);
    else otpRefs.current[pasted.length]?.focus();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-md rounded-2xl shadow-2xl overflow-hidden"
        style={{ backgroundColor: '#f8f7f4' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors duration-200 focus:outline-none"
          aria-label="Close modal"
        >
          <Icon name="XMarkIcon" size={18} variant="outline" />
        </button>

        <div className="px-8 pt-10 pb-8">
          <div className="flex items-center justify-center gap-2 mb-2">
            <span className="font-serif text-2xl font-semibold text-gray-900" style={{ letterSpacing: '-0.01em', fontStyle: 'italic' }}>
              Optimus AI
            </span>
          </div>

          {step === 'email' ? (
            <>
              <p className="text-center text-sm text-gray-500 mb-6 leading-relaxed">
                {isLogin ? 'Welcome back. Enter your email to continue.' : "Enter your email and we'll send a one-time code."}
              </p>

              <div className="flex rounded-xl overflow-hidden border border-gray-200 mb-6" style={{ backgroundColor: '#eeede8' }}>
                <button
                  onClick={() => setActiveMode('login')}
                  className={`flex-1 py-2.5 text-sm font-medium transition-all duration-200 focus:outline-none ${isLogin ? 'bg-white text-gray-900 shadow-sm rounded-xl' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  Log in
                </button>
                <button
                  onClick={() => setActiveMode('signup')}
                  className={`flex-1 py-2.5 text-sm font-medium transition-all duration-200 focus:outline-none ${!isLogin ? 'bg-white text-gray-900 shadow-sm rounded-xl' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  Sign up
                </button>
              </div>

              <form onSubmit={handleSendOtp} className="flex flex-col gap-4">
                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-gray-600 mb-1.5">Email</label>
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-300 focus:border-transparent transition-all duration-200"
                    autoFocus
                  />
                </div>

                {!isLogin && (
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-gray-300 accent-gray-700 cursor-pointer flex-shrink-0"
                    />
                    <span className="text-xs text-gray-500 leading-relaxed">
                      By signing up, you agree to our{' '}
                      <a href="#" className="underline text-gray-700 hover:text-gray-900" onClick={(e) => e.stopPropagation()}>Terms</a>
                      {' '}and{' '}
                      <a href="#" className="underline text-gray-700 hover:text-gray-900" onClick={(e) => e.stopPropagation()}>Privacy Policy</a>.
                    </span>
                  </label>
                )}

                {error && <p className="text-xs text-red-500 text-center">{error}</p>}

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="w-full py-3 rounded-xl text-sm font-medium transition-all duration-200 focus:outline-none"
                  style={{
                    backgroundColor: canSubmit ? '#2d2d2d' : '#d4d3ce',
                    color: canSubmit ? '#ffffff' : '#9a9994',
                    cursor: canSubmit ? 'pointer' : 'not-allowed',
                  }}
                >
                  {isSubmitting ? 'Sending…' : 'Send code'}
                </button>
              </form>
            </>
          ) : (
            <>
              <p className="text-center text-sm text-gray-500 mb-6 leading-relaxed">
                Enter the 6-digit code sent to <span className="font-medium text-gray-700">{email}</span>
              </p>

              <div className="flex justify-center gap-2 mb-5">
                {otpDigits.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => { otpRefs.current[i] = el; }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(i, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(i, e)}
                    onPaste={i === 0 ? handleOtpPaste : undefined}
                    className="w-11 text-center text-lg font-semibold border border-gray-200 rounded-xl bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-400 transition-all"
                    style={{ height: '52px' }}
                    disabled={isSubmitting}
                  />
                ))}
              </div>

              {error && <p className="text-xs text-red-500 text-center mb-3">{error}</p>}

              <div className="flex justify-center gap-1 text-xs text-gray-500 mb-5">
                <span>Didn't get a code?</span>
                <button
                  onClick={handleResend}
                  disabled={cooldown > 0 || isSubmitting}
                  className="underline text-gray-700 hover:text-gray-900 disabled:text-gray-400 disabled:no-underline"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend'}
                </button>
              </div>

              <button
                onClick={() => setStep('email')}
                className="w-full text-xs text-gray-400 hover:text-gray-600 transition-colors"
              >
                ← Change email
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
