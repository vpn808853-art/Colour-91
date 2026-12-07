import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  CreditCard,
  ExternalLink,
  History,
  IndianRupee,
  QrCode,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { SANDBOX_UID } from '../config/firebase';
import {
  approveDepositAtomic,
  buildUpiDeepLink,
  createCashfreeOrder,
  creditSandboxCashfreeDeposit,
  generateUpiQrDataUrl,
  MAX_DEPOSIT,
  MIN_DEPOSIT,
  submitUpiDeposit,
  verifyCashfreeOrder,
} from '../services/upiService';
import { PaymentGatewayConfig, ToastKind, UpiDeposit } from '../types/game';

interface UpiModalProps {
  isOpen: boolean;
  uid: string | null;
  email: string;
  deposits: UpiDeposit[];
  gatewayConfig: PaymentGatewayConfig;
  isAdmin: boolean;
  onClose: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

const QUICK_AMOUNTS = [100, 300, 500, 1000, 5000];

declare global {
  interface Window {
    Cashfree?: (opts: { mode: 'sandbox' | 'production' }) => {
      checkout: (opts: {
        paymentSessionId: string;
        redirectTarget?: '_modal' | '_self' | '_blank';
      }) => Promise<{ error?: { message?: string }; paymentDetails?: unknown }>;
    };
  }
}

async function loadCashfreeSdk(): Promise<void> {
  if (typeof window !== 'undefined' && window.Cashfree) return;
  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[data-cashfree-sdk="v3"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Cashfree SDK')),
        { once: true }
      );
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.async = true;
    script.dataset.cashfreeSdk = 'v3';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Cashfree SDK'));
    document.head.appendChild(script);
  });
}

export function UpiModal({
  isOpen,
  uid,
  email,
  deposits,
  gatewayConfig,
  isAdmin,
  onClose,
  onToast,
}: UpiModalProps) {
  const [modalTab, setModalTab] = useState<'deposit' | 'history'>('deposit');
  const [payMethod, setPayMethod] = useState<'upi' | 'cashfree'>(
    gatewayConfig.gatewayMode === 'cashfree' ? 'cashfree' : 'upi'
  );
  const [amountStr, setAmountStr] = useState('500');
  const [utr, setUtr] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cfBusy, setCfBusy] = useState(false);
  const [cfMissingKeys, setCfMissingKeys] = useState(false);
  const [sessionSeed, setSessionSeed] = useState(1);

  useEffect(() => {
    if (isOpen) {
      setSessionSeed((s) => s + 1);
      setModalTab('deposit');
      setCfMissingKeys(false);
      if (gatewayConfig.gatewayMode === 'cashfree') {
        setPayMethod('cashfree');
      } else if (gatewayConfig.gatewayMode === 'upi_qr') {
        setPayMethod('upi');
      }
    }
  }, [isOpen, gatewayConfig.gatewayMode]);

  const refId = useMemo(
    () => `CW${String(Date.now()).slice(-5)}${sessionSeed}`,
    [sessionSeed]
  );

  const numericAmount = Math.max(0, Number(amountStr) || 0);
  const validAmount =
    numericAmount >= MIN_DEPOSIT && numericAmount <= MAX_DEPOSIT;

  const activeUpiId = gatewayConfig.upiId;
  const activeMerchantName = gatewayConfig.merchantName;
  const customQr = gatewayConfig.customQrDataUrl;

  const upiLink = useMemo(
    () =>
      buildUpiDeepLink(
        validAmount ? numericAmount : MIN_DEPOSIT,
        refId,
        activeUpiId,
        activeMerchantName
      ),
    [validAmount, numericAmount, refId, activeUpiId, activeMerchantName]
  );

  useEffect(() => {
    if (!isOpen) return;
    if (customQr) {
      setQrDataUrl(customQr);
      return;
    }
    let active = true;
    generateUpiQrDataUrl(upiLink)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [isOpen, upiLink, customQr]);

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(activeUpiId);
      setCopied(true);
      onToast('success', 'UPI ID copied', activeUpiId);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('error', 'Copy failed', 'Please copy the UPI ID manually.');
    }
  };

  const handleFillTestUtr = () => {
    const random12 = String(
      Math.floor(100000000000 + Math.random() * 899999999999)
    );
    setUtr(random12);
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!validAmount) {
      onToast(
        'warning',
        'Invalid deposit amount',
        `Enter an amount between ₹${MIN_DEPOSIT} and ₹${MAX_DEPOSIT.toLocaleString(
          'en-IN'
        )}.`
      );
      return;
    }
    if (utr.length !== 12) {
      onToast(
        'warning',
        '12-digit UTR required',
        'Enter the exact 12-digit UTR reference from your UPI app.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await submitUpiDeposit({
        uid,
        email,
        amount: numericAmount,
        utr,
        upiId: activeUpiId,
      });
      onToast(
        'success',
        'Deposit submitted',
        `₹${numericAmount.toFixed(2)} (UTR ${utr}) sent for Admin approval.`
      );
      setUtr('');
      setModalTab('history');
    } catch (err) {
      onToast(
        'error',
        'Deposit submission failed',
        err instanceof Error ? err.message : 'Check amount and 12-digit UTR.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCashfreePay = async () => {
    if (cfBusy) return;
    if (!validAmount) {
      onToast(
        'warning',
        'Invalid deposit amount',
        `Enter an amount between ₹${MIN_DEPOSIT} and ₹${MAX_DEPOSIT.toLocaleString(
          'en-IN'
        )}.`
      );
      return;
    }

    setCfBusy(true);
    setCfMissingKeys(false);
    try {
      const order = await createCashfreeOrder({
        amount: numericAmount,
        customerId: uid || SANDBOX_UID,
        customerEmail: email || 'player@arkingwin.app',
        env: gatewayConfig.cashfreeEnv,
      });

      if (!order.configured || !order.paymentSessionId) {
        setCfMissingKeys(true);
        onToast(
          'info',
          'Cashfree keys not configured yet',
          'Add CASHFREE_APP_ID and CASHFREE_SECRET_KEY in Secrets.'
        );
        return;
      }

      await loadCashfreeSdk();
      if (!window.Cashfree) {
        throw new Error('Cashfree SDK unavailable.');
      }

      const cf = window.Cashfree({ mode: gatewayConfig.cashfreeEnv });
      const result = await cf.checkout({
        paymentSessionId: order.paymentSessionId,
        redirectTarget: '_modal',
      });

      if (result?.error?.message) {
        onToast('error', 'Cashfree payment cancelled', result.error.message);
        return;
      }

      const verify = await verifyCashfreeOrder({
        orderId: order.orderId,
        env: gatewayConfig.cashfreeEnv,
      });

      if (!verify.verified) {
        onToast(
          'warning',
          `Payment Status: ${verify.orderStatus}`,
          'Order is not marked PAID yet.'
        );
        return;
      }

      if (!uid || uid === SANDBOX_UID) {
        await creditSandboxCashfreeDeposit({
          amount: numericAmount,
          orderId: verify.orderId,
        });
        onToast(
          'success',
          `₹${numericAmount.toFixed(2)} Added via Cashfree`,
          `Order ${verify.orderId}`
        );
        setModalTab('history');
        return;
      }

      const numericUtr = String(Date.now()).slice(-12);
      const created = await submitUpiDeposit({
        uid,
        email,
        amount: numericAmount,
        utr: numericUtr,
        upiId: 'cashfree@pg',
      });
      if (isAdmin) {
        await approveDepositAtomic(created, true);
        onToast(
          'success',
          `₹${numericAmount.toFixed(2)} Credited`,
          `Cashfree Order ${verify.orderId}`
        );
      } else {
        onToast(
          'success',
          'Cashfree Payment Verified',
          `Order ${verify.orderId} submitted for wallet credit.`
        );
      }
      setModalTab('history');
    } catch (err) {
      onToast(
        'error',
        'Cashfree error',
        err instanceof Error ? err.message : 'Checkout failed.'
      );
    } finally {
      setCfBusy(false);
    }
  };

  const handleSandboxCashfreeTest = async () => {
    if (cfBusy || !validAmount) return;
    setCfBusy(true);
    try {
      const orderId = `cf_demo_${Date.now().toString().slice(-6)}`;
      await creditSandboxCashfreeDeposit({ amount: numericAmount, orderId });
      onToast(
        'success',
        `₹${numericAmount.toFixed(2)} Credited (Sandbox)`,
        `Simulated Cashfree Order ${orderId}`
      );
      setModalTab('history');
    } finally {
      setCfBusy(false);
    }
  };

  const showMethodSwitcher = gatewayConfig.gatewayMode === 'both';

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
          />

          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-xl max-h-[90vh] flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <IndianRupee className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Recharge &amp; Deposit
                  </h3>
                  <p className="text-xs text-slate-500">
                    Min ₹{MIN_DEPOSIT} · Max ₹
                    {MAX_DEPOSIT.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close recharge modal"
                className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Sub-tabs */}
            <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 p-1 gap-1">
              <button
                type="button"
                onClick={() => setModalTab('deposit')}
                className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                  modalTab === 'deposit'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Deposit Funds
              </button>
              <button
                type="button"
                onClick={() => setModalTab('history')}
                className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-1.5 ${
                  modalTab === 'history'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Deposit History ({deposits.length})</span>
              </button>
            </div>

            {modalTab === 'deposit' ? (
              <div className="p-5 overflow-y-auto space-y-5">
                {showMethodSwitcher && (
                  <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setPayMethod('upi')}
                      className={`min-h-[38px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                        payMethod === 'upi'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>UPI / QR Scan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayMethod('cashfree')}
                      className={`min-h-[38px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                        payMethod === 'cashfree'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Cashfree Pay</span>
                    </button>
                  </div>
                )}

                {/* Quick Amount Selection */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-2">
                    1. Select or Enter Amount (INR)
                  </label>
                  <div className="grid grid-cols-5 gap-2 mb-2.5">
                    {QUICK_AMOUNTS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setAmountStr(String(amt))}
                        className={`min-h-[42px] rounded-xl text-xs font-bold font-mono tabular-nums border transition-all ${
                          numericAmount === amt
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        ₹{amt}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={MIN_DEPOSIT}
                    max={MAX_DEPOSIT}
                    step="1"
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    placeholder="Enter amount (₹100 - ₹50,000)"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono tabular-nums font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                  />
                </div>

                {payMethod === 'upi' ? (
                  <form onSubmit={handleSubmitUtr} className="space-y-5">
                    {/* QR & Merchant UPI Box */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row items-center gap-4">
                      <div className="w-36 h-36 bg-white border border-slate-200 rounded-xl p-2 flex items-center justify-center shrink-0 overflow-hidden">
                        {qrDataUrl ? (
                          <img
                            src={qrDataUrl}
                            alt={`UPI QR code for ${activeMerchantName}`}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <QrCode className="w-10 h-10 text-slate-400" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 w-full space-y-2.5">
                        <div>
                          <p className="text-xs text-slate-500 font-medium">
                            2. Pay ₹{validAmount ? numericAmount : MIN_DEPOSIT} to{' '}
                            {activeMerchantName}
                          </p>
                          <div className="mt-1 flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
                            <span className="text-xs font-mono font-semibold text-slate-900 truncate">
                              {activeUpiId}
                            </span>
                            <button
                              type="button"
                              onClick={handleCopyUpi}
                              className="min-h-[32px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1 shrink-0"
                            >
                              {copied ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copied ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        </div>

                        <a
                          href={upiLink}
                          className="min-h-[44px] w-full px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open UPI App (GPay / PhonePe / Paytm)</span>
                        </a>
                      </div>
                    </div>

                    {/* 12-Digit UTR Submission */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="utr-input"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          3. Enter 12-Digit UTR / Reference ID
                        </label>
                        <div className="flex items-center gap-2">
                          {!uid && (
                            <button
                              type="button"
                              onClick={handleFillTestUtr}
                              className="text-[11px] font-semibold text-emerald-700 hover:underline"
                            >
                              Fill Test UTR
                            </button>
                          )}
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            {utr.length}/12
                          </span>
                        </div>
                      </div>
                      <input
                        id="utr-input"
                        type="text"
                        inputMode="numeric"
                        maxLength={12}
                        value={utr}
                        onChange={(e) =>
                          setUtr(e.target.value.replace(/\D/g, '').slice(0, 12))
                        }
                        placeholder="e.g. 432198765432"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-mono tabular-nums tracking-wider text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div className="pb-safe">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-sm font-bold transition-colors"
                      >
                        {submitting
                          ? 'Submitting UTR...'
                          : `Submit ₹${validAmount ? numericAmount : 0} Deposit`}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-4 pb-safe">
                    <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-sm font-extrabold text-violet-950">
                          <ShieldCheck className="w-4 h-4 text-violet-700" />
                          <span>Cashfree Secure Checkout</span>
                        </span>
                        <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-md bg-white border border-violet-200 text-violet-800">
                          {gatewayConfig.cashfreeEnv}
                        </span>
                      </div>
                      <p className="text-xs text-violet-900/80 leading-relaxed">
                        Pay instantly using UPI Intent, GPay, PhonePe, Cards, or
                        NetBanking via Cashfree Payment Gateway.
                      </p>
                    </div>

                    {cfMissingKeys && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2 text-xs text-amber-950">
                        <p className="font-bold">
                          Cashfree Server Credentials Not Configured
                        </p>
                        <p className="leading-relaxed">
                          Add{' '}
                          <span className="font-mono font-bold">
                            CASHFREE_APP_ID
                          </span>{' '}
                          and{' '}
                          <span className="font-mono font-bold">
                            CASHFREE_SECRET_KEY
                          </span>{' '}
                          in AI Studio Secrets to enable live Cashfree checkout.
                        </p>
                        {(!uid || uid === SANDBOX_UID) && (
                          <button
                            type="button"
                            disabled={cfBusy || !validAmount}
                            onClick={handleSandboxCashfreeTest}
                            className="min-h-[38px] px-3 rounded-lg bg-slate-900 text-white text-xs font-bold"
                          >
                            Simulate Cashfree Credit (Sandbox Test)
                          </button>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={cfBusy || !validAmount}
                      onClick={handleCashfreePay}
                      className="w-full min-h-[48px] rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-45 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>
                        {cfBusy
                          ? 'Connecting to Cashfree...'
                          : `Pay ₹${validAmount ? numericAmount : 0} via Cashfree`}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-5 overflow-y-auto space-y-3">
                {deposits.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <p className="text-sm font-semibold text-slate-700">
                      No deposit requests yet
                    </p>
                    <p className="text-xs text-slate-500">
                      Switch to Deposit Funds to pay via UPI QR or Cashfree.
                    </p>
                  </div>
                ) : (
                  deposits.map((dep) => {
                    const isApproved = dep.status === 'approved';
                    const isRejected = dep.status === 'rejected';
                    return (
                      <div
                        key={dep.depositId}
                        className="rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                            ₹{dep.amount.toFixed(2)}
                          </p>
                          <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                            UTR: {dep.utr}
                          </p>
                          {dep.adminNote && (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {dep.adminNote}
                            </p>
                          )}
                        </div>
                        <div
                          className={`inline-flex items-center gap-1 text-xs font-bold capitalize ${
                            isApproved
                              ? 'text-emerald-700'
                              : isRejected
                                ? 'text-rose-600'
                                : 'text-amber-700'
                          }`}
                        >
                          {isApproved ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : isRejected ? (
                            <XCircle className="w-4 h-4" />
                          ) : (
                            <Clock3 className="w-4 h-4" />
                          )}
                          <span>{dep.status}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
