import React, { useState, useEffect } from 'react';
import { X, Shield } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function AuthModal() {
  const {
    authModalOpen,
    authModalMode,
    openAuthModal,
    closeAuthModal,
    setSession,
    publicSettings,
    notify,
  } = useApp();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    setError('');
    setInfoMsg('');
  }, [authModalMode, authModalOpen]);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const endpoint =
        authModalMode === 'register'
          ? '/api/auth/register'
          : authModalMode === 'forgot'
            ? '/api/auth/forgot-password'
            : authModalMode === 'setup-admin'
              ? '/api/auth/setup-admin'
              : '/api/auth/login';

      const body =
        authModalMode === 'forgot'
          ? { email }
          : authModalMode === 'login'
            ? { email, password }
            : { name, email, password };

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        token?: string;
        user?: Parameters<typeof setSession>[1];
        message?: string;
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || `Request failed (HTTP ${resp.status})`);
      }

      if (authModalMode === 'forgot') {
        setInfoMsg(data.message || 'Check your inbox for reset instructions.');
        return;
      }

      if (data.token && data.user) {
        setSession(data.token, data.user);
        notify(
          authModalMode === 'setup-admin'
            ? 'Administrator account configured.'
            : authModalMode === 'register'
              ? `Welcome to Mr.X Tools, ${data.user.name}.`
              : `Signed in as ${data.user.name}.`,
          'success'
        );
        setPassword('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication error.');
    } finally {
      setLoading(false);
    }
  };

  const titles = {
    login: 'Sign in to Mr.X Tools',
    register: 'Create your account',
    forgot: 'Reset your password',
    'setup-admin': 'Claim Initial Admin Account',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-850 shadow-2xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-xl font-bold text-slate-900 dark:text-white">
              {titles[authModalMode]}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {authModalMode === 'setup-admin'
                ? 'One-time setup to lock administrator access for this workspace.'
                : 'Sync favorites, usage history, and access protected APIs.'}
            </p>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-navy-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode switcher */}
        {authModalMode !== 'setup-admin' && (
          <div className="grid grid-cols-2 p-1 rounded-lg bg-slate-100 dark:bg-navy-900">
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                authModalMode === 'login'
                  ? 'bg-white dark:bg-navy-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('register')}
              className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                authModalMode === 'register'
                  ? 'bg-white dark:bg-navy-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Register
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {(authModalMode === 'register' || authModalMode === 'setup-admin') && (
            <div>
              <label
                htmlFor="auth-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>

          {authModalMode !== 'forgot' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="auth-password"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Password
                </label>
                {authModalMode === 'login' && (
                  <button
                    type="button"
                    onClick={() => openAuthModal('forgot')}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                required
                minLength={authModalMode === 'login' ? 1 : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={authModalMode === 'login' ? 'Enter password' : 'Minimum 8 characters'}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/60 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-xs text-blue-700 dark:text-blue-300">
              {infoMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-[#1877F2] hover:bg-[#166fe5] transition-colors cursor-pointer disabled:opacity-60"
          >
            {loading
              ? 'Please wait...'
              : authModalMode === 'register'
                ? 'Create Account'
                : authModalMode === 'forgot'
                  ? 'Request Reset Link'
                  : authModalMode === 'setup-admin'
                    ? 'Claim Admin Access'
                    : 'Sign In'}
          </button>
        </form>

        {!publicSettings.adminClaimed && authModalMode === 'login' && (
          <div className="pt-3 border-t border-[#dadde1] dark:border-[#3a3b3c]">
            <button
              type="button"
              onClick={() => openAuthModal('setup-admin')}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#e7f3ff] dark:bg-[#263951] text-xs font-semibold text-[#1877F2] dark:text-[#58a6ff] hover:opacity-90 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>First-run setup: Claim initial Admin account</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
