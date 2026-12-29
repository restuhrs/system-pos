import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Clock,
  Coins,
  Plus,
  RefreshCw,
  Scissors,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  BarberTip,
  CashShift,
  PettyCashCategory,
  PettyCashExpense,
  Therapist,
  TipPaymentMethod,
} from '../types';
import {
  PETTY_CASH_CATEGORIES,
  TIP_PAYMENT_METHODS,
  parsePositiveRupiahInput,
  summarizeBarberTips,
  summarizePettyCash,
  validatePettyCashInput,
  validateTipInput,
} from '../utils/cashLedger';
import { formatWibTime, getTodayJakartaDateKey } from '../utils/walkinQueue';
import Pagination, { paginateItems } from './Pagination';

interface TipsAndPettyCashViewProps {
  tips: BarberTip[];
  expenses: PettyCashExpense[];
  therapists: Therapist[];
  activeShift: CashShift | null;
  isOnline: boolean;
  isLoading?: boolean;
  userRole: string;
  onRefresh: () => Promise<void> | void;
  onAddTip: (input: {
    therapist_id: string;
    amount: number;
    payment_method: TipPaymentMethod;
    notes?: string;
  }) => Promise<void>;
  onDeleteTip: (id: string) => Promise<void>;
  onAddExpense: (input: {
    category: PettyCashCategory;
    amount: number;
    description: string;
  }) => Promise<void>;
  onDeleteExpense: (expense: PettyCashExpense) => Promise<void>;
  onNavigateToPos?: () => void;
}

const PAGE_SIZE = 10;
const QUICK_TIP_AMOUNTS = [10000, 20000, 50000];

export default function TipsAndPettyCashView({
  tips,
  expenses,
  therapists,
  activeShift,
  isOnline,
  isLoading = false,
  userRole,
  onRefresh,
  onAddTip,
  onDeleteTip,
  onAddExpense,
  onDeleteExpense,
  onNavigateToPos,
}: TipsAndPettyCashViewProps) {
  const [activeTab, setActiveTab] = useState<'tips' | 'petty_cash'>('tips');
  const [tipPage, setTipPage] = useState(1);
  const [expensePage, setExpensePage] = useState(1);

  const activeBarbers = useMemo(
    () => therapists.filter((t) => t.is_active),
    [therapists]
  );
  const therapistMap = useMemo(
    () => new Map(therapists.map((t) => [t.id, t.nama])),
    [therapists]
  );

  // Form state: Tip Kapster
  const [tipTherapistId, setTipTherapistId] = useState('');
  const [tipAmountRaw, setTipAmountRaw] = useState('');
  const [tipMethod, setTipMethod] = useState<TipPaymentMethod>('Cash');
  const [tipNotes, setTipNotes] = useState('');
  const [tipError, setTipError] = useState('');
  const [isSavingTip, setIsSavingTip] = useState(false);

  // Form state: Kas Keluar (Petty Cash)
  const [expenseCategory, setExpenseCategory] = useState<PettyCashCategory>('Perlengkapan Cukur');
  const [expenseAmountRaw, setExpenseAmountRaw] = useState('');
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseError, setExpenseError] = useState('');
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!tipTherapistId && activeBarbers.length > 0) {
      setTipTherapistId(activeBarbers[0].id);
    }
  }, [activeBarbers, tipTherapistId]);

  const isOwner = userRole === 'Owner/Manager';
  const hasOpenShift = Boolean(activeShift && activeShift.status === 'Open');

  const todayDisplayLabel = useMemo(() => {
    const todayKey = getTodayJakartaDateKey();
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(`${todayKey}T12:00:00+07:00`));
  }, []);

  const tipReport = useMemo(
    () => summarizeBarberTips(tips, therapists),
    [tips, therapists]
  );
  const pettyCashReport = useMemo(
    () => summarizePettyCash(expenses, activeShift?.id),
    [expenses, activeShift?.id]
  );

  const paginatedTips = useMemo(
    () => paginateItems(tips, tipPage, PAGE_SIZE),
    [tips, tipPage]
  );
  const paginatedExpenses = useMemo(
    () => paginateItems(expenses, expensePage, PAGE_SIZE),
    [expenses, expensePage]
  );

  const handleTipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTipError('');
    if (!isOnline) {
      setTipError('Pencatatan tip memerlukan koneksi internet.');
      return;
    }

    const amount = parsePositiveRupiahInput(tipAmountRaw);
    const check = validateTipInput({ therapistId: tipTherapistId, amount });
    if (!check.valid) {
      setTipError(check.error || 'Input tip tidak valid.');
      return;
    }

    setIsSavingTip(true);
    try {
      await onAddTip({
        therapist_id: tipTherapistId,
        amount,
        payment_method: tipMethod,
        notes: tipNotes.trim() || undefined,
      });
      setTipAmountRaw('');
      setTipNotes('');
      setTipPage(1);
    } catch (err: any) {
      setTipError(err?.message || 'Gagal menyimpan catatan tip.');
    } finally {
      setIsSavingTip(false);
    }
  };

  const handleExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpenseError('');
    if (!isOnline) {
      setExpenseError('Pencatatan kas keluar memerlukan koneksi internet.');
      return;
    }

    const amount = parsePositiveRupiahInput(expenseAmountRaw);
    const check = validatePettyCashInput({
      activeShiftId: hasOpenShift ? activeShift?.id : null,
      category: expenseCategory,
      amount,
      description: expenseDesc,
    });
    if (!check.valid) {
      setExpenseError(check.error || 'Input kas keluar tidak valid.');
      return;
    }

    setIsSavingExpense(true);
    try {
      await onAddExpense({
        category: expenseCategory,
        amount,
        description: expenseDesc.trim(),
      });
      setExpenseAmountRaw('');
      setExpenseDesc('');
      setExpensePage(1);
    } catch (err: any) {
      setExpenseError(err?.message || 'Gagal menyimpan kas keluar.');
    } finally {
      setIsSavingExpense(false);
    }
  };

  const handleDeleteTipClick = async (tip: BarberTip) => {
    if (!isOwner || !isOnline) return;
    const barberName = therapistMap.get(tip.therapist_id) || 'Kapster';
    if (!confirm(`Hapus catatan tip Rp ${tip.amount.toLocaleString('id-ID')} untuk ${barberName}?`)) {
      return;
    }
    setDeletingId(tip.id);
    try {
      await onDeleteTip(tip.id);
    } catch (err: any) {
      alert(err?.message || 'Gagal menghapus catatan tip.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteExpenseClick = async (expense: PettyCashExpense) => {
    if (!isOwner || !isOnline) return;
    if (!confirm(`Hapus kas keluar Rp ${expense.amount.toLocaleString('id-ID')} (${expense.description})?`)) {
      return;
    }
    setDeletingId(expense.id);
    try {
      await onDeleteExpense(expense);
    } catch (err: any) {
      alert(err?.message || 'Gagal menghapus catatan kas keluar.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header & Ringkasan KPI Terpisah */}
      <div className="bg-surface border border-border rounded-2xl p-5 shadow-premium-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-ink flex items-center gap-2">
              <Wallet className="w-5 h-5 text-brand-text" />
              Tip Kapster &amp; Kas Keluar
            </h2>
            <p className="text-xs text-ink-muted font-medium mt-0.5">
              {todayDisplayLabel} · Tip kapster terpisah dari omset, kas keluar otomatis memotong laci shift aktif.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onRefresh()}
            disabled={!isOnline || isLoading}
            className="min-h-[48px] px-4 rounded-xl bg-surface-dim hover:bg-surface-hover border border-border text-ink-body text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-brand-soft border border-border-brand-soft rounded-xl p-3.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-accent block">
              Tip Kapster Hari Ini ({tipReport.count})
            </span>
            <span className="text-base font-extrabold text-ink font-mono mt-1 block">
              Rp {tipReport.totalAmount.toLocaleString('id-ID')}
            </span>
            <span className="text-[10px] font-semibold text-ink-muted mt-0.5 block">
              Tunai Rp {tipReport.cashTotal.toLocaleString('id-ID')} · Non-Tunai Rp {tipReport.nonCashTotal.toLocaleString('id-ID')}
            </span>
          </div>

          <div className="bg-warning-soft border border-warning-border rounded-xl p-3.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-warning-ink block">
              Kas Keluar Hari Ini ({pettyCashReport.countToday})
            </span>
            <span className="text-base font-extrabold text-ink font-mono mt-1 block">
              Rp {pettyCashReport.totalToday.toLocaleString('id-ID')}
            </span>
            <span className="text-[10px] font-semibold text-ink-muted mt-0.5 block">
              Total pengeluaran operasional kecil
            </span>
          </div>

          <div className="bg-surface-dim border border-border rounded-xl p-3.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
              Potongan Laci Shift Aktif
            </span>
            <span className="text-base font-extrabold text-ink font-mono mt-1 block">
              {hasOpenShift
                ? `- Rp ${pettyCashReport.totalActiveShift.toLocaleString('id-ID')}`
                : 'Shift Tutup'}
            </span>
            <span className="text-[10px] font-semibold text-ink-muted mt-0.5 block">
              {hasOpenShift
                ? `Operator: ${activeShift?.operator_name || 'Kasir'}`
                : 'Buka shift di POS untuk catat kas keluar'}
            </span>
          </div>
        </div>
      </div>

      {!isOnline && (
        <div className="bg-surface-dim border border-border rounded-2xl p-4 text-xs font-semibold text-ink-muted flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-brand-text shrink-0" />
          <span>Mode offline: pencatatan dan pembaruan Tip &amp; Kas Keluar memerlukan koneksi internet.</span>
        </div>
      )}

      {/* Tab Switcher */}
      <div className="flex gap-2 bg-surface p-1.5 rounded-2xl border border-border shadow-premium-sm">
        <button
          type="button"
          onClick={() => setActiveTab('tips')}
          className={`flex-1 min-h-[48px] px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'tips'
              ? 'bg-[#0089CB] text-white shadow-premium-sm'
              : 'text-ink-muted hover:text-ink hover:bg-surface-dim'
          }`}
        >
          <Coins className="w-4 h-4" />
          Tip Kapster ({tips.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('petty_cash')}
          className={`flex-1 min-h-[48px] px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'petty_cash'
              ? 'bg-[#0089CB] text-white shadow-premium-sm'
              : 'text-ink-muted hover:text-ink hover:bg-surface-dim'
          }`}
        >
          <Banknote className="w-4 h-4" />
          Kas Keluar / Petty Cash ({expenses.length})
        </button>
      </div>

      {activeTab === 'tips' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Form Input Tip */}
          <form
            onSubmit={handleTipSubmit}
            className="lg:col-span-5 bg-surface border border-border rounded-2xl p-5 shadow-premium-sm space-y-4 self-start"
          >
            <div>
              <h3 className="text-sm font-extrabold text-ink flex items-center gap-2">
                <Scissors className="w-4 h-4 text-brand-text" />
                Catat Tip Kapster
              </h3>
              <p className="text-[11px] text-ink-muted font-medium mt-0.5">
                Tip dicatat terpisah dari omset penjualan dan laci kasir.
              </p>
            </div>

            {tipError && (
              <div className="bg-danger-soft border border-danger-border rounded-xl p-3 text-xs font-semibold text-danger-ink flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{tipError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                Kapster Penerima *
              </label>
              <select
                value={tipTherapistId}
                onChange={(e) => setTipTherapistId(e.target.value)}
                className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs font-semibold text-ink focus:outline-none focus:border-[#0089CB] cursor-pointer"
              >
                {activeBarbers.length === 0 ? (
                  <option value="">Belum ada kapster aktif</option>
                ) : (
                  activeBarbers.map((barber) => (
                    <option key={barber.id} value={barber.id}>
                      {barber.nama}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                Nominal Tip (Rp) *
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-ink-muted">
                  Rp
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={tipAmountRaw}
                  onChange={(e) => setTipAmountRaw(e.target.value.replace(/\D/g, ''))}
                  placeholder="20000"
                  className="w-full min-h-[48px] pl-10 pr-3.5 bg-surface-dim border border-border rounded-xl text-xs font-mono font-bold text-ink focus:outline-none focus:border-[#0089CB]"
                />
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {QUICK_TIP_AMOUNTS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setTipAmountRaw(String(val))}
                    className="min-h-[40px] px-3 rounded-xl bg-surface-dim hover:bg-brand-soft border border-border hover:border-border-brand-soft text-[11px] font-bold text-ink-body hover:text-ink-accent cursor-pointer transition-colors"
                  >
                    Rp {val.toLocaleString('id-ID')}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                Metode Penerimaan
              </label>
              <div className="grid grid-cols-3 gap-2">
                {TIP_PAYMENT_METHODS.map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setTipMethod(method)}
                    className={`min-h-[44px] px-2 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                      tipMethod === method
                        ? 'bg-brand-soft text-ink-accent border-border-brand-soft'
                        : 'bg-surface-dim text-ink-muted border-border hover:text-ink'
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                Catatan (Opsional)
              </label>
              <input
                type="text"
                value={tipNotes}
                onChange={(e) => setTipNotes(e.target.value)}
                placeholder="Contoh: Tip dari tamu Haircut"
                className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs font-semibold text-ink focus:outline-none focus:border-[#0089CB]"
              />
            </div>

            <button
              type="submit"
              disabled={!isOnline || isSavingTip || activeBarbers.length === 0}
              className="w-full min-h-[48px] rounded-xl bg-[#0089CB] hover:bg-[#006396] text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <Plus className="w-4 h-4" />
              {isSavingTip ? 'Menyimpan...' : 'Simpan Tip Kapster'}
            </button>
          </form>

          {/* Ringkasan per Kapster + Riwayat Tip */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-surface border border-border rounded-2xl p-5 shadow-premium-sm space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink">
                Rekap Tip per Kapster (Hari Ini)
              </h3>
              {tipReport.byTherapist.length === 0 ? (
                <p className="text-xs text-ink-muted font-medium py-3">
                  Belum ada catatan tip hari ini.
                </p>
              ) : (
                <div className="overflow-x-auto border border-border rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-surface-dim/50 border-b border-border text-ink-muted text-[10px] uppercase">
                        <th className="py-2.5 px-3 font-bold">Kapster</th>
                        <th className="py-2.5 px-3 font-bold text-right">Tunai</th>
                        <th className="py-2.5 px-3 font-bold text-right">Non-Tunai</th>
                        <th className="py-2.5 px-3 font-bold text-right">Total Tip</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {tipReport.byTherapist.map((row) => (
                        <tr key={row.therapistId}>
                          <td className="py-2.5 px-3 font-bold text-ink">
                            {row.therapistName}
                            <span className="text-[10px] text-ink-muted font-normal ml-1.5">({row.count}x)</span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-ink-body whitespace-nowrap">
                            Rp {row.cashTotal.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-ink-body whitespace-nowrap">
                            Rp {row.nonCashTotal.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-extrabold text-brand-text whitespace-nowrap">
                            Rp {row.totalAmount.toLocaleString('id-ID')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="bg-surface border border-border rounded-2xl p-5 shadow-premium-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink">
                  Riwayat Tip Hari Ini
                </h3>
                {!isOwner && (
                  <span className="text-[10px] font-semibold text-ink-muted">
                    Hapus catatan khusus Owner
                  </span>
                )}
              </div>

              {tips.length === 0 ? (
                <p className="text-xs text-ink-muted font-medium py-4 text-center">
                  Belum ada catatan tip kapster hari ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {paginatedTips.items.map((tip) => (
                    <div
                      key={tip.id}
                      className="bg-surface-dim border border-border rounded-xl p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-extrabold text-ink">
                            {therapistMap.get(tip.therapist_id) || 'Kapster'}
                          </span>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-brand-soft text-ink-accent border border-border-brand-soft">
                            {tip.payment_method}
                          </span>
                          <span className="text-[10px] font-mono text-ink-muted flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatWibTime(tip.created_at) || '--:--'} WIB
                          </span>
                        </div>
                        {tip.notes && (
                          <p className="text-[11px] text-ink-muted font-medium break-words">
                            {tip.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-extrabold text-brand-text whitespace-nowrap">
                          Rp {tip.amount.toLocaleString('id-ID')}
                        </span>
                        {isOwner && (
                          <button
                            type="button"
                            disabled={!isOnline || deletingId === tip.id}
                            onClick={() => handleDeleteTipClick(tip)}
                            aria-label="Hapus catatan tip"
                            className="min-w-[40px] min-h-[40px] rounded-xl border border-danger-border bg-surface hover:bg-danger-soft text-danger-ink flex items-center justify-center cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  <Pagination
                    currentPage={paginatedTips.currentPage}
                    totalItems={tips.length}
                    pageSize={PAGE_SIZE}
                    onPageChange={setTipPage}
                    itemLabel="catatan tip"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Form Input Kas Keluar */}
          <form
            onSubmit={handleExpenseSubmit}
            className="lg:col-span-5 bg-surface border border-border rounded-2xl p-5 shadow-premium-sm space-y-4 self-start"
          >
            <div>
              <h3 className="text-sm font-extrabold text-ink flex items-center gap-2">
                <Banknote className="w-4 h-4 text-brand-text" />
                Catat Kas Keluar (Petty Cash)
              </h3>
              <p className="text-[11px] text-ink-muted font-medium mt-0.5">
                Pengeluaran kecil dari laci shift aktif; otomatis mengurangi ekspektasi uang laci saat tutup shift.
              </p>
            </div>

            {!hasOpenShift && (
              <div className="bg-warning-soft border border-warning-border rounded-xl p-3.5 text-xs text-warning-ink space-y-2.5">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="font-semibold">
                    Shift kasir belum dibuka. Buka shift terlebih dahulu di Terminal POS agar kas keluar tercatat pada laci shift yang tepat.
                  </p>
                </div>
                {onNavigateToPos && (
                  <button
                    type="button"
                    onClick={onNavigateToPos}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#0089CB] hover:bg-[#006396] text-white font-bold text-xs cursor-pointer"
                  >
                    Buka Terminal POS
                  </button>
                )}
              </div>
            )}

            {expenseError && (
              <div className="bg-danger-soft border border-danger-border rounded-xl p-3 text-xs font-semibold text-danger-ink flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{expenseError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                Kategori Pengeluaran *
              </label>
              <select
                value={expenseCategory}
                onChange={(e) => setExpenseCategory(e.target.value as PettyCashCategory)}
                disabled={!hasOpenShift}
                className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs font-semibold text-ink focus:outline-none focus:border-[#0089CB] cursor-pointer disabled:opacity-60"
              >
                {PETTY_CASH_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                Nominal Kas Keluar (Rp) *
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-ink-muted">
                  Rp
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={expenseAmountRaw}
                  onChange={(e) => setExpenseAmountRaw(e.target.value.replace(/\D/g, ''))}
                  disabled={!hasOpenShift}
                  placeholder="25000"
                  className="w-full min-h-[48px] pl-10 pr-3.5 bg-surface-dim border border-border rounded-xl text-xs font-mono font-bold text-ink focus:outline-none focus:border-[#0089CB] disabled:opacity-60"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                Keterangan Pengeluaran *
              </label>
              <input
                type="text"
                value={expenseDesc}
                onChange={(e) => setExpenseDesc(e.target.value)}
                disabled={!hasOpenShift}
                placeholder="Contoh: Beli galon air, tisu, atau silet"
                className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs font-semibold text-ink focus:outline-none focus:border-[#0089CB] disabled:opacity-60"
              />
            </div>

            <button
              type="submit"
              disabled={!isOnline || !hasOpenShift || isSavingExpense}
              className="w-full min-h-[48px] rounded-xl bg-[#0089CB] hover:bg-[#006396] text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <Plus className="w-4 h-4" />
              {isSavingExpense ? 'Menyimpan...' : 'Simpan Kas Keluar'}
            </button>
          </form>

          {/* Ringkasan Kategori + Riwayat Kas Keluar */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-surface border border-border rounded-2xl p-5 shadow-premium-sm space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink">
                Ringkasan per Kategori (Hari Ini)
              </h3>
              {pettyCashReport.byCategory.length === 0 ? (
                <p className="text-xs text-ink-muted font-medium py-3">
                  Belum ada catatan kas keluar hari ini.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {pettyCashReport.byCategory.map((item) => (
                    <div
                      key={item.category}
                      className="bg-surface-dim border border-border rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-ink block truncate">{item.category}</span>
                        <span className="text-[10px] text-ink-muted">{item.count} pengeluaran</span>
                      </div>
                      <span className="text-xs font-mono font-extrabold text-warning-ink whitespace-nowrap">
                        - Rp {item.total.toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-surface border border-border rounded-2xl p-5 shadow-premium-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink">
                  Riwayat Kas Keluar Hari Ini
                </h3>
                {!isOwner && (
                  <span className="text-[10px] font-semibold text-ink-muted">
                    Hapus catatan khusus Owner
                  </span>
                )}
              </div>

              {expenses.length === 0 ? (
                <p className="text-xs text-ink-muted font-medium py-4 text-center">
                  Belum ada kas keluar hari ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {paginatedExpenses.items.map((exp) => {
                    const isCurrentShift = Boolean(activeShift?.id && exp.shift_id === activeShift.id);
                    return (
                      <div
                        key={exp.id}
                        className="bg-surface-dim border border-border rounded-xl p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-warning-soft text-warning-ink border border-warning-border">
                              {exp.category}
                            </span>
                            {isCurrentShift && (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-brand-soft text-ink-accent border border-border-brand-soft">
                                Shift Aktif
                              </span>
                            )}
                            <span className="text-[10px] font-mono text-ink-muted flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatWibTime(exp.created_at) || '--:--'} WIB
                            </span>
                          </div>
                          <p className="text-xs font-bold text-ink break-words">{exp.description}</p>
                          {exp.operator_name && (
                            <p className="text-[10px] text-ink-muted font-medium">
                              Dicatat oleh: {exp.operator_name}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-mono font-extrabold text-danger-ink whitespace-nowrap">
                            - Rp {exp.amount.toLocaleString('id-ID')}
                          </span>
                          {isOwner && (
                            <button
                              type="button"
                              disabled={!isOnline || deletingId === exp.id}
                              onClick={() => handleDeleteExpenseClick(exp)}
                              aria-label="Hapus catatan kas keluar"
                              className="min-w-[40px] min-h-[40px] rounded-xl border border-danger-border bg-surface hover:bg-danger-soft text-danger-ink flex items-center justify-center cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  <Pagination
                    currentPage={paginatedExpenses.currentPage}
                    totalItems={expenses.length}
                    pageSize={PAGE_SIZE}
                    onPageChange={setExpensePage}
                    itemLabel="kas keluar"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
