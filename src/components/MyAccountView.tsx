import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Copy,
  History,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  Shield,
  UserCheck,
  X,
} from 'lucide-react';
import {
  loginMemberWithId,
  MemberSession,
  registerMemberByEmail,
  signInWithGoogle,
  signOutUser,
} from '../services/authService';
import {
  MAX_WITHDRAWAL,
  MIN_WITHDRAWAL,
  requestUpiWithdrawal,
} from '../services/upiService';
import {
  ToastKind,
  UpiDeposit,
  UpiWithdrawal,
  UserWallet,
  WalletTransaction,
} from '../types/game';

interface MyAccountViewProps {
  user: User | null;
  memberSession: MemberSession | null;
  wallet: UserWallet;
  isAdmin: boolean;
  deposits: UpiDeposit[];
  withdrawals: UpiWithdrawal[];
  transactions: WalletTransaction[];
  onOpenRecharge: () => void;
  onOpenAdmin: () => void;
  onMemberLogin: (session: MemberSession) => void;
  onMemberLogout: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

interface GeneratedCredentials {
  userId10: string;
  password: string;
  email: string;
}

export function MyAccountView({
  user,
  memberSession,
  wallet,
  isAdmin,
  deposits,
  withdrawals,
  transactions,
  onOpenRecharge,
  onOpenAdmin,
  onMemberLogin,
  onMemberLogout,
  onToast,
}: MyAccountViewProps) {
  const [authTab, setAuthTab] = useState<'register' | 'login'>('register');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loginUserId, setLoginUserId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [generatedCreds, setGeneratedCreds] =
    useState<GeneratedCredentials | null>(null);
  const [copiedField, setCopiedField] = useState<'id' | 'pass' | 'both' | null>(
    null
  );

  const [withdrawAmount, setWithdrawAmount] = useState('200');
  const [withdrawUpi, setWithdrawUpi] = useState('');
  const [wdBusy, setWdBusy] = useState(false);

  const [historyTab, setHistoryTab] = useState<
    'ledger' | 'deposits' | 'withdrawals'
  >('ledger');

  const isAuthenticated = Boolean(user || memberSession);

  const handleCopy = async (text: string, field: 'id' | 'pass' | 'both') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      onToast('error', 'Copy failed', 'Please copy manually.');
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithGoogle();
      setGeneratedCreds(null);
      onToast('success', 'Signed in with Google', 'Wallet synced.');
    } catch (err) {
      onToast(
        'error',
        'Google Sign-In failed',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegisterByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || authBusy) return;
    setAuthBusy(true);
    try {
      const res = await registerMemberByEmail(email.trim(), displayName.trim());
      setGeneratedCreds({
        userId10: res.userId10,
        password: res.password,
        email: res.email,
      });
      onMemberLogin({
        userId10: res.userId10,
        email: res.email,
        displayName: res.displayName,
        token: res.token,
      });
      setEmail('');
      setDisplayName('');
      onToast(
        'success',
        'User ID & Password Generated!',
        `ID: ${res.userId10} — Save your credentials carefully.`
      );
    } catch (err) {
      onToast(
        'error',
        'Could not create User ID',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoginWithId = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginUserId.trim() || !loginPassword.trim() || authBusy) return;
    setAuthBusy(true);
    try {
      const session = await loginMemberWithId(
        loginUserId.trim(),
        loginPassword.trim().toUpperCase()
      );
      setGeneratedCreds(null);
      onMemberLogin(session);
      setLoginUserId('');
      setLoginPassword('');
      onToast('success', 'Logged in', `Welcome back, ID ${session.userId10}`);
    } catch (err) {
      onToast(
        'error',
        'Login failed',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setGeneratedCreds(null);
    if (user) {
      await signOutUser();
    }
    if (memberSession) {
      onMemberLogout();
    }
    onToast('info', 'Signed out');
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (wdBusy) return;
    const amt = Number(withdrawAmount) || 0;
    setWdBusy(true);
    try {
      await requestUpiWithdrawal({
        uid: user?.uid ?? null,
        email: memberSession?.email || wallet.email,
        amount: amt,
        upiId: withdrawUpi,
      });
      onToast(
        'success',
        'Withdrawal requested',
        `₹${amt.toFixed(2)} deducted and queued for ${withdrawUpi}.`
      );
      setWithdrawUpi('');
    } catch (err) {
      onToast(
        'error',
        'Withdrawal failed',
        err instanceof Error ? err.message : 'Check UPI ID and balance.'
      );
    } finally {
      setWdBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Newly Generated 10-Digit User ID + 10-Char Capital Password Card */}
      {generatedCreds && (
        <section className="rounded-2xl border-2 border-emerald-500 bg-emerald-50/90 p-5 space-y-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-emerald-950">
                  Your New Login Credentials
                </h3>
                <p className="text-xs text-emerald-800">
                  Save this 10-digit User ID &amp; 10-char CAPITAL password for{' '}
                  <span className="font-semibold">{generatedCreds.email}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setGeneratedCreds(null)}
              aria-label="Dismiss credentials card"
              className="p-1.5 rounded-lg text-emerald-800 hover:bg-emerald-200/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-white border border-emerald-200 rounded-xl p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  10-Digit User ID
                </p>
                <p className="text-base font-extrabold font-mono tabular-nums tracking-wider text-slate-900 mt-0.5">
                  {generatedCreds.userId10}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(generatedCreds.userId10, 'id')}
                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1 shrink-0"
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
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  10-Char Capital Password
                </p>
                <p className="text-base font-extrabold font-mono tracking-wider text-slate-900 mt-0.5">
                  {generatedCreds.password}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(generatedCreds.password, 'pass')}
                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1 shrink-0"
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
            className="w-full min-h-[40px] rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            {copiedField === 'both' ? (
              <Check className="w-4 h-4" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span>
              {copiedField === 'both'
                ? 'Copied Both Credentials!'
                : 'Copy Both ID & Password'}
            </span>
          </button>
        </section>
      )}

      {/* Profile & Auth Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        {isAuthenticated ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-slate-900 truncate">
                  {memberSession ? memberSession.displayName : wallet.displayName}
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {memberSession ? (
                    <>
                      User ID:{' '}
                      <span className="font-mono font-bold text-slate-800">
                        {memberSession.userId10}
                      </span>{' '}
                      · {memberSession.email}
                    </>
                  ) : (
                    <>
                      {user?.email || wallet.email}
                      {isAdmin ? ' · Admin' : ''}
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
                >
                  <Shield className="w-4 h-4" />
                  <span>Admin</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[44px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Player Login &amp; 10-Digit ID Access
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter your email to generate a 10-digit numeric User ID &amp;
                10-character CAPITAL password, or log in with your ID.
              </p>
            </div>

            {/* Auth Mode Tabs */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setAuthTab('register')}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-bold transition-all ${
                  authTab === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Get ID via Email
              </button>
              <button
                type="button"
                onClick={() => setAuthTab('login')}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-bold transition-all ${
                  authTab === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Login with User ID
              </button>
            </div>

            {authTab === 'register' ? (
              <form onSubmit={handleRegisterByEmail} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="reg-email"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      Email ID *
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="player@example.com"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-name"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      Player Name (Optional)
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      maxLength={40}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Your name"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={authBusy || !email.trim()}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  <span>
                    {authBusy
                      ? 'Generating...'
                      : 'Generate 10-Digit User ID & Password'}
                  </span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginWithId} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="login-uid10"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      10-Digit User ID
                    </label>
                    <input
                      id="login-uid10"
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={10}
                      pattern="\d{10}"
                      value={loginUserId}
                      onChange={(e) =>
                        setLoginUserId(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="10-digit numeric ID"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm font-mono tabular-nums tracking-wider"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="login-pass10"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      10-Char Capital Password
                    </label>
                    <input
                      id="login-pass10"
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
                      placeholder="10-CHAR CAPITAL PASS"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm font-mono tracking-wider uppercase"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={
                    authBusy ||
                    loginUserId.length !== 10 ||
                    loginPassword.length !== 10
                  }
                  className="w-full min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{authBusy ? 'Signing In...' : 'Login with User ID'}</span>
                </button>
              </form>
            )}

            <div className="pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleSignIn}
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-900 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>Continue with Google</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* UPI Withdrawal Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <ArrowUpFromLine className="w-4 h-4 text-rose-600" />
            <h2 className="text-base font-bold text-slate-900">UPI Withdrawal</h2>
          </div>
          <button
            type="button"
            onClick={onOpenRecharge}
            className="text-xs font-semibold text-emerald-700 hover:underline flex items-center gap-1"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            <span>Recharge</span>
          </button>
        </div>

        <form onSubmit={handleWithdraw} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={withdrawUpi}
            onChange={(e) => setWithdrawUpi(e.target.value)}
            placeholder="Your UPI ID (e.g. name@okaxis)"
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
          <input
            type="number"
            required
            min={MIN_WITHDRAWAL}
            max={MAX_WITHDRAWAL}
            value={withdrawAmount}
            onChange={(e) => setWithdrawAmount(e.target.value)}
            placeholder="Amount (₹100+)"
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
          <button
            type="submit"
            disabled={wdBusy || wallet.balance < MIN_WITHDRAWAL}
            className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-sm font-semibold transition-colors"
          >
            {wdBusy ? 'Processing...' : 'Request Withdrawal'}
          </button>
        </form>
        <p className="mt-2 text-xs text-slate-500">
          Available to withdraw:{' '}
          <span className="font-mono tabular-nums font-semibold text-slate-800">
            ₹{wallet.balance.toFixed(2)}
          </span>{' '}
          · Min ₹{MIN_WITHDRAWAL}
        </p>
      </section>

      {/* History Tabs: Ledger / Deposits / Withdrawals */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 p-1 gap-1">
          {(['ledger', 'deposits', 'withdrawals'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setHistoryTab(t)}
              className={`min-h-[44px] px-2 rounded-xl text-xs sm:text-sm font-semibold capitalize transition-all ${
                historyTab === t
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t === 'ledger' ? 'Wallet Ledger' : t}
            </button>
          ))}
        </div>

        <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
          {historyTab === 'ledger' &&
            (transactions.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                <History className="w-5 h-5 mx-auto mb-2 text-slate-400" />
                No wallet transactions recorded yet.
              </div>
            ) : (
              transactions.map((tx) => {
                const positive = tx.amount >= 0;
                return (
                  <div
                    key={tx.txId}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 capitalize truncate">
                        {tx.type} · {tx.description}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                        Bal after: ₹{tx.balanceAfter.toFixed(2)}
                      </p>
                    </div>
                    <span
                      className={`text-sm font-bold font-mono tabular-nums shrink-0 ${
                        positive ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {positive ? '+' : ''}₹{tx.amount.toFixed(2)}
                    </span>
                  </div>
                );
              })
            ))}

          {historyTab === 'deposits' &&
            (deposits.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No UPI deposit requests yet.
              </div>
            ) : (
              deposits.map((dep) => (
                <div
                  key={dep.depositId}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900 font-mono tabular-nums">
                      ₹{dep.amount.toFixed(2)} · UTR {dep.utr}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {dep.adminNote || 'Awaiting verification'}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-bold capitalize ${
                      dep.status === 'approved'
                        ? 'text-emerald-700'
                        : dep.status === 'rejected'
                          ? 'text-rose-600'
                          : 'text-amber-700'
                    }`}
                  >
                    {dep.status}
                  </span>
                </div>
              ))
            ))}

          {historyTab === 'withdrawals' &&
            (withdrawals.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No withdrawal requests yet.
              </div>
            ) : (
              withdrawals.map((wd) => (
                <div
                  key={wd.withdrawalId}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900 font-mono tabular-nums">
                      ₹{wd.amount.toFixed(2)} · {wd.upiId}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {wd.adminNote || 'Pending transfer'}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-bold capitalize ${
                      wd.status === 'paid'
                        ? 'text-emerald-700'
                        : wd.status === 'rejected'
                          ? 'text-rose-600'
                          : 'text-amber-700'
                    }`}
                  >
                    {wd.status}
                  </span>
                </div>
              ))
            ))}
        </div>
      </section>
    </div>
  );
}
