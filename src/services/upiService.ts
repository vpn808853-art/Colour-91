/**
 * UPI Deposit, Withdrawal & Payment Gateway Service
 * --------------------------------------------------------------------------
 * Edit MERCHANT_UPI_ID and MERCHANT_NAME below to point to your live UPI handle.
 */
import QRCode from 'qrcode';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  SANDBOX_UID,
} from '../config/firebase';
import {
  CashfreeEnv,
  GatewayMode,
  OperationType,
  PaymentGatewayConfig,
  UpiDeposit,
  UpiWithdrawal,
  UserWallet,
  WalletTransaction,
} from '../types/game';
import { round2 } from './gameEngine';
import { loadSandboxState, saveSandboxState, subscribeSandboxState } from './sandboxStore';
import { toMillis } from './walletService';

export const MERCHANT_UPI_ID = 'arkingwin.pay@okaxis';
export const MERCHANT_NAME = 'ArkingWin Wallet';
export const MIN_DEPOSIT = 100;
export const MAX_DEPOSIT = 50000;
export const MIN_WITHDRAWAL = 100;
export const MAX_WITHDRAWAL = 50000;

const GATEWAY_STORAGE_KEY = 'chromawin_payment_gateway_v1';

export const DEFAULT_GATEWAY_CONFIG: PaymentGatewayConfig = {
  upiId: MERCHANT_UPI_ID,
  merchantName: MERCHANT_NAME,
  customQrDataUrl: '',
  gatewayMode: 'both',
  cashfreeEnv: 'sandbox',
};

type GatewayListener = (cfg: PaymentGatewayConfig) => void;
const gatewayListeners = new Set<GatewayListener>();

export function isValidUpiHandle(upiId: string): boolean {
  return /^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$/.test(upiId.trim());
}

export function isValidCustomQrUrl(url: string): boolean {
  if (!url) return true;
  if (url.length > 450000) return false;
  return (
    /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(url) ||
    /^https:\/\/.+$/.test(url)
  );
}

export function getLocalGatewayConfig(): PaymentGatewayConfig {
  try {
    const raw = localStorage.getItem(GATEWAY_STORAGE_KEY);
    if (!raw) return DEFAULT_GATEWAY_CONFIG;
    const parsed = JSON.parse(raw) as Partial<PaymentGatewayConfig>;
    const gatewayMode: GatewayMode =
      parsed.gatewayMode === 'upi_qr' ||
      parsed.gatewayMode === 'cashfree' ||
      parsed.gatewayMode === 'both'
        ? parsed.gatewayMode
        : DEFAULT_GATEWAY_CONFIG.gatewayMode;
    const cashfreeEnv: CashfreeEnv =
      parsed.cashfreeEnv === 'production' ? 'production' : 'sandbox';
    const upiId =
      typeof parsed.upiId === 'string' && isValidUpiHandle(parsed.upiId)
        ? parsed.upiId.trim()
        : DEFAULT_GATEWAY_CONFIG.upiId;
    const merchantName =
      typeof parsed.merchantName === 'string' &&
      parsed.merchantName.trim().length > 0
        ? parsed.merchantName.trim().slice(0, 80)
        : DEFAULT_GATEWAY_CONFIG.merchantName;
    const customQrDataUrl =
      typeof parsed.customQrDataUrl === 'string' &&
      isValidCustomQrUrl(parsed.customQrDataUrl)
        ? parsed.customQrDataUrl
        : '';

    return {
      upiId,
      merchantName,
      customQrDataUrl,
      gatewayMode,
      cashfreeEnv,
    };
  } catch {
    return DEFAULT_GATEWAY_CONFIG;
  }
}

function saveLocalGatewayConfig(cfg: PaymentGatewayConfig): void {
  try {
    localStorage.setItem(GATEWAY_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota errors
  }
  gatewayListeners.forEach((fn) => fn(cfg));
}

export function subscribePaymentGatewayConfig(
  isFirebaseUser: boolean,
  onData: (cfg: PaymentGatewayConfig) => void
): () => void {
  gatewayListeners.add(onData);
  onData(getLocalGatewayConfig());

  if (!isFirebaseConfigured || !isFirebaseUser || !db) {
    return () => {
      gatewayListeners.delete(onData);
    };
  }

  const path = 'appConfig/payment_gateway';
  const ref = doc(db, 'appConfig', 'payment_gateway');
  const unsubFirestore = onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as PaymentGatewayConfig;
        const normalized: PaymentGatewayConfig = {
          upiId: isValidUpiHandle(data.upiId || '')
            ? data.upiId.trim()
            : DEFAULT_GATEWAY_CONFIG.upiId,
          merchantName: (data.merchantName || DEFAULT_GATEWAY_CONFIG.merchantName).slice(0, 80),
          customQrDataUrl: isValidCustomQrUrl(data.customQrDataUrl || '')
            ? data.customQrDataUrl || ''
            : '',
          gatewayMode:
            data.gatewayMode === 'upi_qr' ||
            data.gatewayMode === 'cashfree' ||
            data.gatewayMode === 'both'
              ? data.gatewayMode
              : 'both',
          cashfreeEnv:
            data.cashfreeEnv === 'production' ? 'production' : 'sandbox',
        };
        saveLocalGatewayConfig(normalized);
        onData(normalized);
      } else {
        onData(getLocalGatewayConfig());
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );

  return () => {
    gatewayListeners.delete(onData);
    unsubFirestore();
  };
}

export async function savePaymentGatewayConfig(
  input: Omit<PaymentGatewayConfig, 'updatedBy' | 'updatedAt'>,
  uid: string | null,
  isFirebaseAdmin: boolean
): Promise<PaymentGatewayConfig> {
  const cleanUpi = input.upiId.trim();
  if (!isValidUpiHandle(cleanUpi)) {
    throw new Error('Enter a valid UPI ID (example: merchant@okaxis).');
  }
  const cleanName = input.merchantName.trim().slice(0, 80);
  if (!cleanName) {
    throw new Error('Merchant Name cannot be empty.');
  }
  if (!isValidCustomQrUrl(input.customQrDataUrl)) {
    throw new Error('Invalid QR image. Upload PNG/JPG/WebP under 350 KB or use Auto QR.');
  }

  const sanitized: PaymentGatewayConfig = {
    upiId: cleanUpi,
    merchantName: cleanName,
    customQrDataUrl: input.customQrDataUrl,
    gatewayMode: input.gatewayMode,
    cashfreeEnv: input.cashfreeEnv,
  };

  saveLocalGatewayConfig(sanitized);

  if (isFirebaseConfigured && isFirebaseAdmin && uid && db) {
    const path = 'appConfig/payment_gateway';
    try {
      await setDoc(doc(db, 'appConfig', 'payment_gateway'), {
        ...sanitized,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  return sanitized;
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function buildUpiDeepLink(
  amount: number,
  refId: string,
  upiId = MERCHANT_UPI_ID,
  merchantName = MERCHANT_NAME
): string {
  const params = new URLSearchParams({
    pa: upiId.trim() || MERCHANT_UPI_ID,
    pn: merchantName.trim() || MERCHANT_NAME,
    am: amount.toFixed(2),
    cu: 'INR',
    tn: `ArkingWin Recharge ${refId}`,
    tr: refId,
  });
  return `upi://pay?${params.toString()}`;
}

export async function generateUpiQrDataUrl(upiDeepLink: string): Promise<string> {
  return QRCode.toDataURL(upiDeepLink, {
    width: 240,
    margin: 2,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
}

export async function fetchCashfreeStatus(): Promise<{
  configured: boolean;
  appIdPreview: string | null;
}> {
  try {
    const res = await fetch('/api/cashfree/status');
    if (!res.ok) return { configured: false, appIdPreview: null };
    return (await res.json()) as {
      configured: boolean;
      appIdPreview: string | null;
    };
  } catch {
    return { configured: false, appIdPreview: null };
  }
}

export async function createCashfreeOrder(params: {
  amount: number;
  customerId: string;
  customerEmail: string;
  env: CashfreeEnv;
}): Promise<{
  configured: boolean;
  orderId: string;
  paymentSessionId?: string;
  orderStatus?: string;
  message?: string;
}> {
  const res = await fetch('/api/cashfree/create-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : 'Cashfree order creation failed.'
    );
  }
  return {
    configured: Boolean(data.configured),
    orderId: String(data.orderId || generateId('cf')),
    paymentSessionId:
      typeof data.paymentSessionId === 'string'
        ? data.paymentSessionId
        : undefined,
    orderStatus:
      typeof data.orderStatus === 'string' ? data.orderStatus : undefined,
    message: typeof data.message === 'string' ? data.message : undefined,
  };
}

export async function verifyCashfreeOrder(params: {
  orderId: string;
  env: CashfreeEnv;
}): Promise<{
  verified: boolean;
  orderId: string;
  orderStatus: string;
  orderAmount: number;
  cfOrderId: string;
}> {
  const res = await fetch('/api/cashfree/verify-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : 'Cashfree order verification failed.'
    );
  }
  return {
    verified: Boolean(data.verified),
    orderId: String(data.orderId || params.orderId),
    orderStatus: String(data.orderStatus || 'UNKNOWN'),
    orderAmount: Number(data.orderAmount || 0),
    cfOrderId: String(data.cfOrderId || ''),
  };
}

export async function creditSandboxCashfreeDeposit(params: {
  amount: number;
  orderId: string;
}): Promise<UpiDeposit> {
  const state = loadSandboxState();
  const nowIso = new Date().toISOString();
  const depositId = generateId('dep_cf');
  const numericRef = String(Date.now()).slice(-12);
  const newBalance = round2(state.wallet.balance + params.amount);

  const deposit: UpiDeposit = {
    depositId,
    userId: SANDBOX_UID,
    userEmail: state.wallet.email || 'demo@arkingwin.local',
    amount: params.amount,
    utr: numericRef,
    upiId: 'cashfree@pg',
    status: 'approved',
    adminNote: `Cashfree Verified (${params.orderId})`,
    createdAt: nowIso,
    reviewedAt: nowIso,
  };

  state.deposits = [deposit, ...state.deposits].slice(0, 50);
  state.wallet = {
    ...state.wallet,
    balance: newBalance,
    totalDeposited: round2(state.wallet.totalDeposited + params.amount),
    updatedAt: nowIso,
  };
  state.transactions = [
    {
      txId: generateId('tx_cf'),
      userId: SANDBOX_UID,
      type: 'deposit' as const,
      amount: params.amount,
      balanceAfter: newBalance,
      referenceId: depositId,
      description: `Cashfree Recharge (${params.orderId})`,
      createdAt: nowIso,
    },
    ...state.transactions,
  ].slice(0, 50);
  saveSandboxState(state);
  return deposit;
}

export function subscribeUserDeposits(
  uid: string | null,
  onData: (deposits: UpiDeposit[]) => void
): () => void {
  if (!isFirebaseConfigured || !uid || uid === SANDBOX_UID || !db) {
    return subscribeSandboxState((state) => onData(state.deposits));
  }

  const path = 'deposits';
  const q = query(collection(db, path), where('userId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as UpiDeposit);
      list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserWithdrawals(
  uid: string | null,
  onData: (withdrawals: UpiWithdrawal[]) => void
): () => void {
  if (!isFirebaseConfigured || !uid || uid === SANDBOX_UID || !db) {
    return subscribeSandboxState((state) => onData(state.withdrawals));
  }

  const path = 'withdrawals';
  const q = query(collection(db, path), where('userId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as UpiWithdrawal);
      list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAllAdminDeposits(
  isFirebaseAdmin: boolean,
  onData: (deposits: UpiDeposit[]) => void
): () => void {
  if (!isFirebaseConfigured || !isFirebaseAdmin || !db) {
    return subscribeSandboxState((state) => onData(state.deposits));
  }

  const path = 'deposits';
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as UpiDeposit);
      list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAllAdminWithdrawals(
  isFirebaseAdmin: boolean,
  onData: (withdrawals: UpiWithdrawal[]) => void
): () => void {
  if (!isFirebaseConfigured || !isFirebaseAdmin || !db) {
    return subscribeSandboxState((state) => onData(state.withdrawals));
  }

  const path = 'withdrawals';
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as UpiWithdrawal);
      list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function submitUpiDeposit(params: {
  uid: string | null;
  email: string;
  amount: number;
  utr: string;
  upiId?: string;
}): Promise<UpiDeposit> {
  const cleanUtr = params.utr.trim();
  if (!/^[0-9]{12}$/.test(cleanUtr)) {
    throw new Error('Please enter a valid 12-digit numeric UTR / Reference ID.');
  }
  if (params.amount < MIN_DEPOSIT || params.amount > MAX_DEPOSIT) {
    throw new Error(`Deposit amount must be between ₹${MIN_DEPOSIT} and ₹${MAX_DEPOSIT}.`);
  }

  const depositId = generateId('dep');
  const activeUpiId =
    params.upiId && isValidUpiHandle(params.upiId)
      ? params.upiId.trim()
      : getLocalGatewayConfig().upiId;

  // Sandbox Mode
  if (!isFirebaseConfigured || !params.uid || params.uid === SANDBOX_UID || !db) {
    const state = loadSandboxState();
    const deposit: UpiDeposit = {
      depositId,
      userId: SANDBOX_UID,
      userEmail: params.email || 'demo@arkingwin.local',
      amount: params.amount,
      utr: cleanUtr,
      upiId: activeUpiId,
      status: 'pending',
      adminNote: '',
      createdAt: new Date().toISOString(),
    };
    state.deposits = [deposit, ...state.deposits].slice(0, 50);
    saveSandboxState(state);
    return deposit;
  }

  // Firebase Mode
  const path = `deposits/${depositId}`;
  const deposit: UpiDeposit = {
    depositId,
    userId: params.uid,
    userEmail: (params.email || 'player@arkingwin.app').slice(0, 120),
    amount: params.amount,
    utr: cleanUtr,
    upiId: activeUpiId,
    status: 'pending',
    adminNote: '',
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'deposits', depositId), deposit);
    return deposit;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function requestUpiWithdrawal(params: {
  uid: string | null;
  email: string;
  amount: number;
  upiId: string;
}): Promise<UpiWithdrawal> {
  const cleanUpi = params.upiId.trim();
  if (!/^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$/.test(cleanUpi)) {
    throw new Error('Enter a valid UPI ID (example: name@okaxis).');
  }
  if (params.amount < MIN_WITHDRAWAL || params.amount > MAX_WITHDRAWAL) {
    throw new Error(`Withdrawal must be between ₹${MIN_WITHDRAWAL} and ₹${MAX_WITHDRAWAL}.`);
  }

  const withdrawalId = generateId('wd');
  const txId = generateId('tx_wd');

  // Sandbox Mode
  if (!isFirebaseConfigured || !params.uid || params.uid === SANDBOX_UID || !db) {
    const state = loadSandboxState();
    if (state.wallet.balance < params.amount) {
      throw new Error('Insufficient balance for withdrawal.');
    }
    const nowIso = new Date().toISOString();
    const newBalance = round2(state.wallet.balance - params.amount);
    const withdrawal: UpiWithdrawal = {
      withdrawalId,
      userId: SANDBOX_UID,
      userEmail: params.email || 'demo@arkingwin.local',
      amount: params.amount,
      upiId: cleanUpi,
      status: 'pending',
      adminNote: '',
      createdAt: nowIso,
    };

    state.wallet = {
      ...state.wallet,
      balance: newBalance,
      totalWithdrawn: round2(state.wallet.totalWithdrawn + params.amount),
      updatedAt: nowIso,
    };
    state.withdrawals = [withdrawal, ...state.withdrawals].slice(0, 50);
    state.transactions = [
      {
        txId,
        userId: SANDBOX_UID,
        type: 'withdraw' as const,
        amount: -params.amount,
        balanceAfter: newBalance,
        referenceId: withdrawalId,
        description: `UPI Withdrawal to ${cleanUpi}`,
        createdAt: nowIso,
      },
      ...state.transactions,
    ].slice(0, 50);
    saveSandboxState(state);
    return withdrawal;
  }

  // Firebase Atomic Balance Deduction & Withdrawal Request
  const uid = params.uid;
  const userRef = doc(db, 'users', uid);
  const wdRef = doc(db, 'withdrawals', withdrawalId);
  const txRef = doc(db, 'transactions', txId);

  try {
    return await runTransaction(db, async (transaction) => {
      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('Wallet profile not found.');
      }
      const userData = userSnap.data() as UserWallet;
      if (userData.balance < params.amount) {
        throw new Error('Insufficient balance for withdrawal.');
      }

      const newBalance = round2(userData.balance - params.amount);
      const wdDoc: UpiWithdrawal = {
        withdrawalId,
        userId: uid,
        userEmail: (params.email || 'player@arkingwin.app').slice(0, 120),
        amount: params.amount,
        upiId: cleanUpi,
        status: 'pending',
        adminNote: '',
        createdAt: serverTimestamp(),
      };

      const txDoc: WalletTransaction = {
        txId,
        userId: uid,
        type: 'withdraw',
        amount: -params.amount,
        balanceAfter: newBalance,
        referenceId: withdrawalId,
        description: `UPI Withdrawal to ${cleanUpi}`,
        createdAt: serverTimestamp(),
      };

      transaction.update(userRef, {
        balance: newBalance,
        totalWithdrawn: round2((userData.totalWithdrawn || 0) + params.amount),
        updatedAt: serverTimestamp(),
      });
      transaction.set(wdRef, wdDoc);
      transaction.set(txRef, txDoc);

      return wdDoc;
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Insufficient balance')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `withdrawals/${withdrawalId}`);
  }
}

export async function approveDepositAtomic(
  deposit: UpiDeposit,
  isFirebaseAdmin: boolean
): Promise<void> {
  if (!isFirebaseConfigured || deposit.userId === SANDBOX_UID || !isFirebaseAdmin || !db) {
    const state = loadSandboxState();
    const idx = state.deposits.findIndex((d) => d.depositId === deposit.depositId);
    if (idx === -1 || state.deposits[idx].status !== 'pending') return;

    const nowIso = new Date().toISOString();
    const newBalance = round2(state.wallet.balance + deposit.amount);
    state.deposits[idx] = {
      ...state.deposits[idx],
      status: 'approved',
      adminNote: 'Verified UTR & credited',
      reviewedAt: nowIso,
    };
    state.wallet = {
      ...state.wallet,
      balance: newBalance,
      totalDeposited: round2(state.wallet.totalDeposited + deposit.amount),
      updatedAt: nowIso,
    };
    state.transactions = [
      {
        txId: generateId('tx_dep'),
        userId: SANDBOX_UID,
        type: 'deposit' as const,
        amount: deposit.amount,
        balanceAfter: newBalance,
        referenceId: deposit.depositId,
        description: `UPI Recharge UTR ${deposit.utr}`,
        createdAt: nowIso,
      },
      ...state.transactions,
    ].slice(0, 50);
    saveSandboxState(state);
    return;
  }

  const depRef = doc(db, 'deposits', deposit.depositId);
  const userRef = doc(db, 'users', deposit.userId);
  const txId = `dep_${deposit.depositId}`;
  const txRef = doc(db, 'transactions', txId);

  try {
    await runTransaction(db, async (transaction) => {
      const depSnap = await transaction.get(depRef);
      if (!depSnap.exists()) throw new Error('Deposit not found.');
      const freshDep = depSnap.data() as UpiDeposit;
      if (freshDep.status !== 'pending') return;

      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists()) throw new Error('User wallet not found.');
      const userData = userSnap.data() as UserWallet;

      const newBalance = round2(userData.balance + freshDep.amount);
      transaction.update(depRef, {
        status: 'approved',
        adminNote: 'Verified UTR & credited',
        reviewedAt: serverTimestamp(),
      });
      transaction.update(userRef, {
        balance: newBalance,
        totalDeposited: round2((userData.totalDeposited || 0) + freshDep.amount),
        updatedAt: serverTimestamp(),
      });
      transaction.set(txRef, {
        txId,
        userId: freshDep.userId,
        type: 'deposit',
        amount: freshDep.amount,
        balanceAfter: newBalance,
        referenceId: freshDep.depositId,
        description: `UPI Recharge UTR ${freshDep.utr}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `deposits/${deposit.depositId}`);
  }
}

export async function rejectDepositAtomic(
  deposit: UpiDeposit,
  isFirebaseAdmin: boolean,
  note = 'UTR verification failed'
): Promise<void> {
  if (!isFirebaseConfigured || deposit.userId === SANDBOX_UID || !isFirebaseAdmin || !db) {
    const state = loadSandboxState();
    const idx = state.deposits.findIndex((d) => d.depositId === deposit.depositId);
    if (idx === -1 || state.deposits[idx].status !== 'pending') return;
    state.deposits[idx] = {
      ...state.deposits[idx],
      status: 'rejected',
      adminNote: note,
      reviewedAt: new Date().toISOString(),
    };
    saveSandboxState(state);
    return;
  }

  const path = `deposits/${deposit.depositId}`;
  try {
    await updateDoc(doc(db, 'deposits', deposit.depositId), {
      status: 'rejected',
      adminNote: note.slice(0, 200),
      reviewedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markWithdrawalPaidAtomic(
  withdrawal: UpiWithdrawal,
  isFirebaseAdmin: boolean
): Promise<void> {
  if (!isFirebaseConfigured || withdrawal.userId === SANDBOX_UID || !isFirebaseAdmin || !db) {
    const state = loadSandboxState();
    const idx = state.withdrawals.findIndex((w) => w.withdrawalId === withdrawal.withdrawalId);
    if (idx === -1 || state.withdrawals[idx].status !== 'pending') return;
    state.withdrawals[idx] = {
      ...state.withdrawals[idx],
      status: 'paid',
      adminNote: 'Transferred via UPI',
      reviewedAt: new Date().toISOString(),
    };
    saveSandboxState(state);
    return;
  }

  const path = `withdrawals/${withdrawal.withdrawalId}`;
  try {
    await updateDoc(doc(db, 'withdrawals', withdrawal.withdrawalId), {
      status: 'paid',
      adminNote: 'Transferred via UPI',
      reviewedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rejectWithdrawalAtomic(
  withdrawal: UpiWithdrawal,
  isFirebaseAdmin: boolean,
  note = 'Rejected by admin & refunded'
): Promise<void> {
  if (!isFirebaseConfigured || withdrawal.userId === SANDBOX_UID || !isFirebaseAdmin || !db) {
    const state = loadSandboxState();
    const idx = state.withdrawals.findIndex((w) => w.withdrawalId === withdrawal.withdrawalId);
    if (idx === -1 || state.withdrawals[idx].status !== 'pending') return;

    const nowIso = new Date().toISOString();
    const newBalance = round2(state.wallet.balance + withdrawal.amount);
    state.withdrawals[idx] = {
      ...state.withdrawals[idx],
      status: 'rejected',
      adminNote: note,
      reviewedAt: nowIso,
    };
    state.wallet = {
      ...state.wallet,
      balance: newBalance,
      totalWithdrawn: Math.max(0, round2(state.wallet.totalWithdrawn - withdrawal.amount)),
      updatedAt: nowIso,
    };
    state.transactions = [
      {
        txId: generateId('tx_ref'),
        userId: SANDBOX_UID,
        type: 'refund' as const,
        amount: withdrawal.amount,
        balanceAfter: newBalance,
        referenceId: withdrawal.withdrawalId,
        description: `Withdrawal refund (${withdrawal.upiId})`,
        createdAt: nowIso,
      },
      ...state.transactions,
    ].slice(0, 50);
    saveSandboxState(state);
    return;
  }

  const wdRef = doc(db, 'withdrawals', withdrawal.withdrawalId);
  const userRef = doc(db, 'users', withdrawal.userId);
  const txId = `ref_${withdrawal.withdrawalId}`;
  const txRef = doc(db, 'transactions', txId);

  try {
    await runTransaction(db, async (transaction) => {
      const wdSnap = await transaction.get(wdRef);
      if (!wdSnap.exists()) throw new Error('Withdrawal not found.');
      const freshWd = wdSnap.data() as UpiWithdrawal;
      if (freshWd.status !== 'pending') return;

      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists()) throw new Error('User wallet not found.');
      const userData = userSnap.data() as UserWallet;

      const newBalance = round2(userData.balance + freshWd.amount);
      transaction.update(wdRef, {
        status: 'rejected',
        adminNote: note.slice(0, 200),
        reviewedAt: serverTimestamp(),
      });
      transaction.update(userRef, {
        balance: newBalance,
        totalWithdrawn: Math.max(0, round2((userData.totalWithdrawn || 0) - freshWd.amount)),
        updatedAt: serverTimestamp(),
      });
      transaction.set(txRef, {
        txId,
        userId: freshWd.userId,
        type: 'refund',
        amount: freshWd.amount,
        balanceAfter: newBalance,
        referenceId: freshWd.withdrawalId,
        description: `Withdrawal refund (${freshWd.upiId})`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `withdrawals/${withdrawal.withdrawalId}`);
  }
}
