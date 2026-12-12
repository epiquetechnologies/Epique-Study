import React, { useState } from 'react';
import { ArrowRight, KeyRound, Lock, LogIn, Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { apiUrl, isNativeStandaloneApp } from '../utils/api';
import { redeemBetaCodeLocally } from '../utils/betaCodes';

interface BetaAccessGateProps {
  mode: 'code_required' | 'trial_expired';
  trialRemainingMs: number;
  isGuest: boolean;
  authError?: string | null;
  onRedeemSuccess: (result: { betaToken: string; trialStartedAt: number; codeHash: string }) => void;
  onSignInGoogle: () => Promise<void>;
}

export const BetaAccessGate: React.FC<BetaAccessGateProps> = ({
  mode,
  isGuest,
  authError,
  onRedeemSuccess,
  onSignInGoogle,
}) => {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const handleSubmitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) {
      setErrorMsg('Please enter your one-time Beta Access Code (e.g. EPQ-XXXX-XXXX).');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      // 1. Try server redemption on Web with a 3.5s timeout (skip directly to local crypto in standalone APK/EXE)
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
              setErrorMsg(data.error || 'Could not validate access code.');
              return;
            }
            onRedeemSuccess({
              betaToken: data.betaToken,
              trialStartedAt: data.trialStartedAt || Date.now(),
              codeHash: data.codeHash,
            });
            return;
          }
        } catch {
          // Backend not reachable
        }
      }

      // 2. Standalone APK / Offline fallback: Verify locally via WebCrypto SHA-256
      const localResult = await redeemBetaCodeLocally(cleaned);
      if (!localResult.ok || !localResult.betaToken || !localResult.codeHash) {
        setErrorMsg(localResult.error || 'Invalid Beta Access Code.');
        return;
      }

      onRedeemSuccess({
        betaToken: localResult.betaToken,
        trialStartedAt: localResult.trialStartedAt || Date.now(),
        codeHash: localResult.codeHash,
      });
    } catch {
      setErrorMsg('Could not validate code. Please check your code or contact Epique Technologies.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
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

  const isExpired = mode === 'trial_expired';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isExpired ? 'Guest Preview Complete' : 'Epique Study Studio Beta Access'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#F4F4F6]/[0.97] dark:bg-[#0B0B0D]/[0.97] md:bg-[#F4F4F6]/92 md:dark:bg-[#0B0B0D]/92 md:backdrop-blur-xl p-4"
    >
      <div className="w-full max-w-md rounded-[28px] bg-white dark:bg-[#16161A] p-6 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.14)] space-y-5">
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

        {isExpired ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
                5-Minute Guest Preview Complete
              </h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
                To keep Epique Study Studio fast and fair during Beta testing, sign in with your Google account after the 5-minute guest preview to continue studying and sync your notes.
              </p>
            </div>

            {(errorMsg || authError) && (
              <div className="rounded-2xl bg-neutral-100 dark:bg-[#222227] px-3.5 py-2.5 text-xs font-medium text-neutral-900 dark:text-neutral-100">
                {errorMsg || authError}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={signingIn}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] py-3 text-sm font-semibold hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              <span>{signingIn ? 'Signing in...' : 'Sign in with Google to Continue'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
                Enter One-Time Beta Access Code
              </h2>
              <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
                Unlock instant access with zero API key setup. Includes a 5-minute guest preview before Google Sign-In is required.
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
                  Already activated on your Google account?
                </span>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={signingIn}
                  className="text-xs font-semibold text-neutral-950 dark:text-white underline underline-offset-2 hover:opacity-80 shrink-0"
                >
                  {signingIn ? 'Checking...' : 'Sign in'}
                </button>
              </div>
            )}
          </div>
        )}

        <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2 text-[11px] text-neutral-500 dark:text-neutral-400">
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
