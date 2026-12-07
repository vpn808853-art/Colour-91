import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  AtSign,
  FileText,
  History,
  LogOut,
  MapPin,
  Settings,
  Shield,
  ShieldCheck,
  UserCheck,
  Wallet,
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
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        {/* Card Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-gradient-to-r from-slate-50 to-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <ArrowUpFromLine className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 truncate">
                UPI Withdrawal
              </h2>
              <p className="text-[11px] text-slate-500 font-medium truncate">
                Zero Fee · Min ₹{MIN_WITHDRAWAL} · Max ₹
                {MAX_WITHDRAWAL.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenRecharge}
            className="min-h-[36px] px-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            <span>Recharge</span>
          </button>
        </div>

        <form onSubmit={handleWithdraw} className="p-5 space-y-4">
          {/* Withdrawable Balance Strip */}
          <div className="rounded-xl bg-slate-900 text-white p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Withdrawable Balance</span>
              </div>
              <p className="mt-0.5 text-2xl font-extrabold font-mono tabular-nums tracking-tight">
                ₹{wallet.balance.toLocaleString('en-IN', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </p>
            </div>
            <button
              type="button"
              disabled={wallet.balance < MIN_WITHDRAWAL}
              onClick={() =>
                setWithdrawAmount(
                  String(
                    Math.min(MAX_WITHDRAWAL, Math.floor(wallet.balance))
                  )
                )
              }
              className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white text-xs font-bold tracking-wide shrink-0 transition-colors"
            >
              MAX
            </button>
          </div>

          {/* Quick Amount Presets */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="wd-amount-input"
                className="text-xs font-semibold text-slate-700"
              >
                Withdrawal Amount (INR)
              </label>
              <span className="text-[11px] text-slate-400 font-medium">
                Tap preset or enter custom
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 mb-2.5">
              {[100, 300, 500, 1000, 5000].map((preset) => {
                const active = Number(withdrawAmount) === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setWithdrawAmount(String(preset))}
                    className={`min-h-[38px] rounded-xl text-xs font-mono font-bold tabular-nums border transition-all ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    ₹{preset}
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-extrabold text-slate-400 pointer-events-none">
                ₹
              </span>
              <input
                id="wd-amount-input"
                type="number"
                required
                min={MIN_WITHDRAWAL}
                max={MAX_WITHDRAWAL}
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="100"
                className="w-full min-h-[48px] pl-8 pr-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-base font-bold font-mono tabular-nums text-slate-900"
              />
            </div>
          </div>

          {/* UPI ID Input + Quick Handle Suffixes */}
          <div>
            <label
              htmlFor="wd-upi-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Destination UPI ID
            </label>
            <div className="relative">
              <AtSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="wd-upi-input"
                type="text"
                required
                value={withdrawUpi}
                onChange={(e) => setWithdrawUpi(e.target.value)}
                placeholder="yourname@okaxis / phone@ybl"
                className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm font-medium text-slate-900"
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['@okaxis', '@ybl', '@paytm', '@ibl'].map((suffix) => (
                <button
                  key={suffix}
                  type="button"
                  onClick={() => {
                    const base = withdrawUpi.split('@')[0].trim();
                    setWithdrawUpi(`${base || 'user'}${suffix}`);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-mono font-semibold text-slate-700 transition-colors"
                >
                  {suffix}
                </button>
              ))}
            </div>
          </div>

          {/* Payout Breakdown Box */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-600">
              <span>Requested Payout</span>
              <span className="font-mono font-bold tabular-nums text-slate-900">
                ₹{(Number(withdrawAmount) || 0).toFixed(2)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Gateway Fee</span>
              <span className="font-mono font-bold text-emerald-700">
                ₹0.00 (Free)
              </span>
            </div>
          </div>

          {/* Submit CTA */}
          <button
            type="submit"
            disabled={
              wdBusy ||
              wallet.balance < MIN_WITHDRAWAL ||
              (Number(withdrawAmount) || 0) < MIN_WITHDRAWAL ||
              (Number(withdrawAmount) || 0) > wallet.balance
            }
            className="w-full min-h-[48px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-[0.99] disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-all"
          >
            <ArrowUpFromLine className="w-4 h-4" />
            <span>
              {wdBusy
                ? 'Submitting Payout...'
                : wallet.balance < MIN_WITHDRAWAL
                  ? `Need at least ₹${MIN_WITHDRAWAL} to Withdraw`
                  : (Number(withdrawAmount) || 0) > wallet.balance
                    ? 'Insufficient Wallet Balance'
                    : `Withdraw ₹${(Number(withdrawAmount) || 0).toLocaleString('en-IN')} to UPI`}
            </span>
          </button>

          <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Instant atomic deduction · Verified UPI payout</span>
          </p>
        </form>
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
