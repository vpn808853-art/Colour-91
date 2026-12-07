export type GameMode = 'parity' | 'sapre' | 'bcone' | 'emred';

export type ColorChoice = 'green' | 'violet' | 'red';

export type BetSelectionType = 'color' | 'number';

export type BottomNavTab = 'home' | 'win' | 'my';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface UserWallet {
  uid: string;
  displayName: string;
  email: string;
  isAnonymous: boolean;
  balance: number;
  totalDeposited: number;
  totalWithdrawn: number;
  address?: string;
  city?: string;
  pincode?: string;
  lastWinBetId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GamePeriod {
  periodId: string;
  displayPeriod: string;
  mode: GameMode;
  price: number;
  winningNumber: number;
  colors: ColorChoice[];
  isOverride: boolean;
  settledBy: string;
  settledAt?: unknown;
}

export interface RoundOverride {
  mode: GameMode;
  nextWinningNumber: number;
  active: boolean;
  updatedBy: string;
  updatedAt?: unknown;
}

export type BetStatus = 'pending' | 'won' | 'lost';

export interface BetOrder {
  betId: string;
  userId: string;
  periodId: string;
  displayPeriod: string;
  mode: GameMode;
  selectionType: BetSelectionType;
  selectionValue: string;
  contractAmount: number;
  quantity: number;
  totalAmount: number;
  fee: number;
  deliveryAmount: number;
  status: BetStatus;
  payout: number;
  winningNumber?: number;
  createdAt?: unknown;
  settledAt?: unknown;
}

export type DepositStatus = 'pending' | 'approved' | 'rejected';

export interface UpiDeposit {
  depositId: string;
  userId: string;
  userEmail: string;
  amount: number;
  utr: string;
  upiId: string;
  status: DepositStatus;
  adminNote: string;
  createdAt?: unknown;
  reviewedAt?: unknown;
}

export type WithdrawalStatus = 'pending' | 'paid' | 'rejected';

export interface UpiWithdrawal {
  withdrawalId: string;
  userId: string;
  userEmail: string;
  amount: number;
  upiId: string;
  status: WithdrawalStatus;
  adminNote: string;
  createdAt?: unknown;
  reviewedAt?: unknown;
}

export type TransactionType = 'deposit' | 'bet' | 'win' | 'withdraw' | 'refund';

export interface WalletTransaction {
  txId: string;
  userId: string;
  type: TransactionType;
  amount: number;
  balanceAfter: number;
  referenceId: string;
  description: string;
  createdAt?: unknown;
}

export type ToastKind = 'success' | 'error' | 'info' | 'warning';

export interface ToastMessage {
  id: string;
  kind: ToastKind;
  title: string;
  description?: string;
}

export type RngMode = 'crypto_uniform' | 'deterministic';

export interface GameSettings {
  rngMode: RngMode;
  serviceFeePercent: number;
}

export type GatewayMode = 'upi_qr' | 'cashfree' | 'both';

export type CashfreeEnv = 'sandbox' | 'production';

export interface PaymentGatewayConfig {
  upiId: string;
  merchantName: string;
  customQrDataUrl: string;
  gatewayMode: GatewayMode;
  cashfreeEnv: CashfreeEnv;
  updatedBy?: string;
  updatedAt?: unknown;
}

