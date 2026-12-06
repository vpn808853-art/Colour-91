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

const STORAGE_KEY = 'chromawin_sandbox_state_v1';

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
  return {
    wallet: {
      uid: SANDBOX_UID,
      displayName: 'Demo Player',
      email: 'demo@chromawin.local',
      isAnonymous: true,
      balance: 5000,
      totalDeposited: 5000,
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
    transactions: [
      {
        txId: 'tx_welcome_sandbox',
        userId: SANDBOX_UID,
        type: 'deposit',
        amount: 5000,
        balanceAfter: 5000,
        referenceId: 'sandbox_init',
        description: 'Sandbox demo testing credit',
        createdAt: nowIso,
      },
    ],
  };
}

type Listener = (state: SandboxState) => void;
const listeners = new Set<Listener>();

export function loadSandboxState(): SandboxState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = defaultState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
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
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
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
