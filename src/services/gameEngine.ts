import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isFirebaseConfigured,
} from '../config/firebase';
import {
  BetSelectionType,
  ColorChoice,
  GameMode,
  GamePeriod,
  GameSettings,
  OperationType,
  RngMode,
  RoundOverride,
} from '../types/game';
import { loadSandboxState, saveSandboxState } from './sandboxStore';

const SETTINGS_STORAGE_KEY = 'chromawin_game_settings_v1';
const DEFAULT_GAME_SETTINGS: GameSettings = {
  rngMode: 'crypto_uniform',
  serviceFeePercent: 2,
};

type SettingsListener = (settings: GameSettings) => void;
const settingsListeners = new Set<SettingsListener>();

export function getGameSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_GAME_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const rngMode: RngMode =
      parsed.rngMode === 'deterministic' ? 'deterministic' : 'crypto_uniform';
    const fee =
      typeof parsed.serviceFeePercent === 'number' &&
      parsed.serviceFeePercent >= 0 &&
      parsed.serviceFeePercent <= 5
        ? Math.round(parsed.serviceFeePercent * 10) / 10
        : 2;
    return { rngMode, serviceFeePercent: fee };
  } catch {
    return DEFAULT_GAME_SETTINGS;
  }
}

export function updateGameSettings(next: Partial<GameSettings>): GameSettings {
  const current = getGameSettings();
  const merged: GameSettings = {
    rngMode: next.rngMode ?? current.rngMode,
    serviceFeePercent:
      typeof next.serviceFeePercent === 'number'
        ? Math.min(5, Math.max(0, Math.round(next.serviceFeePercent * 10) / 10))
        : current.serviceFeePercent,
  };
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors
  }
  settingsListeners.forEach((fn) => fn(merged));
  return merged;
}

export function subscribeGameSettings(fn: SettingsListener): () => void {
  settingsListeners.add(fn);
  fn(getGameSettings());
  return () => {
    settingsListeners.delete(fn);
  };
}

export const ROUND_DURATION_SECONDS = 60;
export const LOCK_WINDOW_SECONDS = 10;

export const GAME_MODES: { id: GameMode; label: string; subtitle: string }[] = [
  { id: 'parity', label: 'Parity', subtitle: '1 Min Fast' },
];

export function getColorsForNumber(num: number): ColorChoice[] {
  if (num === 0) return ['red', 'violet'];
  if (num === 5) return ['green', 'violet'];
  return num % 2 === 1 ? ['green'] : ['red'];
}

export function getPrimaryColorForNumber(num: number): ColorChoice {
  if (num === 0 || num === 5) return 'violet';
  return num % 2 === 1 ? 'green' : 'red';
}

export function pickRandomNumberForColor(color: ColorChoice): number {
  const pool =
    color === 'green'
      ? [1, 3, 7, 9]
      : color === 'violet'
        ? [0, 5]
        : [2, 4, 6, 8];
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint8Array(1);
    const limit = 256 - (256 % pool.length);
    while (true) {
      crypto.getRandomValues(buf);
      if (buf[0] < limit) {
        return pool[buf[0] % pool.length];
      }
    }
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculatePayout(
  selectionType: BetSelectionType,
  selectionValue: string,
  deliveryAmount: number,
  winningNumber: number
): number {
  const winningColors = getColorsForNumber(winningNumber);

  if (selectionType === 'number') {
    return Number(selectionValue) === winningNumber
      ? round2(deliveryAmount * 9)
      : 0;
  }

  if (selectionValue === 'violet') {
    return winningColors.includes('violet') ? round2(deliveryAmount * 4.5) : 0;
  }

  if (selectionValue === 'green') {
    if (winningNumber === 5) return round2(deliveryAmount * 1.5);
    return winningColors.includes('green') ? round2(deliveryAmount * 2) : 0;
  }

  if (selectionValue === 'red') {
    if (winningNumber === 0) return round2(deliveryAmount * 1.5);
    return winningColors.includes('red') ? round2(deliveryAmount * 2) : 0;
  }

  return 0;
}

export interface PeriodClockState {
  displayPeriod: string;
  periodId: (mode: GameMode) => string;
  remainingSeconds: number;
  isLocked: boolean;
  formattedTime: string;
}

export function getCurrentPeriodClock(nowMs = Date.now()): PeriodClockState {
  const now = new Date(nowMs);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const datePrefix = `${y}${m}${d}`;

  const secondsSinceMidnight =
    now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const roundIdx = Math.floor(secondsSinceMidnight / ROUND_DURATION_SECONDS) + 1;
  const elapsedInRound = secondsSinceMidnight % ROUND_DURATION_SECONDS;
  const remainingSeconds = ROUND_DURATION_SECONDS - elapsedInRound;

  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const displayPeriod = `${datePrefix}${String(roundIdx).padStart(4, '0')}`;

  return {
    displayPeriod,
    periodId: (mode: GameMode) => `${displayPeriod}_${mode}`,
    remainingSeconds,
    isLocked: remainingSeconds <= LOCK_WINDOW_SECONDS,
    formattedTime,
  };
}

export function subscribePeriods(
  mode: GameMode,
  isFirebaseUser: boolean,
  onData: (periods: GamePeriod[]) => void
): () => void {
  if (!isFirebaseConfigured || !isFirebaseUser || !db) {
    const state = loadSandboxState();
    onData(state.periods[mode] || []);
    return () => {};
  }

  const path = 'periods';
  const q = query(
    collection(db, path),
    orderBy('displayPeriod', 'desc'),
    limit(60)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: GamePeriod[] = snapshot.docs
        .map((d) => d.data() as GamePeriod)
        .filter((p) => p.mode === mode);
      items.sort((a, b) => b.displayPeriod.localeCompare(a.displayPeriod));
      if (items.length === 0) {
        // Fallback preview history until the first period settles in Firestore
        onData(loadSandboxState().periods[mode] || []);
      } else {
        onData(items.slice(0, 25));
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function setAdminRoundOverride(
  mode: GameMode,
  winningNumber: number | null,
  uid: string,
  isFirebaseAdmin: boolean
): Promise<void> {
  // Always update sandbox store for instant local testing
  const sandbox = loadSandboxState();
  if (winningNumber === null) {
    delete sandbox.overrides[mode];
  } else {
    sandbox.overrides[mode] = {
      mode,
      nextWinningNumber: winningNumber,
      active: true,
      updatedBy: uid,
      updatedAt: new Date().toISOString(),
    };
  }
  saveSandboxState(sandbox);

  if (!isFirebaseConfigured || !isFirebaseAdmin || !db) return;

  const path = `roundOverrides/${mode}`;
  const ref = doc(db, 'roundOverrides', mode);
  try {
    if (winningNumber === null) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        mode,
        nextWinningNumber: winningNumber,
        active: true,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getAdminRoundOverride(
  mode: GameMode,
  isFirebaseAdmin: boolean
): Promise<RoundOverride | null> {
  if (isFirebaseConfigured && isFirebaseAdmin && db) {
    const path = `roundOverrides/${mode}`;
    try {
      const snap = await getDoc(doc(db, 'roundOverrides', mode));
      if (snap.exists()) {
        const data = snap.data() as RoundOverride;
        return data.active ? data : null;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  const sandbox = loadSandboxState();
  const localOverride = sandbox.overrides[mode];
  return localOverride?.active ? localOverride : null;
}

function randomFloat01(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] / 4294967296;
  }
  return Math.random();
}

function generateUniformRandomDigit(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    // Rejection sampling to avoid modulo bias (250 is divisible by 10)
    const buf = new Uint8Array(1);
    while (true) {
      crypto.getRandomValues(buf);
      if (buf[0] < 250) {
        return buf[0] % 10;
      }
    }
  }
  return Math.floor(Math.random() * 10);
}

function generateBalancedMixedDigit(recentNumbers: number[]): number {
  if (!recentNumbers || recentNumbers.length === 0) {
    return generateUniformRandomDigit();
  }

  const prev1Color = getPrimaryColorForNumber(recentNumbers[0]);
  const recentColors = recentNumbers.slice(0, 3).map(getPrimaryColorForNumber);
  const hasRecentViolet = recentColors.includes('violet');

  let chosenColor: ColorChoice;
  const r = randomFloat01();

  if (prev1Color === 'green') {
    const violetChance = hasRecentViolet ? 0.35 : 0.65;
    chosenColor = r < violetChance ? 'violet' : 'red';
  } else if (prev1Color === 'red') {
    const violetChance = hasRecentViolet ? 0.35 : 0.65;
    chosenColor = r < violetChance ? 'violet' : 'green';
  } else {
    chosenColor = r < 0.5 ? 'green' : 'red';
  }

  return pickRandomNumberForColor(chosenColor);
}

function generateDeterministicNumber(displayPeriod: string, mode: GameMode): number {
  const seedStr = `${displayPeriod}_${mode}`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) % 999983;
  }
  return Math.abs(hash) % 10;
}

function generateFairWinningNumber(
  displayPeriod: string,
  mode: GameMode,
  recentNumbers: number[]
): number {
  const { rngMode } = getGameSettings();
  return rngMode === 'deterministic'
    ? generateDeterministicNumber(displayPeriod, mode)
    : generateBalancedMixedDigit(recentNumbers);
}

function getPreviousDisplayPeriod(displayPeriod: string): string | null {
  if (!/^\d{12}$/.test(displayPeriod)) return null;
  const prefix = displayPeriod.slice(0, 8);
  const idx = Number(displayPeriod.slice(8));
  if (idx <= 1) return null;
  return `${prefix}${String(idx - 1).padStart(4, '0')}`;
}

function generatePriceEndingIn(digit: number, displayPeriod: string): number {
  let hash = 0;
  for (let i = 0; i < displayPeriod.length; i++) {
    hash = (hash * 17 + displayPeriod.charCodeAt(i)) % 7000;
  }
  const base = 2400 + hash;
  return base * 10 + digit;
}

export async function settleFinishedPeriod(
  displayPeriod: string,
  mode: GameMode,
  uid: string | null,
  isFirebaseAdmin: boolean,
  recentNumbers: number[] = []
): Promise<GamePeriod> {
  const periodId = `${displayPeriod}_${mode}`;

  // Sandbox Mode
  if (!isFirebaseConfigured || !uid || !db) {
    const sandbox = loadSandboxState();
    const existing = sandbox.periods[mode]?.find((p) => p.periodId === periodId);
    if (existing) return existing;

    const sandboxRecent =
      recentNumbers.length > 0
        ? recentNumbers
        : (sandbox.periods[mode] || []).slice(0, 3).map((p) => p.winningNumber);

    const override = sandbox.overrides[mode];
    const isOverride = Boolean(override?.active);
    const winningNumber = isOverride
      ? override!.nextWinningNumber
      : generateFairWinningNumber(displayPeriod, mode, sandboxRecent);

    const period: GamePeriod = {
      periodId,
      displayPeriod,
      mode,
      price: generatePriceEndingIn(winningNumber, displayPeriod),
      winningNumber,
      colors: getColorsForNumber(winningNumber),
      isOverride,
      settledBy: uid || 'sandbox_system',
      settledAt: new Date().toISOString(),
    };

    sandbox.periods[mode] = [period, ...(sandbox.periods[mode] || [])].slice(0, 30);
    if (isOverride) {
      delete sandbox.overrides[mode];
    }
    saveSandboxState(sandbox);
    return period;
  }

  // Firebase Mode (Atomic transaction prevents multi-tab overwrites or repeated overrides)
  const periodPath = `periods/${periodId}`;
  const periodRef = doc(db, 'periods', periodId);
  const overrideRef = doc(db, 'roundOverrides', mode);
  const prevDisplay = getPreviousDisplayPeriod(displayPeriod);
  const prevPeriodRef = prevDisplay
    ? doc(db, 'periods', `${prevDisplay}_${mode}`)
    : null;

  try {
    return await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(periodRef);
      if (existingSnap.exists()) {
        return existingSnap.data() as GamePeriod;
      }

      let effectiveRecent = recentNumbers;
      if (effectiveRecent.length === 0 && prevPeriodRef) {
        const prevSnap = await tx.get(prevPeriodRef);
        if (prevSnap.exists()) {
          effectiveRecent = [(prevSnap.data() as GamePeriod).winningNumber];
        }
      }

      let winningNumber = generateFairWinningNumber(
        displayPeriod,
        mode,
        effectiveRecent
      );
      let isOverride = false;

      if (isFirebaseAdmin) {
        const overrideSnap = await tx.get(overrideRef);
        if (overrideSnap.exists()) {
          const override = overrideSnap.data() as RoundOverride;
          if (override.active) {
            winningNumber = override.nextWinningNumber;
            isOverride = true;
            tx.delete(overrideRef);
          }
        }
      }

      const newPeriod: GamePeriod = {
        periodId,
        displayPeriod,
        mode,
        price: generatePriceEndingIn(winningNumber, displayPeriod),
        winningNumber,
        colors: getColorsForNumber(winningNumber),
        isOverride,
        settledBy: uid,
        settledAt: serverTimestamp(),
      };

      tx.set(periodRef, newPeriod);
      return newPeriod;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, periodPath);
  }
}
