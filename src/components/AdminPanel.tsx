import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Check,
  CreditCard,
  KeyRound,
  Lock,
  PlusCircle,
  QrCode,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { ADMIN_EMAIL, SANDBOX_UID } from '../config/firebase';
import { signInWithGoogle } from '../services/authService';
import {
  getAdminRoundOverride,
  getPrimaryColorForNumber,
  pickRandomNumberForColor,
  setAdminRoundOverride,
  updateGameSettings,
} from '../services/gameEngine';
import {
  approveDepositAtomic,
  buildUpiDeepLink,
  fetchCashfreeStatus,
  generateUpiQrDataUrl,
  markWithdrawalPaidAtomic,
  rejectDepositAtomic,
  rejectWithdrawalAtomic,
  savePaymentGatewayConfig,
  subscribeAllAdminDeposits,
  subscribeAllAdminWithdrawals,
} from '../services/upiService';
import {
  creditSandboxTestFunds,
  subscribePeriodBetsForAdmin,
} from '../services/walletService';
import {
  BetOrder,
  CashfreeEnv,
  ColorChoice,
  GameMode,
  GameSettings,
  GatewayMode,
  PaymentGatewayConfig,
  RngMode,
  ToastKind,
  UpiDeposit,
  UpiWithdrawal,
} from '../types/game';

interface AdminPanelProps {
  isOpen: boolean;
  uid: string | null;
  isFirebaseAdmin: boolean;
  activeMode: GameMode;
  currentDisplayPeriod: string;
  gameSettings: GameSettings;
  gatewayConfig: PaymentGatewayConfig;
  onClose: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

type AdminTab = 'round' | 'payments' | 'gateway' | 'settings';

const ADMIN_PIN = '1234';

function getDigitAccentClasses(num: number, selected: boolean): string {
  if (selected) {
    if (num === 0) {
      return 'bg-[linear-gradient(135deg,#e11d48_50%,#7c3aed_50%)] text-white border-transparent ring-2 ring-slate-900 shadow-sm';
    }
    if (num === 5) {
      return 'bg-[linear-gradient(135deg,#059669_50%,#7c3aed_50%)] text-white border-transparent ring-2 ring-slate-900 shadow-sm';
    }
    if (num % 2 === 1) {
      return 'bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-500/30 shadow-sm';
    }
    return 'bg-rose-600 text-white border-rose-700 ring-2 ring-rose-500/30 shadow-sm';
  }
  if (num === 0 || num === 5) {
    return 'bg-violet-50/70 text-violet-900 border-violet-200 hover:bg-violet-100/70';
  }
  if (num % 2 === 1) {
    return 'bg-emerald-50/70 text-emerald-900 border-emerald-200 hover:bg-emerald-100/70';
  }
  return 'bg-rose-50/70 text-rose-900 border-rose-200 hover:bg-rose-100/70';
}

async function compressQrImageFile(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
    throw new Error('Only PNG, JPG, or WebP QR images are supported.');
  }
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file.'));
    el.src = rawUrl;
  });

  const maxSide = 380;
  const scale = Math.min(1, maxSide / Math.max(img.width || maxSide, img.height || maxSide));
  const width = Math.max(120, Math.round(img.width * scale));
  const height = Math.max(120, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const compressed = canvas.toDataURL('image/jpeg', 0.85);
  if (compressed.length > 420000) {
    throw new Error('QR image is too large even after compression.');
  }
  return compressed;
}

export function AdminPanel({
  isOpen,
  uid,
  isFirebaseAdmin,
  activeMode,
  currentDisplayPeriod,
  gameSettings,
  gatewayConfig,
  onClose,
  onToast,
}: AdminPanelProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('round');
  const [pin, setPin] = useState('');
  const overrideMode: GameMode = activeMode;
  const [activeOverrideNum, setActiveOverrideNum] = useState<number | null>(null);
  const [periodBets, setPeriodBets] = useState<BetOrder[]>([]);
  const [deposits, setDeposits] = useState<UpiDeposit[]>([]);
  const [withdrawals, setWithdrawals] = useState<UpiWithdrawal[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Payment Gateway Editor State
  const [gwUpiId, setGwUpiId] = useState(gatewayConfig.upiId);
  const [gwMerchantName, setGwMerchantName] = useState(gatewayConfig.merchantName);
  const [gwCustomQr, setGwCustomQr] = useState(gatewayConfig.customQrDataUrl);
  const [gwMode, setGwMode] = useState<GatewayMode>(gatewayConfig.gatewayMode);
  const [gwCashfreeEnv, setGwCashfreeEnv] = useState<CashfreeEnv>(gatewayConfig.cashfreeEnv);
  const [gwPreviewQr, setGwPreviewQr] = useState('');
  const [gwSaving, setGwSaving] = useState(false);
  const [cashfreeServerStatus, setCashfreeServerStatus] = useState<{
    configured: boolean;
    appIdPreview: string | null;
  }>({ configured: false, appIdPreview: null });

  useEffect(() => {
    setGwUpiId(gatewayConfig.upiId);
    setGwMerchantName(gatewayConfig.merchantName);
    setGwCustomQr(gatewayConfig.customQrDataUrl);
    setGwMode(gatewayConfig.gatewayMode);
    setGwCashfreeEnv(gatewayConfig.cashfreeEnv);
  }, [gatewayConfig]);

  useEffect(() => {
    if (!isOpen || !unlocked || activeTab !== 'gateway') return;
    fetchCashfreeStatus().then(setCashfreeServerStatus);
  }, [isOpen, unlocked, activeTab]);

  useEffect(() => {
    if (!isOpen || !unlocked || activeTab !== 'gateway') return;
    if (gwCustomQr) {
      setGwPreviewQr(gwCustomQr);
      return;
    }
    let active = true;
    const link = buildUpiDeepLink(500, 'PREVIEW', gwUpiId, gwMerchantName);
    generateUpiQrDataUrl(link)
      .then((url) => {
        if (active) setGwPreviewQr(url);
      })
      .catch(() => {
        if (active) setGwPreviewQr('');
      });
    return () => {
      active = false;
    };
  }, [isOpen, unlocked, activeTab, gwCustomQr, gwUpiId, gwMerchantName]);

  useEffect(() => {
    if (!isOpen || !unlocked) return;
    let cancelled = false;
    const syncOverride = () => {
      getAdminRoundOverride(overrideMode, isFirebaseAdmin).then((ov) => {
        if (!cancelled) {
          setActiveOverrideNum(ov ? ov.nextWinningNumber : null);
        }
      });
    };
    syncOverride();
    const timer = setTimeout(syncOverride, 1200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, unlocked, overrideMode, isFirebaseAdmin, currentDisplayPeriod]);

  useEffect(() => {
    if (!isOpen || !unlocked) return;
    const unsubDep = subscribeAllAdminDeposits(isFirebaseAdmin, setDeposits);
    const unsubWd = subscribeAllAdminWithdrawals(isFirebaseAdmin, setWithdrawals);
    return () => {
      unsubDep();
      unsubWd();
    };
  }, [isOpen, unlocked, isFirebaseAdmin]);

  useEffect(() => {
    if (!isOpen || !unlocked) return;
    const periodId = `${currentDisplayPeriod}_${overrideMode}`;
    return subscribePeriodBetsForAdmin(periodId, isFirebaseAdmin, setPeriodBets);
  }, [isOpen, unlocked, currentDisplayPeriod, overrideMode, isFirebaseAdmin]);

  const poolSummary = useMemo(() => {
    const colorMap: Record<
      ColorChoice,
      { amount: number; count: number; users: Set<string> }
    > = {
      green: { amount: 0, count: 0, users: new Set() },
      violet: { amount: 0, count: 0, users: new Set() },
      red: { amount: 0, count: 0, users: new Set() },
    };
    const numberMap: Record<number, { amount: number; count: number }> = {};
    for (let n = 0; n <= 9; n++) {
      numberMap[n] = { amount: 0, count: 0 };
    }

    let totalAmount = 0;
    const allUsers = new Set<string>();

    for (const bet of periodBets) {
      totalAmount += bet.totalAmount;
      allUsers.add(bet.userId);
      if (bet.selectionType === 'color') {
        const c = bet.selectionValue as ColorChoice;
        if (colorMap[c]) {
          colorMap[c].amount += bet.totalAmount;
          colorMap[c].count += 1;
          colorMap[c].users.add(bet.userId);
        }
      } else if (bet.selectionType === 'number') {
        const digit = Number(bet.selectionValue);
        if (digit >= 0 && digit <= 9) {
          numberMap[digit].amount += bet.totalAmount;
          numberMap[digit].count += 1;
        }
      }
    }

    return {
      totalAmount,
      totalBets: periodBets.length,
      uniqueUsers: allUsers.size,
      colors: colorMap,
      numbers: numberMap,
    };
  }, [periodBets]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin === ADMIN_PIN) {
      setUnlocked(true);
      setPin('');
    } else {
      onToast('error', 'Incorrect PIN', 'Default developer PIN is 1234.');
    }
  };

  const handleSetOverride = async (num: number | null) => {
    try {
      await setAdminRoundOverride(
        overrideMode,
        num,
        uid || SANDBOX_UID,
        isFirebaseAdmin
      );
      setActiveOverrideNum(num);
      onToast(
        'success',
        num === null
          ? 'Random result enabled'
          : `Next ${overrideMode.toUpperCase()} locked to ${num} (${getPrimaryColorForNumber(
              num
            ).toUpperCase()})`
      );
    } catch (err) {
      onToast(
        'error',
        'Override failed',
        err instanceof Error ? err.message : undefined
      );
    }
  };

  const handleSetColorOverride = async (color: ColorChoice | 'random') => {
    if (color === 'random') {
      await handleSetOverride(null);
      return;
    }
    const num = pickRandomNumberForColor(color);
    await handleSetOverride(num);
  };

  const handleQrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressQrImageFile(file);
      setGwCustomQr(dataUrl);
      onToast('success', 'QR image ready', 'Tap Save Gateway Settings to publish.');
    } catch (err) {
      onToast(
        'error',
        'QR upload failed',
        err instanceof Error ? err.message : 'Invalid QR file.'
      );
    }
  };

  const handleSaveGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    if (gwSaving) return;
    setGwSaving(true);
    try {
      await savePaymentGatewayConfig(
        {
          upiId: gwUpiId,
          merchantName: gwMerchantName,
          customQrDataUrl: gwCustomQr,
          gatewayMode: gwMode,
          cashfreeEnv: gwCashfreeEnv,
        },
        uid,
        isFirebaseAdmin
      );
      onToast(
        'success',
        'Payment Gateway Saved',
        `Active UPI: ${gwUpiId.trim()} · Mode: ${gwMode.toUpperCase()}`
      );
    } catch (err) {
      onToast(
        'error',
        'Could not save gateway',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setGwSaving(false);
    }
  };

  useEffect(() => {
    if (!isFirebaseAdmin) {
      setUnlocked(false);
      setPin('');
    }
  }, [isFirebaseAdmin]);

  if (!isFirebaseAdmin) {
    return null;
  }

  const activeOverrideColor: ColorChoice | 'random' =
    activeOverrideNum === null
      ? 'random'
      : getPrimaryColorForNumber(activeOverrideNum);

  const pendingDeposits = deposits.filter((d) => d.status === 'pending');
  const pendingWithdrawals = withdrawals.filter((w) => w.status === 'pending');
  const pendingPaymentsCount =
    pendingDeposits.length + pendingWithdrawals.length;
  const isFirebaseNonAdmin = Boolean(
    uid && uid !== SANDBOX_UID && !isFirebaseAdmin
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="relative z-10 w-full max-w-md bg-[#F4F6F9] h-full shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Dark Executive Header */}
            <header className="bg-slate-950 text-white px-5 pt-4 pb-4 shrink-0">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/25 text-emerald-400 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold tracking-tight truncate">
                      Admin Console
                    </h3>
                    <p className="text-xs text-slate-400 truncate">
                      {isFirebaseAdmin
                        ? 'Firebase Admin Verified'
                        : isFirebaseNonAdmin
                          ? 'PIN Unlocked · Player Session'
                          : 'Sandbox Local Admin'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close admin drawer"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition-colors shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {unlocked && (
                <div className="mt-4 grid grid-cols-4 gap-1 bg-white/10 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setActiveTab('round')}
                    className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
                      activeTab === 'round'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                    <span>Round</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('payments')}
                    className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
                      activeTab === 'payments'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Wallet className="w-3.5 h-3.5 shrink-0" />
                    <span>Orders</span>
                    {pendingPaymentsCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums font-extrabold bg-rose-600 text-white">
                        {pendingPaymentsCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('gateway')}
                    className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
                      activeTab === 'gateway'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5 shrink-0" />
                    <span>Gateway</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
                      activeTab === 'settings'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Settings2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Settings</span>
                  </button>
                </div>
              )}
            </header>

            {/* Body */}
            {!unlocked ? (
              <div className="flex-1 p-5 flex items-center justify-center">
                <form
                  onSubmit={handleUnlock}
                  className="w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-base font-bold text-slate-900">
                        Enter Admin PIN
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Use developer PIN{' '}
                        <span className="font-mono font-bold text-slate-800">
                          1234
                        </span>{' '}
                        to unlock controls
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="admin-pin-input"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Security PIN
                    </label>
                    <input
                      id="admin-pin-input"
                      type="password"
                      inputMode="numeric"
                      maxLength={8}
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="••••"
                      autoFocus
                      className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-slate-900 focus:outline-none font-mono text-lg tracking-[0.4em] text-center text-slate-900"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-sm font-bold transition-all shadow-sm"
                  >
                    Unlock Console
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                {isFirebaseNonAdmin && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2.5">
                    <p className="text-xs text-amber-950 font-medium leading-relaxed">
                      Signed in as player. Sign in with{' '}
                      <span className="font-semibold">{ADMIN_EMAIL}</span> to
                      save Firestore gateway settings, approvals, and overrides.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        signInWithGoogle().catch((e) =>
                          onToast('error', e.message)
                        )
                      }
                      className="min-h-[38px] px-3.5 rounded-xl bg-amber-900 hover:bg-amber-800 text-white text-xs font-bold transition-colors"
                    >
                      Sign in as Admin
                    </button>
                  </div>
                )}

                {/* TAB 1: ROUND & LIVE POOL */}
                {activeTab === 'round' && (
                  <div className="space-y-4">
                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Live Round Pool
                          </p>
                          <h4 className="text-sm font-extrabold text-slate-900">
                            Parity #{currentDisplayPeriod}
                          </h4>
                        </div>
                        <div className="text-right">
                          <p className="text-base font-extrabold font-mono tabular-nums text-slate-900">
                            ₹
                            {poolSummary.totalAmount.toLocaleString('en-IN', {
                              minimumFractionDigits: 0,
                              maximumFractionDigits: 2,
                            })}
                          </p>
                          <p className="text-[11px] text-slate-500 flex items-center justify-end gap-1 font-medium">
                            <Users className="w-3 h-3" />
                            <span>
                              {poolSummary.uniqueUsers} players ·{' '}
                              {poolSummary.totalBets} bets
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            {
                              id: 'green',
                              label: 'Green',
                              box: 'bg-emerald-50/90 border-emerald-200 text-emerald-950',
                              fill: 'fill-emerald-600',
                              dot: 'bg-emerald-600',
                            },
                            {
                              id: 'violet',
                              label: 'Violet',
                              box: 'bg-violet-50/90 border-violet-200 text-violet-950',
                              fill: 'fill-violet-600',
                              dot: 'bg-violet-600',
                            },
                            {
                              id: 'red',
                              label: 'Red',
                              box: 'bg-rose-50/90 border-rose-200 text-rose-950',
                              fill: 'fill-rose-600',
                              dot: 'bg-rose-600',
                            },
                          ] as const
                        ).map((c) => {
                          const stat = poolSummary.colors[c.id];
                          const share =
                            poolSummary.totalAmount > 0
                              ? Math.round(
                                  (stat.amount / poolSummary.totalAmount) * 100
                                )
                              : 0;
                          return (
                            <div
                              key={c.id}
                              className={`rounded-xl border p-2.5 ${c.box}`}
                            >
                              <div className="flex items-center justify-between text-[11px] font-bold">
                                <span className="flex items-center gap-1">
                                  <span
                                    className={`w-2 h-2 rounded-full ${c.dot}`}
                                  />
                                  <span>{c.label}</span>
                                </span>
                                <span className="font-mono tabular-nums opacity-80">
                                  {share}%
                                </span>
                              </div>
                              <p className="mt-1.5 text-sm font-extrabold font-mono tabular-nums">
                                ₹{stat.amount.toFixed(0)}
                              </p>
                              <p className="text-[10px] opacity-75 mt-0.5 font-mono tabular-nums">
                                {stat.users.size}u · {stat.count} bets
                              </p>
                              <svg
                                viewBox="0 0 100 4"
                                preserveAspectRatio="none"
                                className="mt-2 w-full h-1 rounded-full bg-white/80"
                                aria-hidden="true"
                              >
                                <rect
                                  x="0"
                                  y="0"
                                  width={share}
                                  height="4"
                                  className={c.fill}
                                />
                              </svg>
                            </div>
                          );
                        })}
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold text-slate-500 mb-1.5">
                          Number Stakes (0–9)
                        </p>
                        <div className="grid grid-cols-5 gap-1.5">
                          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
                            const stat = poolSummary.numbers[num];
                            const hasStake = stat.amount > 0;
                            return (
                              <div
                                key={num}
                                className={`rounded-xl border px-1.5 py-1.5 text-center transition-colors ${
                                  hasStake
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-slate-50 text-slate-600 border-slate-200/80'
                                }`}
                              >
                                <p className="text-xs font-extrabold font-mono tabular-nums">
                                  {num}
                                </p>
                                <p className="text-[10px] font-mono tabular-nums truncate opacity-90">
                                  ₹{stat.amount.toFixed(0)}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </section>

                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <SlidersHorizontal className="w-4 h-4 text-slate-900" />
                          <h4 className="text-sm font-extrabold text-slate-900">
                            Next Round Result
                          </h4>
                        </div>
                        {activeOverrideNum !== null && (
                          <button
                            type="button"
                            onClick={() => handleSetOverride(null)}
                            className="text-xs font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset Random</span>
                          </button>
                        )}
                      </div>

                      <div
                        className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between text-xs font-semibold ${
                          activeOverrideNum === null
                            ? 'bg-slate-50 border-slate-200 text-slate-700'
                            : activeOverrideColor === 'green'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : activeOverrideColor === 'violet'
                                ? 'bg-violet-50 border-violet-200 text-violet-900'
                                : 'bg-rose-50 border-rose-200 text-rose-900'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          {activeOverrideNum === null ? (
                            <Shuffle className="w-3.5 h-3.5 text-slate-500" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {activeOverrideNum === null
                              ? 'Mode: Auto Random Mix'
                              : `Locked: ${activeOverrideColor.toUpperCase()}`}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums font-extrabold">
                          {activeOverrideNum === null
                            ? 'FAIR RNG'
                            : `Digit #${activeOverrideNum}`}
                        </span>
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold text-slate-500 mb-2">
                          Quick Color Pick (or Random)
                        </p>
                        <div className="grid grid-cols-4 gap-2">
                          <button
                            type="button"
                            onClick={() => handleSetColorOverride('random')}
                            className={`min-h-[54px] px-2 rounded-xl text-xs font-bold border transition-all active:scale-[0.97] flex flex-col items-center justify-center gap-1 ${
                              activeOverrideColor === 'random'
                                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <Shuffle className="w-4 h-4" />
                            <span>Random</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetColorOverride('green')}
                            className={`min-h-[54px] px-2 rounded-xl text-xs font-bold border transition-all active:scale-[0.97] flex flex-col items-center justify-center ${
                              activeOverrideColor === 'green'
                                ? 'bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-500/30 shadow-sm'
                                : 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            <span>Green</span>
                            <span className="text-[10px] font-normal opacity-80">
                              1,3,7,9
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetColorOverride('violet')}
                            className={`min-h-[54px] px-2 rounded-xl text-xs font-bold border transition-all active:scale-[0.97] flex flex-col items-center justify-center ${
                              activeOverrideColor === 'violet'
                                ? 'bg-violet-600 text-white border-violet-700 ring-2 ring-violet-500/30 shadow-sm'
                                : 'bg-violet-50 text-violet-900 border-violet-200 hover:bg-violet-100'
                            }`}
                          >
                            <span>Violet</span>
                            <span className="text-[10px] font-normal opacity-80">
                              0 or 5
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetColorOverride('red')}
                            className={`min-h-[54px] px-2 rounded-xl text-xs font-bold border transition-all active:scale-[0.97] flex flex-col items-center justify-center ${
                              activeOverrideColor === 'red'
                                ? 'bg-rose-600 text-white border-rose-700 ring-2 ring-rose-500/30 shadow-sm'
                                : 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100'
                            }`}
                          >
                            <span>Red</span>
                            <span className="text-[10px] font-normal opacity-80">
                              2,4,6,8
                            </span>
                          </button>
                        </div>
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold text-slate-500 mb-2">
                          Or Lock Exact Winning Number (0–9)
                        </p>
                        <div className="grid grid-cols-5 gap-2">
                          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
                            const selected = activeOverrideNum === num;
                            return (
                              <button
                                key={num}
                                type="button"
                                onClick={() => handleSetOverride(num)}
                                className={`min-h-[42px] rounded-xl font-mono tabular-nums text-sm font-extrabold border transition-all active:scale-[0.96] ${getDigitAccentClasses(
                                  num,
                                  selected
                                )}`}
                              >
                                {num}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {/* TAB 2: PENDING DEPOSITS & WITHDRAWALS */}
                {activeTab === 'payments' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <ArrowDownLeft className="w-4 h-4" />
                          <span>Pending Deposits</span>
                        </div>
                        <p className="mt-1.5 text-xl font-extrabold font-mono tabular-nums text-slate-900">
                          {pendingDeposits.length}
                        </p>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                          <ArrowUpRight className="w-4 h-4" />
                          <span>Pending Withdraws</span>
                        </div>
                        <p className="mt-1.5 text-xl font-extrabold font-mono tabular-nums text-slate-900">
                          {pendingWithdrawals.length}
                        </p>
                      </div>
                    </div>

                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
                      <h4 className="text-sm font-extrabold text-slate-900">
                        UPI &amp; Cashfree Deposits ({pendingDeposits.length})
                      </h4>
                      {pendingDeposits.length === 0 ? (
                        <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
                          No pending deposits right now.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {pendingDeposits.map((dep) => (
                            <div
                              key={dep.depositId}
                              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono tabular-nums font-extrabold text-slate-900 text-base">
                                  ₹{dep.amount.toFixed(2)}
                                </span>
                                <span className="font-mono tabular-nums text-xs font-semibold text-slate-600 bg-white px-2 py-1 rounded-lg border border-slate-200">
                                  UTR: {dep.utr}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 truncate">
                                {dep.userEmail} · {dep.upiId}
                              </p>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  disabled={busyId === dep.depositId}
                                  onClick={async () => {
                                    setBusyId(dep.depositId);
                                    try {
                                      await approveDepositAtomic(
                                        dep,
                                        isFirebaseAdmin
                                      );
                                      onToast(
                                        'success',
                                        `Approved ₹${dep.amount}`,
                                        'Credited wallet atomically.'
                                      );
                                    } catch (err) {
                                      onToast(
                                        'error',
                                        'Approval failed',
                                        err instanceof Error
                                          ? err.message
                                          : undefined
                                      );
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1 transition-colors"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Approve</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === dep.depositId}
                                  onClick={async () => {
                                    setBusyId(dep.depositId);
                                    try {
                                      await rejectDepositAtomic(
                                        dep,
                                        isFirebaseAdmin
                                      );
                                      onToast('info', 'Deposit rejected');
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="min-h-[40px] rounded-xl border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 text-xs font-bold transition-colors"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
                      <h4 className="text-sm font-extrabold text-slate-900">
                        Withdrawal Queue ({pendingWithdrawals.length})
                      </h4>
                      {pendingWithdrawals.length === 0 ? (
                        <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
                          No pending withdrawal requests.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {pendingWithdrawals.map((wd) => (
                            <div
                              key={wd.withdrawalId}
                              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono tabular-nums font-extrabold text-slate-900 text-base">
                                  ₹{wd.amount.toFixed(2)}
                                </span>
                                <span className="font-mono text-xs font-semibold text-slate-700 truncate max-w-[175px] bg-white px-2 py-1 rounded-lg border border-slate-200">
                                  {wd.upiId}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  disabled={busyId === wd.withdrawalId}
                                  onClick={async () => {
                                    setBusyId(wd.withdrawalId);
                                    try {
                                      await markWithdrawalPaidAtomic(
                                        wd,
                                        isFirebaseAdmin
                                      );
                                      onToast('success', 'Marked as Paid');
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
                                >
                                  Mark Paid
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === wd.withdrawalId}
                                  onClick={async () => {
                                    setBusyId(wd.withdrawalId);
                                    try {
                                      await rejectWithdrawalAtomic(
                                        wd,
                                        isFirebaseAdmin
                                      );
                                      onToast(
                                        'info',
                                        'Rejected & refunded to wallet'
                                      );
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="min-h-[40px] rounded-xl border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 text-xs font-bold transition-colors"
                                >
                                  Reject &amp; Refund
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* TAB 3: PAYMENT GATEWAY (UPI ID, QR CODE & CASHFREE) */}
                {activeTab === 'gateway' && (
                  <form onSubmit={handleSaveGateway} className="space-y-4">
                    {/* Active Payment Method */}
                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">
                          Deposit Gateway Mode
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Choose which payment methods players see in Recharge
                        </p>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                        {(
                          [
                            { id: 'upi_qr', label: 'UPI + QR' },
                            { id: 'cashfree', label: 'Cashfree' },
                            { id: 'both', label: 'Both' },
                          ] as { id: GatewayMode; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setGwMode(opt.id)}
                            className={`min-h-[38px] px-2 rounded-lg text-xs font-bold transition-all ${
                              gwMode === opt.id
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </section>

                    {/* UPI ID & Custom QR Code */}
                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-4">
                      <div className="flex items-center gap-2">
                        <QrCode className="w-4 h-4 text-emerald-600" />
                        <h4 className="text-sm font-extrabold text-slate-900">
                          UPI ID &amp; Merchant QR Code
                        </h4>
                      </div>

                      <div className="space-y-3">
                        <div>
                          <label
                            htmlFor="gw-merchant-name"
                            className="block text-xs font-semibold text-slate-700 mb-1"
                          >
                            Merchant Display Name
                          </label>
                          <input
                            id="gw-merchant-name"
                            type="text"
                            maxLength={80}
                            value={gwMerchantName}
                            onChange={(e) => setGwMerchantName(e.target.value)}
                            placeholder="ArkingWin Wallet"
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-slate-900 focus:outline-none text-sm font-medium text-slate-900"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="gw-upi-id"
                            className="block text-xs font-semibold text-slate-700 mb-1"
                          >
                            Merchant UPI ID
                          </label>
                          <input
                            id="gw-upi-id"
                            type="text"
                            maxLength={100}
                            value={gwUpiId}
                            onChange={(e) => setGwUpiId(e.target.value)}
                            placeholder="merchant@okaxis"
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-slate-900 focus:outline-none text-sm font-mono font-semibold text-slate-900"
                          />
                        </div>
                      </div>

                      {/* QR Upload & Preview */}
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center gap-3.5">
                        <div className="w-24 h-24 rounded-xl bg-white border border-slate-200 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                          {gwPreviewQr ? (
                            <img
                              src={gwPreviewQr}
                              alt="Merchant QR Preview"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <QrCode className="w-8 h-8 text-slate-300" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0 space-y-2">
                          <p className="text-xs font-bold text-slate-900">
                            {gwCustomQr
                              ? 'Custom Uploaded QR Active'
                              : 'Auto QR from UPI ID'}
                          </p>
                          <p className="text-[11px] text-slate-500 leading-snug">
                            Upload your PhonePe / GPay / Paytm QR image or let
                            the app generate one automatically.
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="min-h-[34px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload QR</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={handleQrFileChange}
                                className="hidden"
                              />
                            </label>
                            {gwCustomQr && (
                              <button
                                type="button"
                                onClick={() => setGwCustomQr('')}
                                className="min-h-[34px] px-2.5 rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Auto QR</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Cashfree Payment Gateway */}
                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CreditCard className="w-4 h-4 text-violet-600" />
                          <h4 className="text-sm font-extrabold text-slate-900">
                            Cashfree Payment Gateway
                          </h4>
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                            cashfreeServerStatus.configured
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {cashfreeServerStatus.configured
                            ? `Connected (${cashfreeServerStatus.appIdPreview})`
                            : 'Secrets Required'}
                        </span>
                      </div>

                      <div>
                        <p className="text-xs font-semibold text-slate-700 mb-1.5">
                          Cashfree Environment
                        </p>
                        <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                          {(
                            [
                              { id: 'sandbox', label: 'Sandbox (Test)' },
                              { id: 'production', label: 'Production (Live)' },
                            ] as { id: CashfreeEnv; label: string }[]
                          ).map((env) => (
                            <button
                              key={env.id}
                              type="button"
                              onClick={() => setGwCashfreeEnv(env.id)}
                              className={`min-h-[38px] px-2 rounded-lg text-xs font-bold transition-all ${
                                gwCashfreeEnv === env.id
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {env.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 leading-relaxed">
                        For security, add{' '}
                        <span className="font-mono font-bold text-slate-800">
                          CASHFREE_APP_ID
                        </span>{' '}
                        and{' '}
                        <span className="font-mono font-bold text-slate-800">
                          CASHFREE_SECRET_KEY
                        </span>{' '}
                        in AI Studio <strong>Secrets</strong>. Keys stay
                        strictly on the backend server.
                      </div>
                    </section>

                    <button
                      type="submit"
                      disabled={gwSaving}
                      className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {gwSaving ? 'Saving Gateway...' : 'Save Gateway Settings'}
                      </span>
                    </button>
                  </form>
                )}

                {/* TAB 4: SETTINGS & SANDBOX */}
                {activeTab === 'settings' && (
                  <div className="space-y-4">
                    {(!uid || uid === SANDBOX_UID) && (
                      <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            Sandbox Quick Credit
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Add instant demo funds to test bets
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await creditSandboxTestFunds(1000);
                            onToast('success', 'Added ₹1,000 test credit');
                          }}
                          className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors"
                        >
                          <PlusCircle className="w-4 h-4" />
                          <span>+₹1,000</span>
                        </button>
                      </section>
                    )}

                    <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-4">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">
                          RNG &amp; Service Fee Settings
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Same draw rules apply to both Sandbox and live
                          accounts.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-700">
                          Random Engine Mode
                        </p>
                        <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                          {(
                            [
                              {
                                id: 'crypto_uniform',
                                label: 'Balanced 3-Color Mix',
                              },
                              { id: 'deterministic', label: 'Test Seed RNG' },
                            ] as { id: RngMode; label: string }[]
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                updateGameSettings({ rngMode: opt.id });
                                onToast('success', `RNG set to ${opt.label}`);
                              }}
                              className={`min-h-[40px] px-2 rounded-lg text-xs font-bold transition-all ${
                                gameSettings.rngMode === opt.id
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-700">
                            Disclosed Service Fee
                          </span>
                          <span className="font-mono tabular-nums font-extrabold text-slate-900">
                            {gameSettings.serviceFeePercent}%
                          </span>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {[0, 1, 2, 3, 5].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => {
                                updateGameSettings({ serviceFeePercent: pct });
                                onToast(
                                  'info',
                                  `Service fee updated to ${pct}%`,
                                  'Visible in Bet Slip & Rules.'
                                );
                              }}
                              className={`min-h-[40px] rounded-xl text-xs font-mono tabular-nums font-bold border transition-all ${
                                gameSettings.serviceFeePercent === pct
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {pct}%
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 flex items-center justify-between">
                        <span>Color Payout: 2x / 1.5x</span>
                        <span>Violet: 4.5x · Digit: 9x</span>
                      </div>
                    </section>
                  </div>
                )}
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
