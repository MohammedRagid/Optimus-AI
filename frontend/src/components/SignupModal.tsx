'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthModal } from '@/context/AuthModalContext';
import { useAuth } from '@/context/AuthContext';
import { sendSignupOtp, verifySignupOtp, saveSession } from '@/lib/api';
import Image from 'next/image';

type Step = 'email' | 'otp';
const OTP_LENGTH = 6;
const RESEND_COOLDOWN = 60;

export default function SignupModal() {
  const { isOpen, mode, closeModal, openLogin } = useAuthModal();
  const { refreshSession } = useAuth();
  const router = useRouter();

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (!isOpen || mode !== 'signup') return;
    setStep('email');
    setEmail('');
    setAgreed(false);
    setOtpDigits(Array(OTP_LENGTH).fill(''));
    setError(null);
  }, [isOpen, mode]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  if (!isOpen || mode !== 'signup') return null;

  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail || !agreed || isSubmitting) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await sendSignupOtp(email);
      setStep('otp');
      setCooldown(RESEND_COOLDOWN);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || isSubmitting) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await sendSignupOtp(email);
      setCooldown(RESEND_COOLDOWN);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      otpRefs.current[0]?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitOtp = async (code: string) => {
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await verifySignupOtp(email, code);
      saveSession(result);
      refreshSession();
      closeModal();
      router.push('/chat');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code incorrect or expired.');
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      otpRefs.current[0]?.focus();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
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
      onMouseDown={(e) => { if (e.target === e.currentTarget) closeModal(); }}
      style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem', backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Sign up"
    >
      <div style={{ position: 'relative', width: '100%', maxWidth: '420px', borderRadius: '24px', backgroundColor: '#f5f3ee', boxShadow: '0 30px 80px rgba(0,0,0,0.5)', padding: '2.5rem' }}>
        <button onClick={closeModal} aria-label="Close" style={{ position: 'absolute', top: '1.25rem', right: '1.25rem', border: 'none', background: 'transparent', cursor: 'pointer', color: '#0a0a0a' }}>
          ✕
        </button>

        {step === 'email' ? (
          <>
            {/* Logo */}
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.25rem' }}>
              <Image src="/assets/images/app_logo.png" alt="Optimus AI" width={72} height={72} style={{ borderRadius: '16px' }} priority />
            </div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#0a0a0a', margin: 0 }}>Sign up</h2>
            <p style={{ marginTop: '0.5rem', fontSize: '0.9rem', color: '#525252' }}>Create an account with your email.</p>

            <form onSubmit={handleSendOtp}>
              <input
                type="email"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{ marginTop: '1.5rem', width: '100%', height: '48px', padding: '0 1rem', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.15)', backgroundColor: '#fff' }}
              />

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginTop: '1rem', fontSize: '0.78rem', color: '#525252', cursor: 'pointer' }}>
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} style={{ marginTop: '0.15rem' }} />
                <span>I agree to the Terms and Privacy Policy.</span>
              </label>

              {error && <p style={{ marginTop: '0.75rem', fontSize: '0.8rem', color: '#dc2626' }}>{error}</p>}
              <button
                type="submit"
                disabled={!isValidEmail || !agreed || isSubmitting}
                style={{ marginTop: '1.25rem', width: '100%', height: '48px', borderRadius: '12px', border: 'none', backgroundColor: isValidEmail && agreed ? '#0a0a0a' : '#d4d2cc', color: '#fff', fontWeight: 600, cursor: isValidEmail && agreed ? 'pointer' : 'not-allowed' }}
              >
                {isSubmitting ? 'Sending…' : 'Send signup code'}
              </button>
            </form>

            <p style={{ marginTop: '1.5rem', fontSize: '0.8rem', color: '#737373', textAlign: 'center' }}>
              Already have an account?{' '}
              <button type="button" onClick={openLogin} style={{ color: '#0a0a0a', fontWeight: 600, textDecoration: 'underline', background: 'none', border: 'none', cursor: 'pointer' }}>
                Login
              </button>
            </p>
          </>
        ) : (
          <>
            {/* Logo */}
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.25rem' }}>
              <Image src="/assets/images/app_logo.png" alt="Optimus AI" width={72} height={72} style={{ borderRadius: '16px' }} priority />
            </div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#0a0a0a', margin: 0 }}>Check your email</h2>
            <p style={{ marginTop: '0.5rem', fontSize: '0.9rem', color: '#525252' }}>Code sent to <strong>{email}</strong></p>

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', marginTop: '1.5rem' }}>
              {otpDigits.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => { otpRefs.current[i] = el; }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  autoFocus={i === 0}
                  onChange={(e) => handleOtpChange(i, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(i, e)}
                  onPaste={i === 0 ? handleOtpPaste : undefined}
                  disabled={isSubmitting}
                  style={{ width: '46px', height: '54px', textAlign: 'center', fontSize: '1.25rem', fontWeight: 600, borderRadius: '10px', border: '1px solid rgba(0,0,0,0.15)', backgroundColor: '#fff' }}
                />
              ))}
            </div>

            {error && <p style={{ marginTop: '1rem', fontSize: '0.8rem', color: '#dc2626' }}>{error}</p>}

            <p style={{ marginTop: '1.25rem', fontSize: '0.8rem', color: '#737373' }}>
              {cooldown > 0 ? `Resend in ${cooldown}s` : (
                <button type="button" onClick={handleResend} disabled={isSubmitting} style={{ color: '#0a0a0a', fontWeight: 600, textDecoration: 'underline', background: 'none', border: 'none', cursor: 'pointer' }}>
                  Resend code
                </button>
              )}
            </p>
            <button type="button" onClick={() => setStep('email')} style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: '#a3a3a3', background: 'none', border: 'none', cursor: 'pointer' }}>
              ← Use a different email
            </button>
          </>
        )}
      </div>
    </div>
  );
}
