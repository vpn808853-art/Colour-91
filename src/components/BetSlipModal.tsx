import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Minus, Plus, ShieldCheck, X } from 'lucide-react';
import { BetSelectionType, GameMode } from '../types/game';
import { round2 } from '../services/gameEngine';

interface BetSlipModalProps {
  isOpen: boolean;
  mode: GameMode;
  displayPeriod: string;
  selectionType: BetSelectionType;
  selectionValue: string;
  availableBalance: number;
  serviceFeePercent: number;
  isLocked: boolean;
  onClose: () => void;
  onConfirmBet: (contractAmount: number, quantity: number) => Promise<void>;
}

const CONTRACT_CHIPS = [10, 50, 100, 500, 1000];

export function BetSlipModal({
  isOpen,
  mode,
  displayPeriod,
  selectionType,
  selectionValue,
  availableBalance,
  serviceFeePercent,
  isLocked,
  onClose,
  onConfirmBet,
}: BetSlipModalProps) {
  const [contractAmount, setContractAmount] = useState<number>(10);
  const [quantity, setQuantity] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);

  const totalAmount = round2(contractAmount * quantity);
  const fee = round2(totalAmount * (serviceFeePercent / 100));
  const deliveryAmount = round2(totalAmount - fee);

  const multiplier =
    selectionType === 'number'
      ? 9
      : selectionValue === 'violet'
        ? 4.5
        : 2;
  const potentialPayout = round2(deliveryAmount * multiplier);
  const insufficient = totalAmount > availableBalance;

  const headerBg =
    selectionType === 'color'
      ? selectionValue === 'green'
        ? 'bg-emerald-600'
        : selectionValue === 'violet'
          ? 'bg-violet-600'
          : 'bg-rose-600'
      : 'bg-slate-900';

  const titleLabel =
    selectionType === 'color'
      ? `Join ${selectionValue.charAt(0).toUpperCase() + selectionValue.slice(1)}`
      : `Select Number ${selectionValue}`;

  const handleSubmit = async () => {
    if (submitting || isLocked || insufficient) return;
    setSubmitting(true);
    try {
      await onConfirmBet(contractAmount, quantity);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
          />

          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-xl"
          >
            {/* Header */}
            <div className={`${headerBg} text-white px-5 py-4 flex items-center justify-between`}>
              <div>
                <p className="text-xs text-white/80 font-medium">
                  {mode.toUpperCase()} · Period #{displayPeriod}
                </p>
                <h3 className="text-lg font-bold mt-0.5">{titleLabel}</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close bet slip"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Contract Money Chips */}
              <div>
                <p className="text-xs font-semibold text-slate-600 mb-2">
                  Contract Money
                </p>
                <div className="grid grid-cols-5 gap-2">
                  {CONTRACT_CHIPS.map((chip) => {
                    const active = contractAmount === chip;
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setContractAmount(chip)}
                        className={`min-h-[44px] rounded-xl text-xs font-bold font-mono tabular-nums border transition-all ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        ₹{chip}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quantity Stepper */}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Quantity</p>
                  <p className="text-xs text-slate-500">Multiply contract stake</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-700"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-12 text-center text-base font-bold font-mono tabular-nums text-slate-900">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(100, q + 1))}
                    aria-label="Increase quantity"
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-700"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Fee & Potential Payout Breakdown */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Total Stake</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    ₹{totalAmount.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Service Fee ({serviceFeePercent}%)</span>
                  <span className="font-mono tabular-nums">₹{fee.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Delivery Amount</span>
                  <span className="font-mono tabular-nums">₹{deliveryAmount.toFixed(2)}</span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex justify-between items-center">
                  <span className="font-semibold text-slate-900">
                    Potential Payout ({multiplier}x)
                  </span>
                  <span className="text-base font-bold font-mono tabular-nums text-emerald-700">
                    ₹{potentialPayout.toFixed(2)}
                  </span>
                </div>
              </div>

              {insufficient && (
                <p className="text-xs font-medium text-rose-600">
                  Insufficient balance (Available: ₹{availableBalance.toFixed(2)}). Please recharge first.
                </p>
              )}

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-3 pb-safe">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[48px] rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting || isLocked || insufficient}
                  onClick={handleSubmit}
                  className="min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{submitting ? 'Placing...' : `Confirm ₹${totalAmount}`}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
