import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  FileText,
  History,
  LogOut,
  MapPin,
  Settings,
  Shield,
  UserCheck,
} from 'lucide-react';
import { ADMIN_EMAIL } from '../config/firebase';
import {
  MemberSession,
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
  onOpenSettings: (tab: 'profile' | 'policy') => void;
  onMemberLogout: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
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
  onOpenSettings,
  onMemberLogout,
  onToast,
}: MyAccountViewProps) {
  const [withdrawAmount, setWithdrawAmount] = useState('200');
  const [withdrawUpi, setWithdrawUpi] = useState('');
  const [wdBusy, setWdBusy] = useState(false);

  const [historyTab, setHistoryTab] = useState<
    'ledger' | 'deposits' | 'withdrawals'
  >('ledger');

  const displayName = memberSession?.displayName || wallet.displayName;
  const savedAddress = [
    memberSession?.address ?? wallet.address,
    memberSession?.city ?? wallet.city,
    memberSession?.pincode ?? wallet.pincode,
  ]
    .filter((v) => Boolean(v && v.trim()))
    .join(', ');

  const isAdminCandidateEmail =
    !isAdmin &&
    Boolean(
      memberSession?.email &&
        memberSession.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
    );

  const handleVerifyAdminGoogle = async () => {
    try {
      await signInWithGoogle();
      onToast('success', 'Admin Verified', 'Google admin session active.');
    } catch (err) {
      onToast(
        'error',
        'Google Verification failed',
        err instanceof Error ? err.message : undefined
      );
    }
  };

  const handleSignOut = async () => {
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
      {/* Profile & Account Controls Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-base font-bold text-slate-900 truncate">
                {displayName}
              </p>
              <p className="text-xs text-slate-500 truncate">
                {memberSession ? (
                  <>
                    User ID:{' '}
                    <span className="font-mono font-bold text-slate-800">
                      {memberSession.userId10}
                    </span>
                    {memberSession.email ? ` · ${memberSession.email}` : ''}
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

          <div className="flex items-center flex-wrap gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
              >
                <Shield className="w-4 h-4" />
                <span>Admin</span>
              </button>
            )}
            {isAdminCandidateEmail && (
              <button
                type="button"
                onClick={handleVerifyAdminGoogle}
                className="min-h-[42px] px-3.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 flex items-center gap-1.5"
              >
                <Shield className="w-4 h-4" />
                <span>Verify Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[42px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Saved Address Summary + Quick Settings & Policy Buttons */}
        <div className="pt-3 border-t border-slate-100 space-y-3">
          {savedAddress ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-start gap-2 text-xs text-slate-700">
              <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{savedAddress}</span>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Add your Name &amp; Address in Settings for faster payout support.
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onOpenSettings('profile')}
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-900 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Settings className="w-4 h-4 text-slate-700" />
              <span>Settings (Name &amp; Address)</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenSettings('policy')}
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-900 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <FileText className="w-4 h-4 text-slate-700" />
              <span>Terms &amp; Policy</span>
            </button>
          </div>
        </div>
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
