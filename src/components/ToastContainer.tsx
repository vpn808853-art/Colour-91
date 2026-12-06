import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { ToastMessage } from '../types/game';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div
      aria-live="polite"
      className="fixed top-16 right-4 left-4 sm:left-auto sm:w-96 z-50 flex flex-col gap-2 pointer-events-none"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const isSuccess = toast.kind === 'success';
          const isError = toast.kind === 'error';
          const isWarning = toast.kind === 'warning';

          const accentClass = isSuccess
            ? 'border-emerald-200 bg-white text-slate-900'
            : isError
              ? 'border-rose-200 bg-white text-slate-900'
              : isWarning
                ? 'border-amber-200 bg-white text-slate-900'
                : 'border-slate-200 bg-white text-slate-900';

          const iconClass = isSuccess
            ? 'text-emerald-600 bg-emerald-50'
            : isError
              ? 'text-rose-600 bg-rose-50'
              : isWarning
                ? 'text-amber-600 bg-amber-50'
                : 'text-slate-700 bg-slate-100';

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className={`pointer-events-auto border rounded-xl p-3.5 shadow-lg shadow-slate-900/5 flex items-start gap-3 ${accentClass}`}
            >
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${iconClass}`}>
                {isSuccess ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : isError || isWarning ? (
                  <AlertCircle className="w-4 h-4" />
                ) : (
                  <Info className="w-4 h-4" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 leading-snug">
                  {toast.title}
                </p>
                {toast.description && (
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Dismiss notification"
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
