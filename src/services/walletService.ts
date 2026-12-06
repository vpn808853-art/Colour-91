import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  SANDBOX_UID,
} from '../config/firebase';
import {
  BetOrder,
  BetSelectionType,
  GameMode,
  OperationType,
  UserWallet,
  WalletTransaction,
} from '../types/game';
import { calculatePayout, round2 } from './gameEngine';
import { loadSandboxState, saveSandboxState, subscribeSandboxState } from './sandboxStore';

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function sortDescByCreatedAt<T extends { createdAt?: unknown }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ta = toMillis(a.createdAt);
    const tb = toMillis(b.createdAt);
    return tb - ta;
  });
}

export function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'string') return new Date(ts).getTime() || 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function subscribeUserWallet(
  uid: string | null,
  onData: (wallet: UserWallet) => void
): () => void {
  if (!isFirebaseConfigured || !uid || uid === SANDBOX_UID || !db) {
    return subscribeSandboxState((state) => onData(state.wallet));
  }

  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as UserWallet);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeUserBets(
  uid: string | null,
  onData: (bets: BetOrder[]) => void
): () => void {
  if (!isFirebaseConfigured || !uid || uid === SANDBOX_UID || !db) {
    return subscribeSandboxState((state) => onData(state.bets));
  }

  const path = 'bets';
  const q = query(collection(db, path), where('userId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const bets = snap.docs.map((d) => d.data() as BetOrder);
      onData(sortDescByCreatedAt(bets));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribePeriodBetsForAdmin(
  periodId: string,
  isFirebaseAdmin: boolean,
  onData: (bets: BetOrder[]) => void
): () => void {
  if (!isFirebaseConfigured || !isFirebaseAdmin || !db) {
    return subscribeSandboxState((state) =>
      onData(state.bets.filter((b) => b.periodId === periodId))
    );
  }

  const path = 'bets';
  const q = query(
    collection(db, path),
    where('periodId', '==', periodId),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const bets = snap.docs.map((d) => d.data() as BetOrder);
      onData(sortDescByCreatedAt(bets));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserTransactions(
  uid: string | null,
  onData: (txs: WalletTransaction[]) => void
): () => void {
  if (!isFirebaseConfigured || !uid || uid === SANDBOX_UID || !db) {
    return subscribeSandboxState((state) => onData(state.transactions));
  }

  const path = 'transactions';
  const q = query(collection(db, path), where('userId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const txs = snap.docs.map((d) => d.data() as WalletTransaction);
      onData(sortDescByCreatedAt(txs));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export interface PlaceBetParams {
  uid: string | null;
  periodId: string;
  displayPeriod: string;
  mode: GameMode;
  selectionType: BetSelectionType;
  selectionValue: string;
  contractAmount: number;
  quantity: number;
  feePercent?: number;
}

export async function placeBetAtomic(params: PlaceBetParams): Promise<BetOrder> {
  const totalAmount = round2(params.contractAmount * params.quantity);
  const feeRate = Math.min(5, Math.max(0, params.feePercent ?? 2)) / 100;
  const fee = round2(totalAmount * feeRate);
  const deliveryAmount = round2(totalAmount - fee);
  const betId = generateId('bet');
  const txId = generateId('tx_bet');

  if (totalAmount < 10) {
    throw new Error('Minimum bet amount is ₹10.');
  }

  // Sandbox Mode
  if (!isFirebaseConfigured || !params.uid || params.uid === SANDBOX_UID || !db) {
    const state = loadSandboxState();
    if (state.wallet.balance < totalAmount) {
      throw new Error('Insufficient wallet balance. Please recharge.');
    }

    const newBalance = round2(state.wallet.balance - totalAmount);
    const nowIso = new Date().toISOString();

    const bet: BetOrder = {
      betId,
      userId: SANDBOX_UID,
      periodId: params.periodId,
      displayPeriod: params.displayPeriod,
      mode: params.mode,
      selectionType: params.selectionType,
      selectionValue: params.selectionValue,
      contractAmount: params.contractAmount,
      quantity: params.quantity,
      totalAmount,
      fee,
      deliveryAmount,
      status: 'pending',
      payout: 0,
      createdAt: nowIso,
    };

    const tx: WalletTransaction = {
      txId,
      userId: SANDBOX_UID,
      type: 'bet',
      amount: -totalAmount,
      balanceAfter: newBalance,
      referenceId: betId,
      description: `${params.mode.toUpperCase()} #${params.displayPeriod} (${params.selectionValue})`,
      createdAt: nowIso,
    };

    state.wallet = {
      ...state.wallet,
      balance: newBalance,
      updatedAt: nowIso,
    };
    state.bets = [bet, ...state.bets].slice(0, 50);
    state.transactions = [tx, ...state.transactions].slice(0, 50);
    saveSandboxState(state);
    return bet;
  }

  // Firebase Atomic Transaction
  const uid = params.uid;
  const userRef = doc(db, 'users', uid);
  const betRef = doc(db, 'bets', betId);
  const txRef = doc(db, 'transactions', txId);

  try {
    return await runTransaction(db, async (transaction) => {
      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('Wallet profile not found.');
      }
      const userData = userSnap.data() as UserWallet;
      if (userData.balance < totalAmount) {
        throw new Error('Insufficient wallet balance. Please recharge.');
      }

      const newBalance = round2(userData.balance - totalAmount);
      const betDoc: BetOrder = {
        betId,
        userId: uid,
        periodId: params.periodId,
        displayPeriod: params.displayPeriod,
        mode: params.mode,
        selectionType: params.selectionType,
        selectionValue: params.selectionValue,
        contractAmount: params.contractAmount,
        quantity: params.quantity,
        totalAmount,
        fee,
        deliveryAmount,
        status: 'pending',
        payout: 0,
        createdAt: serverTimestamp(),
      };

      const txDoc: WalletTransaction = {
        txId,
        userId: uid,
        type: 'bet',
        amount: -totalAmount,
        balanceAfter: newBalance,
        referenceId: betId,
        description: `${params.mode.toUpperCase()} #${params.displayPeriod} (${params.selectionValue})`,
        createdAt: serverTimestamp(),
      };

      transaction.update(userRef, {
        balance: newBalance,
        updatedAt: serverTimestamp(),
      });
      transaction.set(betRef, betDoc);
      transaction.set(txRef, txDoc);

      return betDoc;
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Insufficient wallet')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `bets/${betId}`);
  }
}

export async function settleBetAtomic(
  uid: string | null,
  bet: BetOrder,
  winningNumber: number
): Promise<{ won: boolean; payout: number }> {
  const payout = calculatePayout(
    bet.selectionType,
    bet.selectionValue,
    bet.deliveryAmount,
    winningNumber
  );
  const won = payout > 0;

  // Sandbox Mode
  if (!isFirebaseConfigured || !uid || uid === SANDBOX_UID || !db) {
    const state = loadSandboxState();
    const targetIdx = state.bets.findIndex((b) => b.betId === bet.betId);
    if (targetIdx === -1 || state.bets[targetIdx].status !== 'pending') {
      return { won: false, payout: 0 };
    }

    const nowIso = new Date().toISOString();
    state.bets[targetIdx] = {
      ...state.bets[targetIdx],
      status: won ? 'won' : 'lost',
      payout,
      winningNumber,
      settledAt: nowIso,
    };

    if (won) {
      const newBalance = round2(state.wallet.balance + payout);
      state.wallet = {
        ...state.wallet,
        balance: newBalance,
        updatedAt: nowIso,
      };
      state.transactions = [
        {
          txId: `win_${bet.betId}`,
          userId: SANDBOX_UID,
          type: 'win' as const,
          amount: payout,
          balanceAfter: newBalance,
          referenceId: bet.betId,
          description: `Win ${bet.mode.toUpperCase()} #${bet.displayPeriod}`,
          createdAt: nowIso,
        },
        ...state.transactions,
      ].slice(0, 50);
    }

    saveSandboxState(state);
    return { won, payout };
  }

  // Firebase Atomic Settlement
  const userRef = doc(db, 'users', uid);
  const betRef = doc(db, 'bets', bet.betId);
  const txRef = doc(db, 'transactions', `win_${bet.betId}`);

  try {
    return await runTransaction(db, async (transaction) => {
      const betSnap = await transaction.get(betRef);
      if (!betSnap.exists()) return { won: false, payout: 0 };
      const freshBet = betSnap.data() as BetOrder;
      if (freshBet.status !== 'pending') {
        return { won: false, payout: 0 };
      }

      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists()) return { won: false, payout: 0 };
      const userData = userSnap.data() as UserWallet;

      transaction.update(betRef, {
        status: won ? 'won' : 'lost',
        payout,
        winningNumber,
        settledAt: serverTimestamp(),
      });

      if (won) {
        const newBalance = round2(userData.balance + payout);
        transaction.update(userRef, {
          balance: newBalance,
          lastWinBetId: bet.betId,
          updatedAt: serverTimestamp(),
        });
        transaction.set(txRef, {
          txId: `win_${bet.betId}`,
          userId: uid,
          type: 'win',
          amount: payout,
          balanceAfter: newBalance,
          referenceId: bet.betId,
          description: `Win ${bet.mode.toUpperCase()} #${bet.displayPeriod}`,
          createdAt: serverTimestamp(),
        });
      }

      return { won, payout };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bets/${bet.betId}`);
  }
}

export async function creditSandboxTestFunds(amount: number): Promise<void> {
  const state = loadSandboxState();
  const nowIso = new Date().toISOString();
  const newBalance = round2(state.wallet.balance + amount);
  state.wallet = {
    ...state.wallet,
    balance: newBalance,
    totalDeposited: round2(state.wallet.totalDeposited + amount),
    updatedAt: nowIso,
  };
  state.transactions = [
    {
      txId: generateId('tx_admin'),
      userId: SANDBOX_UID,
      type: 'deposit' as const,
      amount,
      balanceAfter: newBalance,
      referenceId: 'admin_test_credit',
      description: 'Admin sandbox test credit',
      createdAt: nowIso,
    },
    ...state.transactions,
  ].slice(0, 50);
  saveSandboxState(state);
}
