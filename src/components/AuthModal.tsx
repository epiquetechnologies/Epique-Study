import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, KeyRound, Lock, LogIn, Mail, UserPlus, X } from 'lucide-react';
import type { SyllabusBoard } from '../types/study';
import { apiUrl, isNativeAndroid, isNativeStandaloneApp } from '../utils/api';
import { redeemBetaCodeLocally } from '../utils/betaCodes';
import { BrandLogo } from './BrandLogo';
import { GradeLevelSelector } from './GradeLevelSelector';

export interface EmailSignupDetails {
  email: string;
  password: string;
  displayName: string;
  gradeLevel: string;
  targetExam: SyllabusBoard;
  betaActivation?: {
    betaToken: string;
    trialStartedAt: number;
    codeHash: string;
  };
}

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  betaUnlocked: boolean;
  onSignInGoogle: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (details: EmailSignupDetails) => Promise<void>;
  initialTab?: 'signin' | 'signup';
  subtitle?: string;
}

const SYLLABUS_OPTIONS: SyllabusBoard[] = ['ZIMSEC', 'Cambridge IGCSE', 'IB Diploma', 'General'];

export async function verifyAndRedeemLicenseCode(rawCode: string): Promise<{
  betaToken: string;
  trialStartedAt: number;
  codeHash: string;
}> {
  const cleaned = rawCode.trim().toUpperCase();
  if (!cleaned) {
    throw new Error('Please enter your one-time Beta Access Code (e.g. EPQ-XXXX-XXXX).');
  }

  if (!isNativeStandaloneApp()) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const resp = await fetch(apiUrl('/api/beta/redeem'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleaned }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const raw = await resp.text();
      const trimmed = raw.trimStart();
      if (trimmed && !trimmed.startsWith('<')) {
        const data = JSON.parse(raw) as {
          ok?: boolean;
          betaToken?: string;
          trialStartedAt?: number;
          codeHash?: string;
          error?: string;
        };
        if (!resp.ok || !data.ok || !data.betaToken || !data.codeHash) {
          throw new Error(data.error || 'Could not validate access code.');
        }
        return {
          betaToken: data.betaToken,
          trialStartedAt: data.trialStartedAt || Date.now(),
          codeHash: data.codeHash,
        };
      }
    } catch (err) {
      if (err instanceof Error && !err.message.includes('fetch') && !err.message.includes('Abort')) {
        throw err;
      }
    }
  }

  const localResult = await redeemBetaCodeLocally(cleaned);
  if (!localResult.ok || !localResult.betaToken || !localResult.codeHash) {
    throw new Error(localResult.error || 'Invalid Beta Access Code.');
  }
  return {
    betaToken: localResult.betaToken,
    trialStartedAt: localResult.trialStartedAt || Date.now(),
    codeHash: localResult.codeHash,
  };
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  betaUnlocked,
  onSignInGoogle,
  onEmailSignIn,
  onEmailSignUp,
  initialTab = 'signin',
  subtitle,
}) => {
  const isAndroid = isNativeAndroid();
  const [tab, setTab] = useState<'signin' | 'signup'>(initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [targetExam, setTargetExam] = useState<SyllabusBoard>('ZIMSEC');
  const [licenseCode, setLicenseCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGoogle = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onSignInGoogle();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg('Please enter your email address and password.');
      return;
    }

    if (tab === 'signup') {
      if (!displayName.trim()) {
        setErrorMsg('Please enter your scholar display name.');
        return;
      }
      if (!gradeLevel.trim()) {
        setErrorMsg('Please select or enter your Grade / Form / Class level.');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (tab === 'signin') {
        await onEmailSignIn(email.trim(), password);
        onClose();
      } else {
        let betaActivation: EmailSignupDetails['betaActivation'] | undefined;
        if (!betaUnlocked) {
          betaActivation = await verifyAndRedeemLicenseCode(licenseCode);
        }
        await onEmailSignUp({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          gradeLevel: gradeLevel.trim(),
          targetExam,
          betaActivation,
        });
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to Epique Study Studio"
      onClick={onClose}
      className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-[28px] bg-white dark:bg-[#16161A] p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto no-scrollbar text-neutral-950 dark:text-neutral-100"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BrandLogo className="w-9 h-9" />
            <div>
              <h2 className="text-base font-bold tracking-tight">Epique Scholar Account</h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {subtitle || 'Sync notes, daily XP, and study circles in Firebase'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Google Sign-In strictly on Web and Windows Desktop (never Android APK) */}
        {!isAndroid && (
          <>
            <button
              type="button"
              onClick={handleGoogle}
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] py-2.5 text-xs font-semibold hover:opacity-90 disabled:opacity-60"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{submitting ? 'Connecting...' : 'Continue with Google'}</span>
            </button>

            <div className="flex items-center gap-3 text-[11px] text-neutral-400">
              <span className="h-px flex-1 bg-black/[0.08] dark:bg-white/[0.08]" />
              <span>or use Email</span>
              <span className="h-px flex-1 bg-black/[0.08] dark:bg-white/[0.08]" />
            </div>
          </>
        )}

        {/* Mode Switcher: Sign In vs Create Account */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[#F4F4F6] dark:bg-[#222227]">
          <button
            type="button"
            onClick={() => {
              setTab('signin');
              setErrorMsg(null);
            }}
            className={`py-1.5 rounded-full text-xs font-semibold transition-colors ${
              tab === 'signin'
                ? 'bg-white dark:bg-[#141416] text-neutral-950 dark:text-white shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            Email Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('signup');
              setErrorMsg(null);
            }}
            className={`py-1.5 rounded-full text-xs font-semibold transition-colors ${
              tab === 'signup'
                ? 'bg-white dark:bg-[#141416] text-neutral-950 dark:text-white shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmitEmail} className="space-y-3">
          {tab === 'signup' && (
            <>
              {!betaUnlocked && (
                <div>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                    <KeyRound className="w-3 h-3" />
                    Beta License Code
                  </label>
                  <input
                    type="text"
                    required
                    value={licenseCode}
                    onChange={(e) => setLicenseCode(e.target.value.toUpperCase())}
                    placeholder="EPQ-XXXX-XXXX"
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] text-xs font-bold font-digits tracking-wider uppercase focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                  Scholar Full Name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Tendai M., Maya Lin"
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] text-xs focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
                />
              </div>

              <GradeLevelSelector value={gradeLevel} onChange={setGradeLevel} compact />

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                  Target Curriculum / Syllabus
                </label>
                <select
                  value={targetExam}
                  onChange={(e) => setTargetExam(e.target.value as SyllabusBoard)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] text-xs font-semibold focus:outline-none"
                >
                  {SYLLABUS_OPTIONS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
              <Mail className="w-3 h-3" />
              Email Address
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="scholar@example.com"
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] text-xs focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
            />
          </div>

          <div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
              <Lock className="w-3 h-3" />
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={tab === 'signup' ? 'At least 6 characters' : 'Enter your password'}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] text-xs focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
            />
          </div>

          {tab === 'signup' && (
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Instant activation — no email verification link required.
            </p>
          )}

          {errorMsg && (
            <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] py-2.5 text-xs font-semibold hover:opacity-90 disabled:opacity-60"
          >
            {tab === 'signup' ? <UserPlus className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
            <span>
              {submitting
                ? tab === 'signup'
                  ? 'Creating Account...'
                  : 'Signing In...'
                : tab === 'signup'
                  ? 'Create Account & Save Profile'
                  : 'Sign In with Email'}
            </span>
          </button>
        </form>
      </motion.div>
    </div>
  );
};
