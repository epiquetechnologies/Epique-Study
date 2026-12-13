import React, { useState } from 'react';
import {
  ArrowRight,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  MessageCircle,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { SyllabusBoard } from '../types/study';
import { BrandLogo } from './BrandLogo';
import { isNativeAndroid } from '../utils/api';
import { GradeLevelSelector } from './GradeLevelSelector';
import { type EmailSignupDetails, verifyAndRedeemLicenseCode } from './AuthModal';

interface BetaAccessGateProps {
  mode: 'code_required' | 'trial_expired';
  trialRemainingMs: number;
  isGuest: boolean;
  authError?: string | null;
  onRedeemSuccess: (result: { betaToken: string; trialStartedAt: number; codeHash: string }) => void;
  onSignInGoogle: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (details: EmailSignupDetails) => Promise<void>;
}

const SYLLABUS_OPTIONS: SyllabusBoard[] = ['ZIMSEC', 'Cambridge IGCSE', 'IB Diploma', 'General'];

export const BetaAccessGate: React.FC<BetaAccessGateProps> = ({
  mode,
  isGuest,
  authError,
  onRedeemSuccess,
  onSignInGoogle,
  onEmailSignIn,
  onEmailSignUp,
}) => {
  const isAndroid = isNativeAndroid();
  const [panelMode, setPanelMode] = useState<'license' | 'signin' | 'signup'>(
    mode === 'trial_expired' ? (isAndroid ? 'signup' : 'signin') : 'license',
  );
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [targetExam, setTargetExam] = useState<SyllabusBoard>('ZIMSEC');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const handleSubmitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await verifyAndRedeemLicenseCode(code);
      onRedeemSuccess(result);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not validate code. Please check your code or contact Epique Technologies.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (isAndroid) return;
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await onSignInGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Please enter your email address and password.');
      return;
    }

    if (panelMode === 'signup') {
      if (!displayName.trim()) {
        setErrorMsg('Please enter your full scholar name.');
        return;
      }
      if (!gradeLevel.trim()) {
        setErrorMsg('Please choose or enter your Grade / Form / Class level.');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (panelMode === 'signin') {
        await onEmailSignIn(email.trim(), password);
      } else {
        const betaActivation =
          mode === 'code_required' ? await verifyAndRedeemLicenseCode(code) : undefined;
        await onEmailSignUp({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          gradeLevel: gradeLevel.trim(),
          targetExam,
          betaActivation,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const isExpired = mode === 'trial_expired';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isExpired ? 'Guest Preview Complete' : 'Epique Study Studio Beta Access'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#F4F4F6]/[0.97] dark:bg-[#0B0B0D]/[0.97] md:bg-[#F4F4F6]/92 md:dark:bg-[#0B0B0D]/92 md:backdrop-blur-xl p-4 overflow-y-auto"
    >
      <div className="w-full max-w-md rounded-[28px] bg-white dark:bg-[#16161A] p-6 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.14)] space-y-4 my-auto max-h-[92dvh] overflow-y-auto no-scrollbar">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2.5">
            <BrandLogo className="w-9 h-9" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Epique Technologies · Beta
              </p>
              <h1 className="text-lg font-bold tracking-tight text-neutral-950 dark:text-white">
                Epique Study Studio
              </h1>
            </div>
          </div>

          <span className="w-9 h-9 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center text-neutral-800 dark:text-neutral-200 shrink-0">
            {isExpired ? <Lock className="w-4 h-4" /> : <KeyRound className="w-4 h-4" />}
          </span>
        </div>

        {/* Navigation Switcher */}
        <div className="flex items-center gap-1 p-1 rounded-full bg-[#F4F4F6] dark:bg-[#222227] text-xs font-semibold">
          {!isExpired && (
            <button
              type="button"
              onClick={() => {
                setPanelMode('license');
                setErrorMsg(null);
              }}
              className={`flex-1 py-1.5 rounded-full transition-colors ${
                panelMode === 'license'
                  ? 'bg-white dark:bg-[#141416] text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              License
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPanelMode('signup');
              setErrorMsg(null);
            }}
            className={`flex-1 py-1.5 rounded-full transition-colors ${
              panelMode === 'signup'
                ? 'bg-white dark:bg-[#141416] text-neutral-950 dark:text-white shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            Create Account
          </button>
          <button
            type="button"
            onClick={() => {
              setPanelMode('signin');
              setErrorMsg(null);
            }}
            className={`flex-1 py-1.5 rounded-full transition-colors ${
              panelMode === 'signin'
                ? 'bg-white dark:bg-[#141416] text-neutral-950 dark:text-white shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            Sign In
          </button>
        </div>

        {panelMode === 'license' && !isExpired ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
                Enter One-Time Beta Access Code
              </h2>
              <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
                {isAndroid
                  ? 'Unlock instant access with zero API key setup. Includes a 5-minute guest preview before creating your scholar account.'
                  : 'Unlock instant access with zero API key setup. Includes a 5-minute guest preview before signing in.'}
              </p>
            </div>

            <form onSubmit={handleSubmitCode} className="space-y-3">
              <div>
                <label
                  htmlFor="beta-access-code-input"
                  className="block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5"
                >
                  Single-Use License Code
                </label>
                <input
                  id="beta-access-code-input"
                  type="text"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.toUpperCase());
                    setErrorMsg(null);
                  }}
                  placeholder="EPQ-XXXX-XXXX"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={20}
                  className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-4 py-3 text-sm font-bold font-digits tracking-wider text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white uppercase"
                />
              </div>

              {(errorMsg || authError) && (
                <div className="rounded-2xl bg-neutral-100 dark:bg-[#222227] px-3.5 py-2.5 text-xs font-medium text-neutral-900 dark:text-neutral-100">
                  {errorMsg || authError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] py-3 text-sm font-semibold hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-60"
              >
                <span>{submitting ? 'Verifying Code...' : 'Activate Beta Access'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {isGuest && (
              <div className="pt-1 flex items-center justify-between gap-2">
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Already have an account?
                </span>
                <button
                  type="button"
                  onClick={() => setPanelMode('signin')}
                  className="text-xs font-semibold text-neutral-950 dark:text-white underline underline-offset-2 hover:opacity-80 shrink-0"
                >
                  Sign in
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            {isExpired && (
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-neutral-950 dark:text-white">
                  5-Minute Guest Preview Complete
                </h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {isAndroid
                    ? 'Create your Epique scholar account or sign in with email to save your notes and keep studying.'
                    : 'Sign in with Google or email to save your notes and continue studying.'}
                </p>
              </div>
            )}

            {!isAndroid && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={signingIn || submitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] py-2.5 text-xs font-semibold hover:opacity-90 disabled:opacity-60"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{signingIn ? 'Connecting...' : 'Continue with Google'}</span>
                </button>

                <div className="flex items-center gap-3 text-[11px] text-neutral-400">
                  <span className="h-px flex-1 bg-black/[0.08] dark:bg-white/[0.08]" />
                  <span>or use Email</span>
                  <span className="h-px flex-1 bg-black/[0.08] dark:bg-white/[0.08]" />
                </div>
              </>
            )}

            <form onSubmit={handleEmailAuth} className="space-y-2.5">
              {panelMode === 'signup' && (
                <>
                  {!isExpired && (
                    <div>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                        <KeyRound className="w-3 h-3" />
                        Beta License Code
                      </label>
                      <input
                        type="text"
                        required
                        value={code}
                        onChange={(e) => setCode(e.target.value.toUpperCase())}
                        placeholder="EPQ-XXXX-XXXX"
                        className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-xs font-bold font-digits tracking-wider text-neutral-950 dark:text-white uppercase focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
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
                      placeholder="e.g. Tendai M., Alex Chen"
                      className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-xs text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
                    />
                  </div>

                  <GradeLevelSelector value={gradeLevel} onChange={setGradeLevel} compact />

                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                      Target Syllabus
                    </label>
                    <select
                      value={targetExam}
                      onChange={(e) => setTargetExam(e.target.value as SyllabusBoard)}
                      className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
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
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="scholar@example.com"
                  className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-xs text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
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
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={panelMode === 'signup' ? 'At least 6 characters' : 'Enter password'}
                  className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-xs text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
                />
              </div>

              {panelMode === 'signup' && (
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Instant account activation — no email verification required.
                </p>
              )}

              {(errorMsg || authError) && (
                <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                  {errorMsg || authError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || signingIn}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] py-2.5 text-xs font-semibold hover:opacity-90 disabled:opacity-60"
              >
                {panelMode === 'signup' ? (
                  <UserPlus className="w-3.5 h-3.5" />
                ) : (
                  <ArrowRight className="w-3.5 h-3.5" />
                )}
                <span>
                  {submitting
                    ? panelMode === 'signup'
                      ? 'Creating Account...'
                      : 'Signing In...'
                    : panelMode === 'signup'
                      ? 'Create Account & Save Profile'
                      : 'Sign In with Email'}
                </span>
              </button>
            </form>
          </div>
        )}

        <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] space-y-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
          <p className="font-semibold text-neutral-700 dark:text-neutral-200">
            Need a Beta access code or support? Contact Epique Technologies:
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="mailto:epiquetechnologies@gmail.com"
              className="inline-flex items-center gap-1.5 font-medium text-neutral-800 dark:text-neutral-200 hover:underline"
            >
              <Mail className="w-3.5 h-3.5" />
              epiquetechnologies@gmail.com
            </a>
            <a
              href="https://wa.me/263780619021"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-neutral-800 dark:text-neutral-200 hover:underline"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Leon (+263 78 061 9021)
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
