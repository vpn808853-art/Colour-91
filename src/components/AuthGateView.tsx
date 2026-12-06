import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  KeyRound,
  LogIn,
  Mail,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import {
  loginMemberWithId,
  MemberSession,
  registerMemberByEmail,
  signInWithGoogle,
} from '../services/authService';
import { ToastKind } from '../types/game';

interface AuthGateViewProps {
  onMemberLogin: (session: MemberSession) => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

interface GeneratedCredentials {
  userId10: string;
  password: string;
  email: string;
  displayName: string;
}

export function AuthGateView({ onMemberLogin, onToast }: AuthGateViewProps) {
  const [authTab, setAuthTab] = useState<'signup' | 'login'>('signup');

  // Sign Up state (Email -> Name -> Continue -> 10-digit ID + 10-char Capital Password)
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [generatedCreds, setGeneratedCreds] =
    useState<GeneratedCredentials | null>(null);
  const [copiedField, setCopiedField] = useState<'id' | 'pass' | 'both' | null>(
    null
  );

  // Login state (10-digit User ID + 10-char Capital Password)
  const [loginUserId, setLoginUserId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleCopy = async (text: string, field: 'id' | 'pass' | 'both') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
      onToast('success', 'Copied!', 'Saved to clipboard.');
    } catch {
      onToast('error', 'Copy failed', 'Please select and copy manually.');
    }
  };

  const handleCreateId = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !displayName.trim() || busy) return;
    setBusy(true);
    try {
      const res = await registerMemberByEmail(email.trim(), displayName.trim());
      setGeneratedCreds({
        userId10: res.userId10,
        password: res.password,
        email: res.email,
        displayName: res.displayName,
      });
      onToast(
        'success',
        '10-Digit User ID & Password Created!',
        'Copy your ID and password, then click Proceed to Login.'
      );
    } catch (err) {
      onToast(
        'error',
        'Could not create ID',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLoginWithId = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      loginUserId.length !== 10 ||
      loginPassword.length !== 10 ||
      busy
    ) {
      return;
    }
    setBusy(true);
    try {
      const session = await loginMemberWithId(
        loginUserId.trim(),
        loginPassword.trim().toUpperCase()
      );
      setGeneratedCreds(null);
      setLoginUserId('');
      setLoginPassword('');
      onMemberLogin(session);
      onToast('success', 'Login Successful', `Welcome, ${session.displayName}!`);
    } catch (err) {
      onToast(
        'error',
        'Login failed',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await signInWithGoogle();
      onToast('success', 'Signed in with Google', 'Welcome to ChromaWin!');
    } catch (err) {
      onToast(
        'error',
        'Google Sign-In failed',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col justify-center px-4 py-8">
      <div className="w-full max-w-md mx-auto space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 text-white text-xs font-bold tracking-wide">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>ChromaWin Parity</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Welcome to ChromaWin
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Sign up with Email &amp; Name to get your 10-digit User ID &amp;
            Password, or log in to enter Home.
          </p>
        </div>

        {/* Auth Card */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
          {/* 2-Tab Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setAuthTab('signup')}
              className={`min-h-[42px] px-3 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                authTab === 'signup'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign Up (Get ID)
            </button>
            <button
              type="button"
              onClick={() => setAuthTab('login')}
              className={`min-h-[42px] px-3 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                authTab === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Login (User ID)
            </button>
          </div>

          {authTab === 'signup' ? (
            generatedCreds ? (
              <div className="space-y-4">
                <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50/80 p-4 space-y-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-extrabold text-emerald-950">
                        Account ID Ready!
                      </h2>
                      <p className="text-[11px] text-emerald-800 truncate">
                        {generatedCreds.displayName} · {generatedCreds.email}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs font-medium text-emerald-900 leading-relaxed">
                    Copy your 10-digit User ID and 10-character CAPITAL password
                    below, then log in to open the Home page.
                  </p>

                  <div className="space-y-2.5">
                    <div className="bg-white border border-emerald-200 rounded-xl p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          10-Digit User ID
                        </p>
                        <p className="text-lg font-extrabold font-mono tabular-nums tracking-wider text-slate-900">
                          {generatedCreds.userId10}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(generatedCreds.userId10, 'id')
                        }
                        className="min-h-[38px] px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 shrink-0"
                      >
                        {copiedField === 'id' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedField === 'id' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>

                    <div className="bg-white border border-emerald-200 rounded-xl p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          10-Char Capital Password
                        </p>
                        <p className="text-lg font-extrabold font-mono tracking-wider text-slate-900">
                          {generatedCreds.password}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(generatedCreds.password, 'pass')
                        }
                        className="min-h-[38px] px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 shrink-0"
                      >
                        {copiedField === 'pass' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {copiedField === 'pass' ? 'Copied' : 'Copy'}
                        </span>
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        `User ID: ${generatedCreds.userId10}\nPassword: ${generatedCreds.password}`,
                        'both'
                      )
                    }
                    className="w-full min-h-[40px] rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {copiedField === 'both' ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    <span>
                      {copiedField === 'both'
                        ? 'Copied Both ID & Password!'
                        : 'Copy Both ID & Password'}
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setAuthTab('login')}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Go to Login</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setGeneratedCreds(null);
                    setEmail('');
                    setDisplayName('');
                  }}
                  className="w-full text-xs font-semibold text-slate-500 hover:text-slate-800 py-1"
                >
                  Create another account
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateId} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="gate-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    1. Email ID *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="gate-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Enter your email address"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="gate-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    2. Full Name *
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="gate-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={40}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy || !email.trim() || displayName.trim().length < 2}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>
                    {busy
                      ? 'Generating ID & Password...'
                      : 'Continue & Get 10-Digit ID'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )
          ) : (
            <form onSubmit={handleLoginWithId} className="space-y-3.5">
              {generatedCreds && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0 text-[11px] text-emerald-950">
                    <span className="font-bold">Generated:</span>{' '}
                    <span className="font-mono font-bold">
                      {generatedCreds.userId10}
                    </span>{' '}
                    / <span className="font-mono font-bold">{generatedCreds.password}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginUserId(generatedCreds.userId10);
                      setLoginPassword(generatedCreds.password);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold shrink-0"
                  >
                    Fill
                  </button>
                </div>
              )}

              <div>
                <label
                  htmlFor="gate-login-id"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  10-Digit User ID
                </label>
                <input
                  id="gate-login-id"
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={10}
                  pattern="\d{10}"
                  value={loginUserId}
                  onChange={(e) =>
                    setLoginUserId(
                      e.target.value.replace(/\D/g, '').slice(0, 10)
                    )
                  }
                  placeholder="Enter 10-digit numeric ID"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm font-mono tabular-nums tracking-wider"
                />
              </div>

              <div>
                <label
                  htmlFor="gate-login-pass"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  10-Char Capital Password
                </label>
                <input
                  id="gate-login-pass"
                  type="text"
                  required
                  maxLength={10}
                  autoCapitalize="characters"
                  value={loginPassword}
                  onChange={(e) =>
                    setLoginPassword(
                      e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, '')
                        .slice(0, 10)
                    )
                  }
                  placeholder="10-CHAR CAPITAL PASSWORD"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm font-mono tracking-wider uppercase"
                />
              </div>

              <button
                type="submit"
                disabled={
                  busy ||
                  loginUserId.length !== 10 ||
                  loginPassword.length !== 10
                }
                className="w-full min-h-[46px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <KeyRound className="w-4 h-4" />
                <span>{busy ? 'Logging in...' : 'Login to Home'}</span>
              </button>
            </form>
          )}

          {/* Divider + Google Sign-Up / Sign-In */}
          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
              <span className="bg-white px-2.5 text-slate-400 font-semibold">
                Or continue with Google
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>Continue with Google</span>
          </button>
        </section>
      </div>
    </div>
  );
}
