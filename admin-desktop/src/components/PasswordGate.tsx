import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, LogIn, ShieldCheck } from 'lucide-react';
import { unlockAdminDesktop } from '../adminApi';
import {
  ADMIN_EMAIL,
  signInAdminWithEmail,
  signInAdminWithGoogle,
} from '../firebaseAdminClient';

interface PasswordGateProps {
  desktopUnlocked: boolean;
  firebaseVerified: boolean;
  onDesktopUnlocked: () => void;
  onFirebaseVerified: () => void;
  currentEmail?: string | null;
}

export const PasswordGate: React.FC<PasswordGateProps> = ({
  desktopUnlocked,
  firebaseVerified,
  onDesktopUnlocked,
  onFirebaseVerified,
  currentEmail,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showEmailLogin, setShowEmailLogin] = useState(false);
  const [fbEmail, setFbEmail] = useState(ADMIN_EMAIL);
  const [fbPassword, setFbPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setUnlocking(true);
    setError(null);
    const result = await unlockAdminDesktop(password);
    setUnlocking(false);
    if (!result.ok) {
      setError(result.error || 'Incorrect password.');
      return;
    }
    setPassword('');
    onDesktopUnlocked();
  };

  const handleGoogleConnect = async () => {
    setAuthBusy(true);
    setError(null);
    try {
      await signInAdminWithGoogle();
      onFirebaseVerified();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbEmail.trim() || !fbPassword) return;
    setAuthBusy(true);
    setError(null);
    try {
      await signInAdminWithEmail(fbEmail, fbPassword);
      setFbPassword('');
      onFirebaseVerified();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 flex items-center justify-center shrink-0">
            {desktopUnlocked ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {desktopUnlocked ? 'Connect Firebase Admin' : 'Epique Admin Console'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {desktopUnlocked
                ? `Verify ${ADMIN_EMAIL} to access Firestore live data`
                : 'Enter administrator password to unlock console'}
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {!desktopUnlocked ? (
          <form onSubmit={handleUnlockSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="admin-password-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Admin Password
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-password-input"
                  data-testid="admin-password-input"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  autoFocus
                  autoComplete="current-password"
                  className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              data-testid="admin-unlock-btn"
              disabled={unlocking || !password}
              className="w-full h-11 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-45 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>{unlocking ? 'Verifying...' : 'Unlock Admin Console'}</span>
            </button>
          </form>
        ) : !firebaseVerified ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D11] p-3.5 text-xs text-slate-600 dark:text-slate-400 space-y-1">
              <div className="font-semibold text-slate-900 dark:text-white">
                Console Unlocked · Database Verification Needed
              </div>
              <p>
                Sign in once with <span className="font-code-mono">{ADMIN_EMAIL}</span> so
                Firestore security rules authorize reading activities and messaging chat inboxes.
              </p>
              {currentEmail && currentEmail !== ADMIN_EMAIL && (
                <p className="text-amber-600 dark:text-amber-400 pt-1">
                  Currently signed in as {currentEmail}. Switch to {ADMIN_EMAIL}.
                </p>
              )}
            </div>

            <button
              type="button"
              data-testid="admin-google-signin-btn"
              onClick={handleGoogleConnect}
              disabled={authBusy}
              className="w-full h-11 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-45 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{authBusy ? 'Connecting...' : 'Sign in with Google'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowEmailLogin((v) => !v)}
              className="w-full text-center text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white py-1"
            >
              {showEmailLogin ? 'Hide email sign-in' : 'Use verified admin email & password'}
            </button>

            {showEmailLogin && (
              <form onSubmit={handleEmailConnect} className="space-y-3 pt-1">
                <input
                  type="email"
                  value={fbEmail}
                  onChange={(e) => setFbEmail(e.target.value)}
                  placeholder={ADMIN_EMAIL}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                />
                <input
                  type="password"
                  value={fbPassword}
                  onChange={(e) => setFbPassword(e.target.value)}
                  placeholder="Firebase account password"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                />
                <button
                  type="submit"
                  disabled={authBusy || !fbPassword}
                  className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45"
                >
                  Connect with Email
                </button>
              </form>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};
