import { useState } from 'react';
import { CheckCircle2, Clock3, Trophy, XCircle } from 'lucide-react';
import { BetOrder, GameMode, GamePeriod } from '../types/game';

interface RecordsTableProps {
  activeMode: GameMode;
  periods: GamePeriod[];
  bets: BetOrder[];
}

function ResultDot({ num }: { num: number }) {
  if (num === 0) {
    return (
      <span
        title="Red + Violet"
        aria-label="Red and Violet"
        className="inline-block w-4 h-4 rounded-full bg-[linear-gradient(135deg,#e11d48_50%,#7c3aed_50%)] ring-1 ring-slate-900/10"
      />
    );
  }
  if (num === 5) {
    return (
      <span
        title="Green + Violet"
        aria-label="Green and Violet"
        className="inline-block w-4 h-4 rounded-full bg-[linear-gradient(135deg,#059669_50%,#7c3aed_50%)] ring-1 ring-slate-900/10"
      />
    );
  }
  if (num % 2 === 1) {
    return (
      <span
        title="Green"
        aria-label="Green"
        className="inline-block w-4 h-4 rounded-full bg-emerald-600 ring-1 ring-slate-900/10"
      />
    );
  }
  return (
    <span
      title="Red"
      aria-label="Red"
      className="inline-block w-4 h-4 rounded-full bg-rose-600 ring-1 ring-slate-900/10"
    />
  );
}

function getNumberTextColor(num: number): string {
  if (num === 0) return 'text-rose-600';
  if (num === 5) return 'text-emerald-600';
  return num % 2 === 1 ? 'text-emerald-600' : 'text-rose-600';
}

export function RecordsTable({ activeMode, periods, bets }: RecordsTableProps) {
  const [tab, setTab] = useState<'record' | 'orders'>('record');

  const modeLabel = activeMode.charAt(0).toUpperCase() + activeMode.slice(1);
  const modeBets = bets.filter((b) => b.mode === activeMode);

  return (
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      {/* Sub-tabs */}
      <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 p-1 gap-1">
        <button
          type="button"
          onClick={() => setTab('record')}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2 whitespace-nowrap ${
            tab === 'record'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
          <span>{modeLabel} Record</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2 whitespace-nowrap ${
            tab === 'orders'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Clock3 className="w-4 h-4 text-slate-500 shrink-0" />
          <span>My Orders ({modeBets.length})</span>
        </button>
      </div>

      {tab === 'record' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50/50">
                <th className="py-3 px-4">Period</th>
                <th className="py-3 px-3 text-right">Price</th>
                <th className="py-3 px-3 text-center">Number</th>
                <th className="py-3 px-4 text-right">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {periods.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500 text-xs">
                    Waiting for settled rounds in {modeLabel}.
                  </td>
                </tr>
              ) : (
                periods.slice(0, 12).map((row) => (
                  <tr key={row.periodId} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono tabular-nums text-xs sm:text-sm font-medium text-slate-800">
                      {row.displayPeriod}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs sm:text-sm text-slate-600">
                      {row.price}
                    </td>
                    <td
                      className={`py-3 px-3 text-center font-mono tabular-nums text-base font-bold ${getNumberTextColor(
                        row.winningNumber
                      )}`}
                    >
                      {row.winningNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <ResultDot num={row.winningNumber} />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {modeBets.length === 0 ? (
            <div className="py-10 px-4 text-center">
              <p className="text-sm font-medium text-slate-700">
                No orders yet in {modeLabel}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Select a color or number above to place your first prediction.
              </p>
            </div>
          ) : (
            modeBets.map((bet) => {
              const isWon = bet.status === 'won';
              const isLost = bet.status === 'lost';
              return (
                <div
                  key={bet.betId}
                  className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                      <span>#{bet.displayPeriod}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {bet.selectionType === 'color'
                          ? bet.selectionValue.toUpperCase()
                          : `Number ${bet.selectionValue}`}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-600">
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        Stake ₹{bet.totalAmount.toFixed(2)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {bet.quantity}x ₹{bet.contractAmount}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className={`inline-flex items-center gap-1 text-xs font-bold ${
                        isWon
                          ? 'text-emerald-700'
                          : isLost
                            ? 'text-rose-600'
                            : 'text-amber-700'
                      }`}
                    >
                      {isWon ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : isLost ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : (
                        <Clock3 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isWon ? 'Won' : isLost ? 'Lost' : 'Pending'}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 text-sm font-mono tabular-nums font-bold ${
                        isWon
                          ? 'text-emerald-700'
                          : isLost
                            ? 'text-slate-400'
                            : 'text-slate-600'
                      }`}
                    >
                      {isWon
                        ? `+₹${bet.payout.toFixed(2)}`
                        : isLost
                          ? `₹0.00`
                          : 'Settling'}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
