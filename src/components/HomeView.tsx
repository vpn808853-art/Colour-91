import { ArrowRight, ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import { GAME_MODES, PeriodClockState } from '../services/gameEngine';
import { GameMode } from '../types/game';

interface HomeViewProps {
  balance: number;
  clock: PeriodClockState;
  onPlayMode: (mode: GameMode) => void;
  onRecharge: () => void;
}

export function HomeView({
  balance,
  clock,
  onPlayMode,
  onRecharge,
}: HomeViewProps) {
  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="bg-slate-900 text-white rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
        <div className="max-w-xl">
          <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
            <Sparkles className="w-4 h-4" />
            <span>60-Second Live Colour Rounds</span>
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
            Predict colours, track atomic settlements, manage UPI funds.
          </h1>
          <p className="mt-2 text-sm text-slate-300 leading-relaxed">
            Synchronized 1-minute Parity rounds with transparent result tables,
            2x–9x payout multipliers, and instant wallet ledger sync.
          </p>
        </div>

        <div className="bg-white/10 rounded-xl p-4 sm:min-w-[230px] space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Wallet Balance</span>
            <Wallet className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums">
            ₹ {balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onRecharge}
              className="min-h-[42px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition-colors"
            >
              Recharge
            </button>
            <button
              type="button"
              onClick={() => onPlayMode('parity')}
              className="min-h-[42px] px-3 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold transition-colors"
            >
              Play Win
            </button>
          </div>
        </div>
      </section>

      {/* Live Game Arenas */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-slate-900">Prediction Arenas</h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Current Round #{clock.displayPeriod} · {clock.formattedTime}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3">
          {GAME_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onPlayMode(mode.id)}
              className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-4 transition-all flex items-center justify-between gap-4 group"
            >
              <div>
                <p className="text-base font-bold text-slate-900">{mode.label}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {mode.subtitle} · Green / Violet / Red &amp; 0–9
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-slate-100 group-hover:bg-slate-900 group-hover:text-white text-slate-700 flex items-center justify-center transition-colors shrink-0">
                <ArrowRight className="w-4 h-4" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Payout Matrix */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <h2 className="text-sm font-bold text-slate-900">Payout Multipliers</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-3.5">
            <p className="text-xs font-semibold text-emerald-800">Green (1,3,7,9)</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">2.0x</p>
            <p className="text-[11px] text-emerald-700/80 mt-0.5">1.5x when 5 hits</p>
          </div>
          <div className="rounded-xl bg-rose-50/70 border border-rose-100 p-3.5">
            <p className="text-xs font-semibold text-rose-800">Red (2,4,6,8)</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-rose-700">2.0x</p>
            <p className="text-[11px] text-rose-700/80 mt-0.5">1.5x when 0 hits</p>
          </div>
          <div className="rounded-xl bg-violet-50/70 border border-violet-100 p-3.5">
            <p className="text-xs font-semibold text-violet-800">Violet (0 or 5)</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-violet-700">4.5x</p>
            <p className="text-[11px] text-violet-700/80 mt-0.5">Dual-color bonus</p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <p className="text-xs font-semibold text-slate-800">Exact Digit (0–9)</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">9.0x</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Single digit match</p>
          </div>
        </div>
      </section>
    </div>
  );
}
