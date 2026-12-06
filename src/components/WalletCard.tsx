import { BookOpen, PlusCircle, RefreshCw, Wallet } from 'lucide-react';

interface WalletCardProps {
  balance: number;
  isSandbox: boolean;
  onRecharge: () => void;
  onOpenRules: () => void;
  onReload: () => void;
}

export function WalletCard({
  balance,
  isSandbox,
  onRecharge,
  onOpenRules,
  onReload,
}: WalletCardProps) {
  const formatted = balance.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <section className="bg-slate-900 text-white rounded-2xl p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
            <Wallet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Available Balance</span>
            <span aria-hidden="true">·</span>
            <span>{isSandbox ? 'Sandbox Wallet' : 'Live Sync'}</span>
          </div>
          <p className="mt-1.5 text-3xl sm:text-4xl font-bold tracking-tight font-mono tabular-nums text-white truncate">
            ₹ {formatted}
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={onRecharge}
          className="min-h-[44px] px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white text-sm font-semibold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <PlusCircle className="w-4 h-4 shrink-0" />
          <span>Recharge</span>
        </button>

        <button
          type="button"
          onClick={onOpenRules}
          className="min-h-[44px] px-3 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white text-sm font-semibold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <BookOpen className="w-4 h-4 shrink-0" />
          <span>Rules</span>
        </button>

        <button
          type="button"
          onClick={onReload}
          className="min-h-[44px] px-3 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 text-sm font-semibold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <RefreshCw className="w-4 h-4 shrink-0" />
          <span>Reload</span>
        </button>
      </div>
    </section>
  );
}
