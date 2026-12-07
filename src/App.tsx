import { useCallback, useEffect, useRef, useState } from 'react';
import { Home, LogIn, Settings, Shield, Trophy, User } from 'lucide-react';
import { SANDBOX_UID, testFirestoreConnection } from './config/firebase';
import {
  AuthSessionState,
  MemberSession,
  subscribeAuthState,
} from './services/authService';
import { setSandboxScope } from './services/sandboxStore';
import {
  getCurrentPeriodClock,
  getGameSettings,
  PeriodClockState,
  settleFinishedPeriod,
  subscribeGameSettings,
  subscribePeriods,
} from './services/gameEngine';
import {
  getLocalGatewayConfig,
  subscribePaymentGatewayConfig,
  subscribeUserDeposits,
  subscribeUserWithdrawals,
} from './services/upiService';
import {
  placeBetAtomic,
  settleBetAtomic,
  subscribeUserBets,
  subscribeUserTransactions,
  subscribeUserWallet,
} from './services/walletService';
import {
  BetOrder,
  BetSelectionType,
  BottomNavTab,
  GameMode,
  GamePeriod,
  GameSettings,
  PaymentGatewayConfig,
  ToastKind,
  ToastMessage,
  UpiDeposit,
  UpiWithdrawal,
  UserWallet,
  WalletTransaction,
} from './types/game';
import { AdminPanel } from './components/AdminPanel';
import { AuthGateView } from './components/AuthGateView';
import { BetSlipModal } from './components/BetSlipModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameBoard } from './components/GameBoard';
import { HomeView } from './components/HomeView';
import { MyAccountView } from './components/MyAccountView';
import { RecordsTable } from './components/RecordsTable';
import { RulesModal } from './components/RulesModal';
import { SettingsPolicyModal } from './components/SettingsPolicyModal';
import { ToastContainer } from './components/ToastContainer';
import { UpiModal } from './components/UpiModal';
import { WalletCard } from './components/WalletCard';

const ZERO_WALLET: UserWallet = {
  uid: SANDBOX_UID,
  displayName: 'Guest',
  email: '',
  isAnonymous: true,
  balance: 0,
  totalDeposited: 0,
  totalWithdrawn: 0,
};

function ArkingWinApp() {
  const [navTab, setNavTab] = useState<BottomNavTab>('home');
  const activeMode: GameMode = 'parity';
  const [clock, setClock] = useState<PeriodClockState>(() => getCurrentPeriodClock());

  const [authSession, setAuthSession] = useState<AuthSessionState>({
    authReady: false,
    user: null,
    isAdmin: false,
  });
  const [memberSession, setMemberSession] = useState<MemberSession | null>(null);

  const [wallet, setWallet] = useState<UserWallet>(ZERO_WALLET);
  const [periods, setPeriods] = useState<GamePeriod[]>([]);
  const [bets, setBets] = useState<BetOrder[]>([]);
  const [deposits, setDeposits] = useState<UpiDeposit[]>([]);
  const [withdrawals, setWithdrawals] = useState<UpiWithdrawal[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);

  const [betSlip, setBetSlip] = useState<{
    open: boolean;
    type: BetSelectionType;
    value: string;
  }>({ open: false, type: 'color', value: 'green' });
  const [upiModalOpen, setUpiModalOpen] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'profile' | 'policy'>('profile');
  const [adminOpen, setAdminOpen] = useState(false);
  const [gameSettings, setGameSettings] = useState<GameSettings>(() => getGameSettings());
  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig>(() =>
    getLocalGatewayConfig()
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (kind: ToastKind, title: string, description?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [{ id, kind, title, description }, ...prev].slice(0, 4));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Boot connectivity check, settings sync & Auth state listener
  useEffect(() => {
    testFirestoreConnection();
    const unsubSettings = subscribeGameSettings(setGameSettings);
    const unsubAuth = subscribeAuthState(setAuthSession);
    return () => {
      unsubSettings();
      unsubAuth();
    };
  }, []);

  const activeUid = authSession.user?.uid ?? null;
  const isSignedOut = !authSession.user && !memberSession;
  const isSandbox = isSignedOut;

  // Scope local wallet when logged in with a 10-digit Member ID
  useEffect(() => {
    if (authSession.user) {
      setMemberSession(null);
      setSandboxScope(null);
    } else if (memberSession) {
      setSandboxScope({
        id: memberSession.userId10,
        displayName: memberSession.displayName,
        email: memberSession.email,
        address: memberSession.address,
        city: memberSession.city,
        pincode: memberSession.pincode,
      });
    } else {
      setSandboxScope(null);
    }
  }, [authSession.user, memberSession]);

  // Force-close Admin drawer whenever active user is not verified admin
  useEffect(() => {
    if (!authSession.isAdmin && adminOpen) {
      setAdminOpen(false);
    }
  }, [authSession.isAdmin, adminOpen]);

  // Wallet, bets, deposits, withdrawals, and ledger subscriptions
  useEffect(() => {
    if (!authSession.authReady) return;
    if (isSignedOut) {
      setWallet(ZERO_WALLET);
      setBets([]);
      setDeposits([]);
      setWithdrawals([]);
      setTransactions([]);
      setUpiModalOpen(false);
      setNavTab('home');
      return;
    }

    const unsubWallet = subscribeUserWallet(activeUid, setWallet);
    const unsubBets = subscribeUserBets(activeUid, setBets);
    const unsubDeps = subscribeUserDeposits(activeUid, setDeposits);
    const unsubWds = subscribeUserWithdrawals(activeUid, setWithdrawals);
    const unsubTx = subscribeUserTransactions(activeUid, setTransactions);

    return () => {
      unsubWallet();
      unsubBets();
      unsubDeps();
      unsubWds();
      unsubTx();
    };
  }, [authSession.authReady, activeUid, isSignedOut, memberSession?.userId10]);

  // Mode-specific period history subscription & Payment Gateway sync
  useEffect(() => {
    if (!authSession.authReady) return;
    const unsubPeriods = subscribePeriods(
      activeMode,
      Boolean(authSession.user),
      setPeriods
    );
    const unsubGateway = subscribePaymentGatewayConfig(
      Boolean(authSession.user),
      setGatewayConfig
    );
    return () => {
      unsubPeriods();
      unsubGateway();
    };
  }, [authSession.authReady, activeMode, authSession.user]);

  // Synchronized countdown timer + automatic round transition & bet settlement
  const prevDisplayPeriodRef = useRef<string>(clock.displayPeriod);
  const betsRef = useRef<BetOrder[]>(bets);
  betsRef.current = bets;
  const periodsRef = useRef<GamePeriod[]>(periods);
  periodsRef.current = periods;

  useEffect(() => {
    const timer = setInterval(() => {
      const nextClock = getCurrentPeriodClock();
      setClock(nextClock);

      if (nextClock.displayPeriod !== prevDisplayPeriodRef.current) {
        const finishedPeriod = prevDisplayPeriodRef.current;
        prevDisplayPeriodRef.current = nextClock.displayPeriod;

        // Settle finished Parity period
        const modesToSettle: GameMode[] = ['parity'];
        const recentNumbers = periodsRef.current
          .slice(0, 3)
          .map((p) => p.winningNumber);

        modesToSettle.forEach(async (mode) => {
          try {
            const settled = await settleFinishedPeriod(
              finishedPeriod,
              mode,
              activeUid,
              authSession.isAdmin,
              recentNumbers
            );
            if (mode === activeMode) {
              setPeriods((prev) => {
                if (prev.some((p) => p.periodId === settled.periodId)) return prev;
                return [settled, ...prev].slice(0, 25);
              });
            }

            // Settle any pending user bets for this period
            const pendingForPeriod = betsRef.current.filter(
              (b) => b.periodId === settled.periodId && b.status === 'pending'
            );
            for (const pendingBet of pendingForPeriod) {
              const res = await settleBetAtomic(
                activeUid,
                pendingBet,
                settled.winningNumber
              );
              if (res.won) {
                pushToast(
                  'success',
                  `You won ₹${res.payout.toFixed(2)}!`,
                  `${mode.toUpperCase()} #${settled.displayPeriod} drew ${settled.winningNumber}.`
                );
              }
            }
          } catch (err) {
            console.error(`Error settling ${mode} #${finishedPeriod}:`, err);
          }
        });
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [activeMode, activeUid, authSession.isAdmin, pushToast]);

  const handleOpenRecharge = () => {
    if (isSignedOut) {
      handleSwitchTab('my');
      pushToast('info', 'Login required', 'Please sign in first before making a deposit.');
      return;
    }
    setUpiModalOpen(true);
  };

  const handleOpenBetSlip = (type: BetSelectionType, value: string) => {
    if (isSignedOut) {
      handleSwitchTab('my');
      pushToast('info', 'Login required', 'Sign in with your User ID or Google to play.');
      return;
    }
    if (clock.isLocked) {
      pushToast('warning', 'Betting locked', 'Wait for the next round to open.');
      return;
    }
    setBetSlip({ open: true, type, value });
  };

  const handleConfirmBet = async (contractAmount: number, quantity: number) => {
    try {
      await placeBetAtomic({
        uid: activeUid,
        periodId: clock.periodId(activeMode),
        displayPeriod: clock.displayPeriod,
        mode: activeMode,
        selectionType: betSlip.type,
        selectionValue: betSlip.value,
        contractAmount,
        quantity,
        feePercent: gameSettings.serviceFeePercent,
      });
      pushToast(
        'success',
        'Bet placed',
        `${activeMode.toUpperCase()} #${clock.displayPeriod} · ₹${(
          contractAmount * quantity
        ).toFixed(2)}`
      );
    } catch (err) {
      pushToast(
        'error',
        'Could not place bet',
        err instanceof Error ? err.message : undefined
      );
      throw err;
    }
  };

  const handleReload = () => {
    setClock(getCurrentPeriodClock());
    pushToast('info', 'Wallet & timer synced');
  };

  const handleSwitchTab = (tab: BottomNavTab) => {
    setNavTab(tab);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (!authSession.authReady) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center px-4">
        <div className="bg-white border border-slate-200 rounded-2xl px-6 py-5 text-center shadow-xs">
          <p className="text-sm font-bold text-slate-900">ArkingWin</p>
          <p className="text-xs text-slate-500 mt-1">Loading account...</p>
        </div>
      </div>
    );
  }

  if (isSignedOut) {
    return (
      <>
        <AuthGateView
          onMemberLogin={(session) => {
            setNavTab('home');
            setMemberSession(session);
          }}
          onToast={pushToast}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900 pb-20 md:pb-10">
      {/* Top Bar Contract: 3 clean zones */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => handleSwitchTab('home')}
            className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ArkingWin
          </button>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            {(['home', 'win', 'my'] as BottomNavTab[]).map((t) => {
              const active = navTab === t;
              const label = t === 'home' ? 'Home' : t === 'win' ? 'Win' : 'My Account';
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleSwitchTab(t)}
                  className={`py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'text-slate-900 font-bold underline decoration-2 underline-offset-8 decoration-emerald-600'
                      : 'hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSettingsTab('profile');
                setSettingsOpen(true);
              }}
              aria-label="Open Settings and Policy"
              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Settings</span>
            </button>

            {authSession.isAdmin ? (
              <button
                type="button"
                onClick={() => setAdminOpen(true)}
                aria-label="Open Admin Drawer"
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>
            ) : memberSession ? (
              <button
                type="button"
                onClick={() => handleSwitchTab('my')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-mono font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                ID: {memberSession.userId10}
              </button>
            ) : !authSession.user ? (
              <button
                type="button"
                onClick={() => handleSwitchTab('my')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-5">
        {/* Inline Mobile Tab Bar (guarantees Home / Win / My switching even in nested mobile iframes) */}
        <div
          role="tablist"
          aria-label="Mobile Section Switcher"
          className="md:hidden grid grid-cols-3 gap-1 p-1 mb-4 bg-white border border-slate-200 rounded-xl"
        >
          {(
            [
              { id: 'home', label: 'Home' },
              { id: 'win', label: 'Win' },
              { id: 'my', label: 'My' },
            ] as const
          ).map(({ id, label }) => {
            const active = navTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSwitchTab(id)}
                className={`min-h-[40px] rounded-lg text-xs font-bold touch-manipulation transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {navTab === 'home' && (
          <HomeView
            balance={wallet.balance}
            clock={clock}
            onPlayMode={() => handleSwitchTab('win')}
            onRecharge={handleOpenRecharge}
          />
        )}

        {navTab === 'win' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-6 space-y-5">
              <WalletCard
                balance={wallet.balance}
                isSandbox={isSandbox}
                onRecharge={handleOpenRecharge}
                onOpenRules={() => setRulesModalOpen(true)}
                onReload={handleReload}
              />
              <GameBoard
                clock={clock}
                onSelectBet={handleOpenBetSlip}
              />
            </div>

            <div className="lg:col-span-6">
              <RecordsTable
                activeMode={activeMode}
                periods={periods}
                bets={bets}
              />
            </div>
          </div>
        )}

        {navTab === 'my' && (
          <div className="max-w-3xl mx-auto space-y-5">
            <WalletCard
              balance={wallet.balance}
              isSandbox={isSandbox}
              onRecharge={handleOpenRecharge}
              onOpenRules={() => setRulesModalOpen(true)}
              onReload={handleReload}
            />
            <MyAccountView
              user={authSession.user}
              memberSession={memberSession}
              wallet={wallet}
              isAdmin={authSession.isAdmin}
              deposits={deposits}
              withdrawals={withdrawals}
              transactions={transactions}
              onOpenRecharge={handleOpenRecharge}
              onOpenAdmin={() => setAdminOpen(true)}
              onOpenSettings={(tab) => {
                setSettingsTab(tab);
                setSettingsOpen(true);
              }}
              onMemberLogout={() => setMemberSession(null)}
              onToast={pushToast}
            />
          </div>
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] pb-safe"
      >
        <div className="grid grid-cols-3 h-14 items-stretch">
          {(
            [
              { id: 'home', label: 'Home', Icon: Home },
              { id: 'win', label: 'Win', Icon: Trophy },
              { id: 'my', label: 'My', Icon: User },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = navTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSwitchTab(id)}
                className={`w-full h-14 min-h-[44px] flex flex-col items-center justify-center touch-manipulation select-none cursor-pointer active:bg-slate-100 transition-colors ${
                  active ? 'text-emerald-700 font-bold' : 'text-slate-500 font-medium'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] leading-tight mt-0.5">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Drawers */}
      <BetSlipModal
        isOpen={betSlip.open}
        mode={activeMode}
        displayPeriod={clock.displayPeriod}
        selectionType={betSlip.type}
        selectionValue={betSlip.value}
        availableBalance={wallet.balance}
        serviceFeePercent={gameSettings.serviceFeePercent}
        isLocked={clock.isLocked}
        onClose={() => setBetSlip((prev) => ({ ...prev, open: false }))}
        onConfirmBet={handleConfirmBet}
      />

      <UpiModal
        isOpen={upiModalOpen}
        uid={activeUid}
        email={memberSession?.email || wallet.email}
        deposits={deposits}
        gatewayConfig={gatewayConfig}
        isAdmin={authSession.isAdmin}
        onClose={() => setUpiModalOpen(false)}
        onToast={pushToast}
      />

      <RulesModal
        isOpen={rulesModalOpen}
        gameSettings={gameSettings}
        onClose={() => setRulesModalOpen(false)}
      />

      <SettingsPolicyModal
        isOpen={settingsOpen}
        initialTab={settingsTab}
        uid={activeUid}
        memberSession={memberSession}
        wallet={wallet}
        onMemberSessionUpdate={(updated) => setMemberSession(updated)}
        onClose={() => setSettingsOpen(false)}
        onToast={pushToast}
      />

      {authSession.isAdmin && (
        <AdminPanel
          isOpen={adminOpen}
          uid={activeUid}
          isFirebaseAdmin={authSession.isAdmin}
          activeMode={activeMode}
          currentDisplayPeriod={clock.displayPeriod}
          gameSettings={gameSettings}
          gatewayConfig={gatewayConfig}
          onClose={() => setAdminOpen(false)}
          onToast={pushToast}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ArkingWinApp />
    </ErrorBoundary>
  );
}
