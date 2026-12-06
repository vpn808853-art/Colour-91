import { Clock, Lock, Sparkles } from 'lucide-react';
import { BetSelectionType, ColorChoice } from '../types/game';
import { PeriodClockState } from '../services/gameEngine';

interface GameBoardProps {
  clock: PeriodClockState;
  onSelectBet: (type: BetSelectionType, value: string) => void;
}

const NUMBERS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

function getNumberButtonClasses(num: number): string {
  if (num === 0) {
    return 'bg-[linear-gradient(135deg,#e11d48_50%,#7c3aed_50%)] text-white';
  }
  if (num === 5) {
    return 'bg-[linear-gradient(135deg,#059669_50%,#7c3aed_50%)] text-white';
  }
  if (num % 2 === 1) {
    return 'bg-emerald-600 hover:bg-emerald-500 text-white';
  }
  return 'bg-rose-600 hover:bg-rose-500 text-white';
}

export function GameBoard({
  clock,
  onSelectBet,
}: GameBoardProps) {
  const digits = clock.formattedTime.split('');
  const isLocked = clock.isLocked;

  const colorButtons: {
    id: ColorChoice;
    label: string;
    ratio: string;
    classes: string;
  }[] = [
    {
      id: 'green',
      label: 'Join Green',
      ratio: '2x · 1.5x on 5',
      classes: 'bg-emerald-600 hover:bg-emerald-500 text-white',
    },
    {
      id: 'violet',
      label: 'Join Violet',
      ratio: '4.5x on 0 / 5',
      classes: 'bg-violet-600 hover:bg-violet-500 text-white',
    },
    {
      id: 'red',
      label: 'Join Red',
      ratio: '2x · 1.5x on 0',
      classes: 'bg-rose-600 hover:bg-rose-500 text-white',
    },
  ];

  return (
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      {/* Active Mode Header */}
      <div className="border-b border-slate-200 bg-slate-50 px-4 sm:px-5 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
          <span className="text-sm font-bold text-slate-900">Parity</span>
        </div>
        <span className="text-xs font-medium text-slate-500">1 Min Fast</span>
      </div>

      {/* Period ID & Live Countdown */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Sparkles className="w-3.5 h-3.5 text-slate-400" />
            <span>Period</span>
          </div>
          <p className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
            {clock.displayPeriod}
          </p>
        </div>

        <div className="text-right">
          <div className="flex items-center justify-end gap-1.5 text-xs font-medium text-slate-500">
            {isLocked ? (
              <Lock className="w-3.5 h-3.5 text-amber-600" />
            ) : (
              <Clock className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span className={isLocked ? 'text-amber-700 font-semibold' : ''}>
              {isLocked ? 'Betting Locked' : 'Count Down'}
            </span>
          </div>

          <div className="mt-1 flex items-center justify-end gap-1 font-mono tabular-nums">
            {digits.map((char, idx) =>
              char === ':' ? (
                <span key={idx} className="text-lg font-bold text-slate-400 px-0.5">
                  :
                </span>
              ) : (
                <span
                  key={idx}
                  className={`inline-flex items-center justify-center w-7 h-9 rounded-lg text-lg font-bold ${
                    isLocked
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-slate-100 text-slate-900'
                  }`}
                >
                  {char}
                </span>
              )
            )}
          </div>
        </div>
      </div>

      {/* Prediction Controls */}
      <div className="p-4 sm:p-5 space-y-5 relative">
        {isLocked && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-900 font-medium">
            <span className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Round locked for final 10s while result settles.</span>
            </span>
            <span className="font-mono tabular-nums font-bold">
              {clock.remainingSeconds}s
            </span>
          </div>
        )}

        {/* Color Join Buttons */}
        <div className="grid grid-cols-3 gap-2.5">
          {colorButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              disabled={isLocked}
              onClick={() => onSelectBet('color', btn.id)}
              className={`min-h-[54px] px-2.5 py-2.5 rounded-xl font-semibold transition-all active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed flex flex-col items-center justify-center text-center ${btn.classes}`}
            >
              <span className="text-sm font-bold whitespace-nowrap">{btn.label}</span>
              <span className="text-[11px] opacity-90 font-medium mt-0.5 whitespace-nowrap">
                {btn.ratio}
              </span>
            </button>
          ))}
        </div>

        {/* 0-9 Number Grid */}
        <div>
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2.5">
            <span className="font-medium">Exact Number Prediction</span>
            <span className="font-mono tabular-nums font-semibold text-slate-700">
              9x Payout
            </span>
          </div>
          <div className="grid grid-cols-5 gap-2.5">
            {NUMBERS.map((num) => (
              <button
                key={num}
                type="button"
                disabled={isLocked}
                onClick={() => onSelectBet('number', String(num))}
                aria-label={`Select number ${num}`}
                className={`min-h-[48px] rounded-xl text-lg font-bold font-mono tabular-nums shadow-sm transition-all active:scale-[0.96] disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center ${getNumberButtonClasses(num)}`}
              >
                {num}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
