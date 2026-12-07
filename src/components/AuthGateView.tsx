import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  FileText,
  KeyRound,
  Mail,
  ShieldCheck,
  User as UserIcon,
  X,
  Zap,
} from 'lucide-react';
import {
  loginMemberWithId,
  MemberSession,
  oneClickSignupMember,
  registerMemberByEmail,
} from '../services/authService';
import { ToastKind } from '../types/game';
import { SettingsPolicyModal } from './SettingsPolicyModal';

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

  // Sign Up state (Email -> Name -> Continue OR One-Click Sign Up)
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [generatedCreds, setGeneratedCreds] =
    useState<GeneratedCredentials | null>(null);

  // 1-Minute (60-second) Credentials Popup state
  const [credsPopupOpen, setCredsPopupOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [hasCopiedCreds, setHasCopiedCreds] = useState(false);
  const [copiedField, setCopiedField] = useState<'id' | 'pass' | 'both' | null>(
    null
  );

  // Login state (10-digit User ID + 10-char Capital Password)
  const [loginUserId, setLoginUserId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [busy, setBusy] = useState(false);

  // Policy modal
  const [policyOpen, setPolicyOpen] = useState(false);

  // 60-second countdown timer while popup is open
  useEffect(() => {
    if (!credsPopupOpen) return;
    if (secondsLeft <= 0) {
      setCredsPopupOpen(false);
      setAuthTab('login');
      return;
    }
    const timer = setTimeout(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [credsPopupOpen, secondsLeft]);

  const openCredentialsPopup = (creds: GeneratedCredentials) => {
    setGeneratedCreds(creds);
    setHasCopiedCreds(false);
    setCopiedField(null);
    setSecondsLeft(60);
    setCredsPopupOpen(true);
  };

  const handleCopy = async (text: string, field: 'id' | 'pass' | 'both') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setHasCopiedCreds(true);
      setTimeout(() => setCopiedField(null), 1800);
      onToast('success', 'Copied!', 'Ab Login tab me ID & Password daal kar login karein.');
    } catch {
      setHasCopiedCreds(true);
      onToast('error', 'Copy failed', 'Please select and copy manually.');
    }
  };

  const handleProceedToLogin = () => {
    setCredsPopupOpen(false);
    setAuthTab('login');
  };

  const handleCreateIdByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !displayName.trim() || busy) return;
    setBusy(true);
    try {
      const res = await registerMemberByEmail(email.trim(), displayName.trim());
      openCredentialsPopup({
        userId10: res.userId10,
        password: res.password,
        email: res.email,
        displayName: res.displayName,
      });
      setEmail('');
      setDisplayName('');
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

  const handleOneClickSignUp = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await oneClickSignupMember();
      openCredentialsPopup({
        userId10: res.userId10,
        password: res.password,
        email: '',
        displayName: res.displayName,
      });
    } catch (err) {
      onToast(
        'error',
        'One-Click Sign Up failed',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLoginWithId = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginUserId.length !== 10 || loginPassword.length !== 10 || busy) {
      return;
    }
    setBusy(true);
    try {
      const session = await loginMemberWithId(
        loginUserId.trim(),
        loginPassword.trim().toUpperCase()
      );
      setGeneratedCreds(null);
      setCredsPopupOpen(false);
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

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col justify-center px-4 py-8">
      <div className="w-full max-w-md mx-auto space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 text-white text-xs font-bold tracking-wide">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>ArkingWin Parity</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Welcome to ArkingWin
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Use One-Click Sign Up or Email to get your 10-digit User ID &amp;
            CAPITAL password, then log in.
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
            <div className="space-y-4">
              {/* One-Click Sign Up */}
              <button
                type="button"
                disabled={busy}
                onClick={handleOneClickSignUp}
                className="w-full min-h-[48px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99]"
              >
                <Zap className="w-4 h-4 text-amber-400" />
                <span>
                  {busy ? 'Creating Account...' : 'One-Click Sign Up (Instant ID)'}
                </span>
              </button>

              <div className="relative py-0.5">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                  <span className="bg-white px-2.5 text-slate-400 font-semibold">
                    Or sign up with Email &amp; Name
                  </span>
                </div>
              </div>

              <form onSubmit={handleCreateIdByEmail} className="space-y-3.5">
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
                  disabled={
                    busy || !email.trim() || displayName.trim().length < 2
                  }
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

              {generatedCreds && !credsPopupOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setSecondsLeft(60);
                    setCredsPopupOpen(true);
                  }}
                  className="w-full py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold hover:bg-emerald-100 transition-colors"
                >
                  View Last Generated ID ({generatedCreds.userId10})
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleLoginWithId} className="space-y-3.5">
              {generatedCreds && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0 text-[11px] text-emerald-950">
                    <span className="font-bold">Saved ID:</span>{' '}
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

          {/* Terms & Policy Footer */}
          <div className="pt-3 border-t border-slate-100 text-center">
            <button
              type="button"
              onClick={() => setPolicyOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Terms &amp; Conditions · Privacy Policy</span>
            </button>
          </div>
        </section>
      </div>

      {/* 1-Minute Credentials Popup Modal */}
      {credsPopupOpen && generatedCreds && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Generated User ID and Password"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-emerald-200 overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold truncate">
                    Save Your Login ID &amp; Password
                  </h2>
                  <p className="text-[11px] text-slate-300 truncate">
                    {generatedCreds.displayName}
                    {generatedCreds.email ? ` · ${generatedCreds.email}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-mono font-bold tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{secondsLeft}s</span>
                </span>
                {hasCopiedCreds && (
                  <button
                    type="button"
                    onClick={handleProceedToLogin}
                    aria-label="Close popup"
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Copy your <strong>10-digit User ID</strong> and{' '}
                <strong>10-character CAPITAL password</strong> below before this
                popup closes ({secondsLeft}s remaining). You will use them on
                the Login screen.
              </p>

              <div className="space-y-2.5">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2">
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
                    onClick={() => handleCopy(generatedCreds.userId10, 'id')}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center gap-1.5 shrink-0"
                  >
                    {copiedField === 'id' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedField === 'id' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2">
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
                    onClick={() => handleCopy(generatedCreds.password, 'pass')}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center gap-1.5 shrink-0"
                  >
                    {copiedField === 'pass' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedField === 'pass' ? 'Copied' : 'Copy'}</span>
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
                className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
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

              <button
                type="button"
                disabled={!hasCopiedCreds}
                onClick={handleProceedToLogin}
                className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <span>
                  {hasCopiedCreds
                    ? 'Copied! Go to Login'
                    : 'Copy ID & Password First to Login'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <SettingsPolicyModal
        isOpen={policyOpen}
        policyOnly
        initialTab="policy"
        onClose={() => setPolicyOpen(false)}
        onToast={onToast}
      />
    </div>
  );
}
