import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, X } from 'lucide-react';

import { GameSettings } from '../types/game';

interface RulesModalProps {
  isOpen: boolean;
  gameSettings: GameSettings;
  onClose: () => void;
}

export function RulesModal({ isOpen, gameSettings, onClose }: RulesModalProps) {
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
            initial={{ y: 32, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 32, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-xl max-h-[85vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5 text-rose-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Prediction &amp; Payout Rules
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close rules"
                className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-sm text-slate-700 leading-relaxed">
              <p>
                Each round runs for <strong>60 seconds</strong>. The final{' '}
                <strong>10 seconds</strong> lock new orders while the round result
                settles. A <strong>{gameSettings.serviceFeePercent}% service fee</strong> is
                deducted from the contract stake, and payouts apply to the delivery amount.
              </p>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
                <p className="font-bold text-slate-900">
                  Fair Draw Guarantee ({gameSettings.rngMode === 'crypto_uniform' ? 'Balanced Cryptographic RNG' : 'Deterministic Test Seed'})
                </p>
                <p className="text-slate-600">
                  Draws mix Green, Red, and Violet transparently using cryptographic randomness
                  for both Sandbox and funded accounts without repeating identical colors back-to-back.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 text-xs sm:text-sm">
                <div className="p-3 flex justify-between items-center">
                  <span className="font-semibold text-emerald-700">Join Green (1, 3, 7, 9 · 40% + 10% on 5)</span>
                  <span className="font-mono tabular-nums font-bold text-slate-900">2x Payout (1.5x if 5)</span>
                </div>
                <div className="p-3 flex justify-between items-center">
                  <span className="font-semibold text-rose-700">Join Red (2, 4, 6, 8 · 40% + 10% on 0)</span>
                  <span className="font-mono tabular-nums font-bold text-slate-900">2x Payout (1.5x if 0)</span>
                </div>
                <div className="p-3 flex justify-between items-center">
                  <span className="font-semibold text-violet-700">Join Violet (0 or 5 · 20% odds)</span>
                  <span className="font-mono tabular-nums font-bold text-slate-900">4.5x Payout</span>
                </div>
                <div className="p-3 flex justify-between items-center">
                  <span className="font-semibold text-slate-900">Exact Number (0 – 9 · 10% odds)</span>
                  <span className="font-mono tabular-nums font-bold text-slate-900">9x Payout</span>
                </div>
              </div>

              <div className="text-xs text-slate-500 space-y-1">
                <p>· Number 0 shows a diagonal split Red &amp; Violet dot.</p>
                <p>· Number 5 shows a diagonal split Green &amp; Violet dot.</p>
                <p>· UPI deposits require submitting a valid 12-digit UTR reference for verification.</p>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 pb-safe">
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[44px] rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors"
              >
                Got It
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
