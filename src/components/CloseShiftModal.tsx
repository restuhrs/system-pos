import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Banknote, Lock } from 'lucide-react';
import { clearActiveShift, safeAddToQueue } from '../utils/storageEngine';
import { evaluateCashVariance } from '../utils/posCalculations';

export interface CloseShiftSummary {
  id?: string;
  operatorName: string;
  startingCash: number;
  cashSales?: number;
  pettyCashOut?: number;
  expectedCash: number;
}

interface CloseCashShiftParams {
  shiftId: string;
  actualCash: number;
  expectedCash: number;
  isOnline: boolean;
}

/**
 * Satu jalur terpadu untuk menutup shift kasir (update langsung saat online,
 * fallback otomatis ke antrean offline jika jaringan/server gagal).
 */
export async function closeCashShift({
  shiftId,
  actualCash,
  expectedCash,
  isOnline,
}: CloseCashShiftParams): Promise<{ queuedOffline: boolean }> {
  const payload = {
    id: shiftId,
    end_time: new Date().toISOString(),
    actual_cash: actualCash,
    expected_cash: expectedCash,
    status: 'Closed',
  };

  let queuedOffline = false;

  if (isOnline) {
    try {
      const { supabase } = await import('../lib/supabaseClient');
      const { error } = await supabase
        .from('cash_shifts')
        .update({
          end_time: payload.end_time,
          actual_cash: payload.actual_cash,
          expected_cash: payload.expected_cash,
          status: 'Closed',
        })
        .eq('id', payload.id);

      if (error) throw error;
    } catch (err) {
      console.error('Failed to close shift on server, queuing offline:', err);
      await safeAddToQueue({ type: 'CLOSE_CASH_SHIFT', payload });
      queuedOffline = true;
    }
  } else {
    await safeAddToQueue({ type: 'CLOSE_CASH_SHIFT', payload });
    queuedOffline = true;
  }

  await clearActiveShift();

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(queuedOffline ? 'pos-queue-updated' : 'global-sync-complete'));
  }

  return { queuedOffline };
}

interface CloseShiftModalProps {
  isOpen: boolean;
  onClose: () => void;
  shiftSummary: CloseShiftSummary;
  isOnline: boolean;
  canSubmit?: boolean;
  requireConfirmation?: boolean;
  onRefreshQueues?: () => void;
  onClosed?: () => void;
}

export default function CloseShiftModal({
  isOpen,
  onClose,
  shiftSummary,
  isOnline,
  canSubmit = true,
  requireConfirmation = false,
  onRefreshQueues,
  onClosed,
}: CloseShiftModalProps) {
  const [actualCashInput, setActualCashInput] = useState('');
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActualCashInput('');
      setConfirmChecked(false);
      setIsSubmitting(false);
    }
  }, [isOpen]);

  const cashVarianceEval = useMemo(
    () => evaluateCashVariance(actualCashInput, shiftSummary.expectedCash),
    [actualCashInput, shiftSummary.expectedCash]
  );

  if (!isOpen) return null;

  const pettyCashOut = Math.max(0, Math.round(Number(shiftSummary.pettyCashOut) || 0));
  const cashSales = shiftSummary.cashSales ?? Math.max(0, shiftSummary.expectedCash - shiftSummary.startingCash + pettyCashOut);
  const isActionDisabled =
    isSubmitting ||
    !canSubmit ||
    !shiftSummary.id ||
    !cashVarianceEval.isValid ||
    (requireConfirmation && !confirmChecked);

  const handleSubmit = async () => {
    if (isActionDisabled || !shiftSummary.id) return;
    setIsSubmitting(true);
    try {
      const { queuedOffline } = await closeCashShift({
        shiftId: shiftSummary.id,
        actualCash: cashVarianceEval.actualCash,
        expectedCash: shiftSummary.expectedCash,
        isOnline,
      });
      if (queuedOffline) {
        onRefreshQueues?.();
      }
      onClosed?.();
      onClose();
    } catch (err) {
      console.error('Failed to close shift:', err);
      alert('Gagal menutup shift. Silakan coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 font-sans">
      <div className="absolute inset-0 bg-[#0D2430]/40 backdrop-blur-md" onClick={onClose} />

      <div className="relative bg-surface text-ink max-w-md w-full rounded-3xl p-6 shadow-premium-lg border border-border overflow-hidden anim-zoom-in">
        <div className="flex justify-between items-center pb-3 border-b border-border">
          <h3 className="text-base font-bold text-ink flex items-center gap-2">
            {requireConfirmation ? (
              <Lock className="w-4 h-4 text-brand-text" />
            ) : (
              <Banknote className="w-5 h-5 text-brand-text" />
            )}
            {requireConfirmation ? 'Konfirmasi Tutup Shift' : 'Tutup Shift Harian'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="text-ink-muted hover:text-ink-body font-bold min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full hover:bg-surface-dim cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="bg-surface-dim p-4 rounded-2xl border border-border space-y-2.5 text-xs font-semibold text-ink">
            <div className="flex justify-between items-center">
              <span className="text-ink-muted font-normal">Operator Sesi:</span>
              <span className="font-bold">{shiftSummary.operatorName}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-ink-muted font-normal">Modal Awal:</span>
              <span className="font-bold font-mono">Rp {shiftSummary.startingCash.toLocaleString('id-ID')}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-ink-muted font-normal">Penjualan Tunai Shift:</span>
              <span className="font-bold font-mono text-[#4F8A6B]">+ Rp {cashSales.toLocaleString('id-ID')}</span>
            </div>
            {pettyCashOut > 0 && (
              <div className="flex justify-between items-center">
                <span className="text-ink-muted font-normal">Kas Keluar Shift:</span>
                <span className="font-bold font-mono text-danger-ink">- Rp {pettyCashOut.toLocaleString('id-ID')}</span>
              </div>
            )}
            <div className="flex justify-between items-center border-t border-border pt-2">
              <span className="text-ink-muted font-bold">Ekspektasi Uang di Laci:</span>
              <span className="font-bold text-brand-text font-mono text-sm">
                Rp {shiftSummary.expectedCash.toLocaleString('id-ID')}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 text-left">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              Uang Tunai Fisik Aktual di Laci (Rupiah)
            </label>
            <div className="relative rounded-xl shadow-premium-sm">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <span className="text-ink-muted text-sm font-bold">Rp</span>
              </div>
              <input
                type="number"
                min={0}
                value={actualCashInput}
                onChange={(e) => setActualCashInput(e.target.value)}
                className="w-full min-h-[48px] bg-surface-dim border border-border rounded-xl pl-9 pr-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:border-[#0089CB] font-mono text-ink"
                placeholder="Masukkan jumlah fisik kas laci..."
              />
            </div>
            {cashVarianceEval.isNegative && (
              <p className="text-[10px] text-[#C85C5C] font-semibold flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> Jumlah uang fisik tidak boleh bernilai negatif.
              </p>
            )}
          </div>

          {cashVarianceEval.isValid && (
            <div className="flex justify-between items-center p-3 rounded-xl border text-xs font-bold font-mono bg-surface-dim border-border text-ink">
              <span>Selisih (Variance):</span>
              <span className={cashVarianceEval.variance < 0 ? 'text-[#C85C5C]' : 'text-[#4F8A6B]'}>
                {cashVarianceEval.label}
              </span>
            </div>
          )}

          {requireConfirmation && (
            <div className="flex items-start gap-2.5 pt-1 select-none">
              <input
                type="checkbox"
                id="confirm-close-check"
                checked={confirmChecked}
                onChange={(e) => setConfirmChecked(e.target.checked)}
                className="mt-0.5 rounded text-primary focus:ring-primary w-4 h-4 cursor-pointer"
              />
              <label htmlFor="confirm-close-check" className="text-xs font-semibold text-ink-muted leading-tight cursor-pointer">
                Saya mengonfirmasi bahwa penghitungan uang kas fisik aktual di laci kasir telah sesuai dengan isian di atas.
              </label>
            </div>
          )}
        </div>

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] bg-surface border border-border text-ink-muted hover:bg-surface-dim/50 text-xs font-bold uppercase tracking-wider py-3 rounded-xl transition-all cursor-pointer text-center"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isActionDisabled}
            className={`flex-1 min-h-[48px] text-xs font-bold uppercase tracking-wider py-3 rounded-xl transition-all text-center flex items-center justify-center gap-1.5 ${
              isActionDisabled
                ? 'bg-surface-dim border border-border text-ink-muted opacity-55 cursor-not-allowed'
                : 'bg-[#C85C5C] text-white hover:bg-red-700 shadow-premium-sm cursor-pointer'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            {isSubmitting ? 'Menutup...' : 'Tutup Shift'}
          </button>
        </div>
      </div>
    </div>
  );
}
