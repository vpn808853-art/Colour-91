import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  History,
  LogIn,
  LogOut,
  Shield,
  UserCheck,
} from 'lucide-react';
import {
  registerWithEmail,
  signInGuest,
  signInWithEmail,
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
  wallet: UserWallet;
  isAdmin: boolean;
  deposits: UpiDeposit[];
  withdrawals: UpiWithdrawal[];
  transactions: WalletTransaction[];
  onOpenRecharge: () => void;
  onOpenAdmin: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

export function MyAccountView({
  user,
  wallet,
  isAdmin,
  deposits,
  withdrawals,
  transactions,
  onOpenRecharge,
  onOpenAdmin,
  onToast,
}: MyAccountViewProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [withdrawAmount, setWithdrawAmount] = useState('200');
  const [withdrawUpi, setWithdrawUpi] = useState('');
  const [wdBusy, setWdBusy] = useState(false);

  const [historyTab, setHistoryTab] = useState<'ledger' | 'deposits' | 'withdrawals'>('ledger');

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithGoogle();
      onToast('success', 'Signed in with Google', 'Wallet synced with Firestore.');
    } catch (err) {
      onToast('error', 'Google Sign-In failed', err instanceof Error ? err.message : undefined);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        await signInWithEmail(email, password);
        onToast('success', 'Welcome back');
      } else {
        await registerWithEmail(email, password, displayName || 'Player');
        onToast('success', 'Account created', 'Wallet initialized in Firestore.');
      }
      setPassword('');
    } catch (err) {
      onToast('error', 'Authentication error', err instanceof Error ? err.message : undefined);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGuestSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInGuest();
      onToast('success', 'Signed in as Guest', 'Anonymous Firebase session active.');
    } catch (err) {
      onToast('error', 'Guest Sign-In notice', err instanceof Error ? err.message : undefined);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    onToast('info', 'Signed out', 'Switched back to local Sandbox wallet.');
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (wdBusy) return;
    const amt = Number(withdrawAmount) || 0;
    setWdBusy(true);
    try {
      await requestUpiWithdrawal({
        uid: user?.uid ?? null,
        email: wallet.email,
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
      {/* Profile & Auth Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        {user ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-slate-900 truncate">
                  {wallet.displayName}
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {user.isAnonymous ? 'Anonymous Session' : user.email || wallet.email}
                  {isAdmin ? ' · Admin' : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenAdmin}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
              >
                <Shield className="w-4 h-4" />
                <span>Admin</span>
              </button>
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
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Account &amp; Cloud Wallet Sync
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Currently using Sandbox Demo Wallet. Sign in to sync with Firebase Firestore.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenAdmin}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 shrink-0"
              >
                <Shield className="w-4 h-4" />
                <span>Admin</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleSignIn}
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>Continue with Google</span>
              </button>
              <button
                type="button"
                disabled={authBusy}
                onClick={handleGuestSignIn}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>Quick Guest Sign-In</span>
              </button>
            </div>

            <form onSubmit={handleEmailAuth} className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">
                  {authMode === 'login' ? 'Email Sign-In' : 'Create Account'}
                </span>
                <button
                  type="button"
                  onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  {authMode === 'login' ? 'Need an account? Register' : 'Already have one? Sign in'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {authMode === 'register' && (
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Display Name"
                    className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm"
                  />
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min 6 chars)"
                  className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm"
                />
                <button
                  type="submit"
                  disabled={authBusy}
                  className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors"
                >
                  {authMode === 'login' ? 'Sign In' : 'Register'}
                </button>
              </div>
            </form>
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
          Available to withdraw: <span className="font-mono tabular-nums font-semibold text-slate-800">₹{wallet.balance.toFixed(2)}</span> · Min ₹{MIN_WITHDRAWAL}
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
