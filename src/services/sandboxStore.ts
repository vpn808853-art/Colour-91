import { SANDBOX_UID } from '../config/firebase';
import {
  BetOrder,
  GameMode,
  GamePeriod,
  RoundOverride,
  UpiDeposit,
  UpiWithdrawal,
  UserWallet,
  WalletTransaction,
} from '../types/game';

const BASE_STORAGE_KEY = 'chromawin_member_wallet_v2';
const LEGACY_STORAGE_KEY = 'chromawin_sandbox_state_v1';
let activeScope: {
  id: string | null;
  displayName?: string;
  email?: string;
  address?: string;
  city?: string;
  pincode?: string;
} = { id: null };

function getStorageKey(): string {
  return activeScope.id
    ? `${BASE_STORAGE_KEY}_${activeScope.id}`
    : BASE_STORAGE_KEY;
}

export function setSandboxScope(
  scope: {
    id: string;
    displayName: string;
    email: string;
    address?: string;
    city?: string;
    pincode?: string;
  } | null
): void {
  activeScope = scope
    ? {
        id: scope.id,
        displayName: scope.displayName,
        email: scope.email,
        address: scope.address || '',
        city: scope.city || '',
        pincode: scope.pincode || '',
      }
    : { id: null };
  const current = loadSandboxState();
  if (scope) {
    current.wallet = {
      ...current.wallet,
      displayName: scope.displayName || current.wallet.displayName,
      email: scope.email || current.wallet.email,
      address: scope.address ?? current.wallet.address ?? '',
      city: scope.city ?? current.wallet.city ?? '',
      pincode: scope.pincode ?? current.wallet.pincode ?? '',
    };
    saveSandboxState(current);
    return;
  }
  listeners.forEach((fn) => fn(current));
}

export interface SandboxState {
  wallet: UserWallet;
  periods: Record<GameMode, GamePeriod[]>;
  overrides: Partial<Record<GameMode, RoundOverride>>;
  bets: BetOrder[];
  deposits: UpiDeposit[];
  withdrawals: UpiWithdrawal[];
  transactions: WalletTransaction[];
}

function getColorsForNumberLocal(num: number): ('green' | 'red' | 'violet')[] {
  if (num === 0) return ['red', 'violet'];
  if (num === 5) return ['green', 'violet'];
  return num % 2 === 1 ? ['green'] : ['red'];
}

function createInitialPeriods(mode: GameMode): GamePeriod[] {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const datePrefix = `${y}${m}${d}`;
  const secondsSinceMidnight =
    now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const currentIdx = Math.floor(secondsSinceMidnight / 60) + 1;
  const modeOffset = { parity: 7, sapre: 13, bcone: 29, emred: 41 }[mode];

  const list: GamePeriod[] = [];
  for (let i = 1; i <= 12; i++) {
    const idx = Math.max(1, currentIdx - i);
    const displayPeriod = `${datePrefix}${String(idx).padStart(4, '0')}`;
    const winningNumber = (idx * 7 + modeOffset + i * 3) % 10;
    const priceBase = 3120 + ((idx * 17 + modeOffset) % 680);
    const price = priceBase * 10 + winningNumber;
    list.push({
      periodId: `${displayPeriod}_${mode}`,
      displayPeriod,
      mode,
      price,
      winningNumber,
      colors: getColorsForNumberLocal(winningNumber),
      isOverride: false,
      settledBy: 'system',
      settledAt: new Date(now.getTime() - i * 60000).toISOString(),
    });
  }
  return list;
}

function defaultState(): SandboxState {
  const nowIso = new Date().toISOString();
  const isMember = Boolean(activeScope.id);
  return {
    wallet: {
      uid: activeScope.id || SANDBOX_UID,
      displayName: activeScope.displayName || 'Guest',
      email: activeScope.email || '',
      isAnonymous: !isMember,
      balance: 0,
      totalDeposited: 0,
      totalWithdrawn: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    periods: {
      parity: createInitialPeriods('parity'),
      sapre: createInitialPeriods('sapre'),
      bcone: createInitialPeriods('bcone'),
      emred: createInitialPeriods('emred'),
    },
    overrides: {},
    bets: [],
    deposits: [],
    withdrawals: [],
    transactions: [],
  };
}

type Listener = (state: SandboxState) => void;
const listeners = new Set<Listener>();

export function loadSandboxState(): SandboxState {
  const key = getStorageKey();
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    const raw = localStorage.getItem(key);
    if (!raw) {
      const fresh = defaultState();
      localStorage.setItem(key, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as SandboxState;
    if (!parsed.wallet || !parsed.periods) {
      return defaultState();
    }
    return parsed;
  } catch {
    return defaultState();
  }
}

export function saveSandboxState(next: SandboxState): void {
  const key = getStorageKey();
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  listeners.forEach((fn) => fn(next));
}

export function subscribeSandboxState(fn: Listener): () => void {
  listeners.add(fn);
  fn(loadSandboxState());
  return () => {
    listeners.delete(fn);
  };
}

export function resetSandboxState(): SandboxState {
  const fresh = defaultState();
  saveSandboxState(fresh);
  return fresh;
}
