import React, { useEffect, useRef, useState } from 'react';
import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import { Phone, ShieldCheck, X } from 'lucide-react';
import type { CustomerUser } from '../types.ts';
import { apiRequest, setCustomerToken } from '../lib/api.ts';
import { hasFirebaseWebConfig, sendFirebasePhoneOtp } from '../lib/firebase.ts';

interface AuthModalProps {
  open: boolean;
  devOtpMode: boolean;
  onClose: () => void;
  onSuccess: (user: CustomerUser) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, devOtpMode, onClose, onSuccess }) => {
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [devCodeHint, setDevCodeHint] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const verifierRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (!open) {
      setError('');
      setDevCodeHint('');
      if (verifierRef.current) {
        try {
          verifierRef.current.clear();
        } catch {
          // ignore cleanup
        }
        verifierRef.current = null;
      }
    }
  }, [open]);

  if (!open) return null;

  const isFirebaseLive = hasFirebaseWebConfig();
  const cleanDigits = mobile.replace(/\D/g, '').slice(-10);
  const isValidIndianMobile = /^[6-9]\d{9}$/.test(cleanDigits);

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');
    if (!isValidIndianMobile) {
      setError('Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.');
      return;
    }

    const e164 = `+91${cleanDigits}`;
    setLoading(true);
    try {
      if (isFirebaseLive) {
        if (verifierRef.current) {
          verifierRef.current.clear();
          verifierRef.current = null;
        }
        const { confirmation, verifier } = await sendFirebasePhoneOtp(e164, 'gk-recaptcha-box');
        confirmationRef.current = confirmation;
        verifierRef.current = verifier;
        setStep('otp');
        setCooldown(30);
      } else if (devOtpMode) {
        const res = await apiRequest<{ ok: boolean; cooldownSeconds: number; devPreviewCode?: string }>(
          '/api/auth/dev-otp/request',
          {
            method: 'POST',
            body: JSON.stringify({ mobile: e164 }),
          }
        );
        if (res.devPreviewCode) setDevCodeHint(res.devPreviewCode);
        setStep('otp');
        setCooldown(res.cooldownSeconds || 30);
      } else {
        setError('Firebase Phone Authentication is not configured yet.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Enter the 6-digit OTP code.');
      return;
    }

    const e164 = `+91${cleanDigits}`;
    setLoading(true);
    try {
      if (isFirebaseLive) {
        if (!confirmationRef.current) {
          throw new Error('OTP session expired. Request a new code.');
        }
        const cred = await confirmationRef.current.confirm(otp.trim());
        const idToken = await cred.user.getIdToken();
        const data = await apiRequest<{ token: string; user: CustomerUser }>('/api/auth/firebase-login', {
          method: 'POST',
          body: JSON.stringify({ idToken }),
        });
        setCustomerToken(data.token);
        onSuccess(data.user);
        onClose();
      } else {
        const data = await apiRequest<{ token: string; user: CustomerUser }>('/api/auth/dev-otp/verify', {
          method: 'POST',
          body: JSON.stringify({ mobile: e164, otp: otp.trim() }),
        });
        setCustomerToken(data.token);
        onSuccess(data.user);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OTP code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-zinc-200 rounded-2xl w-full max-w-md p-6 sm:p-8 space-y-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#141414]">Customer Mobile Sign In</h2>
            <p className="text-xs text-zinc-500 mt-1">
              Verify your Indian mobile number via one-time passcode
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in modal"
            className="p-1.5 text-zinc-500 hover:text-[#141414] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isFirebaseLive && devOtpMode && (
          <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-3.5 text-xs text-zinc-600 space-y-1">
            <div className="font-semibold text-[#141414]">Development Test OTP Mode</div>
            <p>
              Firebase Phone Auth keys are not set yet. Use any valid 10-digit Indian number to test OTP verification locally. Live SMS delivery requires Firebase Blaze configuration.
            </p>
            {devCodeHint && (
              <p className="font-mono text-[#FF5A1F] font-semibold pt-1">
                Test OTP generated: {devCodeHint}
              </p>
            )}
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg p-3">
            {error}
          </div>
        )}

        {step === 'phone' ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-zinc-700">Mobile Number (India)</label>
              <div className="flex items-center border border-zinc-300 rounded-lg overflow-hidden focus-within:border-[#141414]">
                <span className="px-3.5 py-2.5 bg-zinc-100 text-sm font-mono font-semibold text-zinc-700 border-r border-zinc-300">
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  placeholder="9876543210"
                  value={cleanDigits}
                  onChange={(e) => setMobile(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 text-sm font-mono outline-none bg-white text-[#141414]"
                />
              </div>
            </div>

            {isFirebaseLive && <div id="gk-recaptcha-box" className="min-h-[78px]" />}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-5 text-sm font-semibold bg-[#141414] hover:bg-[#FF5A1F] text-white rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Phone className="w-4 h-4" />
              {loading ? 'Sending OTP...' : 'Send OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="flex items-center justify-between text-xs text-zinc-600 bg-zinc-50 px-3 py-2 rounded-lg">
              <span className="font-mono font-medium">+91 {cleanDigits}</span>
              <button
                type="button"
                onClick={() => {
                  setStep('phone');
                  setOtp('');
                  setDevCodeHint('');
                }}
                className="font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
              >
                Change
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-zinc-700">Enter 6-Digit OTP</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                autoFocus
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full px-4 py-3 text-center text-lg font-mono tracking-[0.4em] border border-zinc-300 rounded-lg outline-none focus:border-[#141414]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-5 text-sm font-semibold bg-[#FF5A1F] hover:bg-[#E5480F] text-white rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              {loading ? 'Verifying...' : 'Verify & Sign In'}
            </button>

            <div className="text-center">
              <button
                type="button"
                disabled={cooldown > 0 || loading}
                onClick={() => handleSendOtp()}
                className="text-xs font-semibold text-zinc-600 hover:text-[#141414] disabled:opacity-40 cursor-pointer"
              >
                {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
