import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Lock,
  MessageCircle,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { CashShift, Customer, Therapist, Treatment } from '../types';
import {
  buildReceiptDataFromHistory,
  fetchTodayTransactionRowsFromSupabase,
  filterTodayTransactions,
  HistoryPaymentMethod,
  isValidOwnerPin,
  normalizeTodayTransactions,
  sanitizeOwnerPinInput,
  selectTodayHistorySummary,
  TodayTransactionRecord,
  TransactionSource,
  voidTransactionWithOwnerPin,
} from '../utils/transactionHistory';
import { formatWibTime, getTodayJakartaDateKey } from '../utils/walkinQueue';
import Pagination, { paginateItems } from './Pagination';
import ReceiptModal from './pos/ReceiptModal';

interface TodayTransactionsViewProps {
  treatments: Treatment[];
  therapists: Therapist[];
  customers: Customer[];
  activeShift: CashShift | null;
  isOnline: boolean;
  userRole?: string;
  onOpenSettings?: () => void;
}

export default function TodayTransactionsView({
  treatments,
  therapists,
  customers,
  activeShift,
  isOnline,
  userRole,
  onOpenSettings,
}: TodayTransactionsViewProps) {
  const [rawRows, setRawRows] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isPinConfigured, setIsPinConfigured] = useState<boolean | null>(null);

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Done' | 'Voided'>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | HistoryPaymentMethod>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | TransactionSource>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 10;

  // State modal cetak ulang nota (simpan ID saja agar selalu sinkron dengan records)
  const [reprintId, setReprintId] = useState<string | null>(null);
  const [reprintShowWhatsapp, setReprintShowWhatsapp] = useState(false);
  const [showReceiptVoidInput, setShowReceiptVoidInput] = useState(false);

  // State modal void langsung dari daftar
  const [voidTarget, setVoidTarget] = useState<TodayTransactionRecord | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidPin, setVoidPin] = useState('');
  const [voidError, setVoidError] = useState('');
  const [isVoiding, setIsVoiding] = useState(false);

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

  const loadHistory = useCallback(async () => {
    if (!isOnline) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError('');
    try {
      const rows = await fetchTodayTransactionRowsFromSupabase();
      setRawRows(rows);
    } catch (err: any) {
      setLoadError(err?.message || 'Gagal memuat riwayat transaksi hari ini.');
    } finally {
      setIsLoading(false);
    }
  }, [isOnline]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    (async () => {
      try {
        const { supabase } = await import('../lib/supabaseClient');
        const { data, error } = await supabase.rpc('get_owner_void_pin_status');
        if (active && !error && data) {
          setIsPinConfigured(Boolean(data.is_configured));
        }
      } catch {
        // Abaikan jika gagal memeriksa status PIN
      }
    })();
    return () => {
      active = false;
    };
  }, [isOnline]);

  useEffect(() => {
    const handleSync = () => {
      loadHistory();
    };
    window.addEventListener('global-sync-complete', handleSync);
    return () => window.removeEventListener('global-sync-complete', handleSync);
  }, [loadHistory]);

  const records = useMemo(
    () => normalizeTodayTransactions(rawRows, { treatments, therapists, customers }),
    [rawRows, treatments, therapists, customers]
  );

  const summary = useMemo(() => selectTodayHistorySummary(records), [records]);

  const filteredRecords = useMemo(
    () =>
      filterTodayTransactions(records, {
        statusFilter,
        paymentFilter,
        sourceFilter,
        query: searchQuery,
      }),
    [records, statusFilter, paymentFilter, sourceFilter, searchQuery]
  );

  const hasActiveFilter =
    statusFilter !== 'ALL' ||
    sourceFilter !== 'ALL' ||
    paymentFilter !== 'ALL' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setStatusFilter('ALL');
    setSourceFilter('ALL');
    setPaymentFilter('ALL');
    setSearchQuery('');
    setCurrentPage(1);
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, sourceFilter, paymentFilter, searchQuery]);

  const paginated = useMemo(
    () => paginateItems(filteredRecords, currentPage, PAGE_SIZE),
    [filteredRecords, currentPage]
  );

  const reprintRecord = useMemo(
    () => (reprintId ? records.find((r) => r.id === reprintId) ?? null : null),
    [reprintId, records]
  );

  const resetVoidState = () => {
    setVoidTarget(null);
    setShowReceiptVoidInput(false);
    setVoidReason('');
    setVoidPin('');
    setVoidError('');
  };

  const executeVoid = async (target: TodayTransactionRecord) => {
    setIsVoiding(true);
    setVoidError('');
    try {
      const result = await voidTransactionWithOwnerPin({
        transactionId: target.id,
        reason: voidReason,
        pin: voidPin,
        isOnline,
      });

      setRawRows((prev) =>
        prev.map((row) =>
          row.id === target.id
            ? {
                ...row,
                status: 'Voided',
                voided_at: result.voided_at,
                void_reason: result.void_reason,
              }
            : row
        )
      );
      resetVoidState();
    } catch (err: any) {
      setVoidError(err?.message || 'Gagal melakukan void transaksi.');
    } finally {
      setIsVoiding(false);
    }
  };

  const handleSaveReprintPhone = async (phone: string) => {
    const cleanPhone = phone.trim();
    if (!reprintId || !isOnline || !cleanPhone) return;
    try {
      const { supabase } = await import('../lib/supabaseClient');
      const { error } = await supabase
        .from('transactions')
        .update({ customer_phone: cleanPhone })
        .eq('id', reprintId);
      if (!error) {
        setRawRows((prev) =>
          prev.map((row) => (row.id === reprintId ? { ...row, customer_phone: cleanPhone } : row))
        );
      }
    } catch (err) {
      console.warn('Failed to save reprint customer_phone:', err);
    }
  };

  const reprintData = useMemo(
    () => (reprintRecord ? buildReceiptDataFromHistory(reprintRecord) : null),
    [reprintRecord]
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Header & Ringkasan KPI */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-surface p-5 rounded-2xl border border-border shadow-premium-sm">
        <div>
          <h2 className="text-base font-extrabold text-ink flex items-center gap-2">
            <Receipt className="w-5 h-5 text-brand-text" />
            Riwayat Transaksi Hari Ini
          </h2>
          <p className="text-xs text-ink-muted font-medium mt-0.5">
            {todayDisplayLabel}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="bg-success-soft border border-success-border rounded-xl px-3.5 py-2 text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-success-ink block">Sukses</span>
            <span className="text-base font-extrabold text-ink font-mono">{summary.doneCount}</span>
          </div>
          <div className="bg-brand-soft border border-border-brand-soft rounded-xl px-3.5 py-2 text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-accent block">Omset Net</span>
            <span className="text-xs sm:text-sm font-extrabold text-ink font-mono">
              Rp {summary.netRevenue.toLocaleString('id-ID')}
            </span>
          </div>
          <div className="bg-danger-soft border border-danger-border rounded-xl px-3.5 py-2 text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-danger-ink block">Void</span>
            <span className="text-base font-extrabold text-ink font-mono">{summary.voidedCount}</span>
          </div>
        </div>
      </div>

      {/* Peringatan PIN Owner belum diatur */}
      {isPinConfigured === false && (
        <div className="bg-warning-soft border border-warning-border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-warning-ink">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">PIN Owner untuk Void belum diatur</p>
              <p className="font-medium opacity-90 mt-0.5">
                Fitur pembatalan (void) transaksi tidak dapat digunakan sebelum Owner mengatur PIN 4–6 digit di menu Pengaturan.
              </p>
            </div>
          </div>
          {userRole === 'Owner/Manager' && onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[48px] px-4 rounded-xl bg-[#0089CB] hover:bg-[#0C3B54] text-white font-bold text-xs shrink-0 cursor-pointer transition-colors"
            >
              Atur PIN Sekarang
            </button>
          )}
        </div>
      )}

      {!isOnline && (
        <div className="bg-surface-dim border border-border rounded-2xl p-4 text-xs font-semibold text-ink-muted flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-brand-text shrink-0" />
          <span>Mode offline: riwayat server dan fitur Void memerlukan koneksi internet.</span>
        </div>
      )}

      {/* Filter & Pencarian */}
      <div className="bg-surface border border-border rounded-2xl p-4 shadow-premium-sm space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari no. nota, pelanggan, layanan, atau kapster..."
              className="w-full min-h-[48px] pl-10 pr-10 bg-surface-dim border border-border rounded-xl text-xs text-ink focus:outline-none focus:border-[#0089CB]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={loadHistory}
            disabled={!isOnline || isLoading}
            className="min-h-[48px] px-4 rounded-xl bg-surface-dim hover:bg-surface-hover border border-border text-ink-body flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
            title="Muat ulang riwayat"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-center">
          <div className="flex gap-1 bg-surface-dim p-1 rounded-xl border border-border">
            {(['ALL', 'Done', 'Voided'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`flex-1 min-h-[40px] px-2.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  statusFilter === status
                    ? 'bg-surface text-ink-accent shadow-sm border border-border/50'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {status === 'ALL' ? 'Semua' : status === 'Done' ? 'Sukses' : 'Void'}
              </button>
            ))}
          </div>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'ALL' | TransactionSource)}
            aria-label="Filter sumber transaksi"
            className="w-full min-h-[48px] px-3 bg-surface-dim border border-border rounded-xl text-xs font-semibold text-ink focus:outline-none focus:border-[#0089CB] cursor-pointer"
          >
            <option value="ALL">Semua Sumber</option>
            <option value="Walk-in">Walk-in</option>
            <option value="Booking">Booking</option>
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value as 'ALL' | HistoryPaymentMethod)}
            aria-label="Filter metode pembayaran"
            className="w-full min-h-[48px] px-3 bg-surface-dim border border-border rounded-xl text-xs font-semibold text-ink focus:outline-none focus:border-[#0089CB] cursor-pointer"
          >
            <option value="ALL">Semua Metode</option>
            <option value="Cash">Cash</option>
            <option value="QRIS">QRIS</option>
            <option value="Bank Transfer">Bank Transfer</option>
          </select>

          <button
            type="button"
            disabled={!hasActiveFilter}
            onClick={resetFilters}
            className="w-full min-h-[48px] px-3 rounded-xl bg-surface-dim hover:bg-surface-hover border border-border text-xs font-bold text-ink-muted hover:text-ink cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Reset Filter
          </button>
        </div>
      </div>

      {/* Daftar Transaksi */}
      {loadError && (
        <div className="bg-danger-soft border border-danger-border rounded-2xl p-4 text-xs font-bold text-danger-ink">
          {loadError}
        </div>
      )}

      {isLoading ? (
        <div className="bg-surface border border-border rounded-2xl p-12 text-center space-y-3">
          <RefreshCw className="w-6 h-6 animate-spin text-brand-text mx-auto" />
          <p className="text-xs font-semibold text-ink-muted">Memuat riwayat transaksi hari ini...</p>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="bg-surface border border-border rounded-2xl p-12 text-center space-y-1.5">
          <Receipt className="w-8 h-8 text-brand-text mx-auto opacity-70" />
          <p className="text-sm font-bold text-ink">Belum ada transaksi yang cocok</p>
        </div>
      ) : (
        <div className="space-y-3">
          {paginated.items.map((tx) => {
            const isVoided = tx.status === 'Voided';
            const timeLabel = formatWibTime(tx.created_at) || '--:--';
            const voidTimeLabel = formatWibTime(tx.voided_at);

            return (
              <div
                key={tx.id}
                className={`bg-surface border rounded-2xl p-4 shadow-premium-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  isVoided ? 'border-danger-border/70 opacity-80' : 'border-border'
                }`}
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-extrabold px-2.5 py-1 rounded-lg bg-surface-dim border border-border text-ink">
                      {tx.receipt_number}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-ink-muted flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {timeLabel} WIB
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                        isVoided
                          ? 'bg-danger-soft text-danger-ink border-danger-border'
                          : 'bg-success-soft text-success-ink border-success-border'
                      }`}
                    >
                      {isVoided ? 'Void' : 'Sukses'}
                    </span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-brand-soft text-ink-accent border border-border-brand-soft">
                      {tx.payment_method}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                        tx.source === 'Booking'
                          ? 'bg-purple-soft text-purple-ink border-purple-border'
                          : 'bg-warning-soft text-warning-ink border-warning-border'
                      }`}
                    >
                      {tx.source}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-extrabold text-ink">{tx.customer_name}</span>
                    <span
                      className={`text-sm font-mono font-extrabold ${
                        isVoided ? 'text-danger-ink line-through' : 'text-ink-accent'
                      }`}
                    >
                      Rp {tx.total_amount.toLocaleString('id-ID')}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {tx.items.map((item, idx) => (
                      <span
                        key={`${tx.id}-${item.service_id}-${idx}`}
                        className="text-[11px] font-semibold bg-surface-dim border border-border/60 text-ink-body px-2.5 py-1 rounded-lg"
                      >
                        {item.service_name} ×{item.quantity}
                        {item.therapist_name ? ` · ${item.therapist_name}` : ''}
                      </span>
                    ))}
                  </div>

                  {isVoided && (
                    <p className="text-[11px] font-semibold text-danger-ink bg-danger-soft/60 border border-danger-border rounded-xl px-3 py-2">
                      Alasan Void{voidTimeLabel ? ` (${voidTimeLabel} WIB)` : ''}: {tx.void_reason || '-'}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap sm:flex-nowrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      resetVoidState();
                      setReprintShowWhatsapp(false);
                      setReprintId(tx.id);
                    }}
                    className="flex-1 sm:flex-none min-h-[48px] px-4 rounded-xl bg-[#0089CB] hover:bg-[#0C3B54] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    Cetak Ulang Nota
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      resetVoidState();
                      setReprintShowWhatsapp(true);
                      setReprintId(tx.id);
                    }}
                    className="flex-1 sm:flex-none min-h-[48px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    Kirim WA
                  </button>

                  {!isVoided && (
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => {
                        resetVoidState();
                        setVoidTarget(tx);
                      }}
                      className="flex-1 sm:flex-none min-h-[48px] px-4 rounded-xl bg-surface hover:bg-danger-soft text-danger-ink border border-danger-border font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      Void (PIN)
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          <Pagination
            currentPage={paginated.currentPage}
            totalItems={filteredRecords.length}
            pageSize={PAGE_SIZE}
            onPageChange={setCurrentPage}
            itemLabel="transaksi"
          />
        </div>
      )}

      {/* Modal Void Langsung dengan PIN Owner */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-[#0D2430]/50 backdrop-blur-xs" onClick={resetVoidState} />
          <div className="relative bg-surface text-ink max-w-md w-full rounded-2xl p-6 shadow-premium-lg border border-border z-10 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-extrabold text-ink flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#C85C5C]" />
                Otorisasi Void Transaksi
              </h3>
              <button
                type="button"
                onClick={resetVoidState}
                className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full hover:bg-surface-dim text-ink-muted cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-surface-dim border border-border rounded-xl p-3.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-ink-muted font-semibold">No. Nota</span>
                <span className="font-mono font-bold text-ink">{voidTarget.receipt_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted font-semibold">Pelanggan</span>
                <span className="font-bold text-ink">{voidTarget.customer_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted font-semibold">Total ({voidTarget.payment_method})</span>
                <span className="font-mono font-extrabold text-ink">
                  Rp {voidTarget.total_amount.toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            {voidError && (
              <div className="bg-danger-soft border border-danger-border rounded-xl p-3 text-xs font-semibold text-danger-ink flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{voidError}</span>
              </div>
            )}

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                  Alasan Void *
                </label>
                <input
                  type="text"
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="Contoh: Salah input layanan / pelanggan batal"
                  className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs text-ink font-semibold focus:outline-none focus:border-[#0089CB]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                  PIN Owner (4–6 Digit) *
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="off"
                  value={voidPin}
                  onChange={(e) => setVoidPin(sanitizeOwnerPinInput(e.target.value))}
                  placeholder="Masukkan PIN Owner"
                  className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs text-ink font-mono tracking-[0.25em] font-bold focus:outline-none focus:border-[#0089CB]"
                />
              </div>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={resetVoidState}
                className="flex-1 min-h-[48px] rounded-xl bg-surface border border-border text-ink font-bold text-xs cursor-pointer hover:bg-surface-dim"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isVoiding || !voidReason.trim() || !isValidOwnerPin(voidPin)}
                onClick={() => executeVoid(voidTarget)}
                className="flex-1 min-h-[48px] rounded-xl bg-[#C85C5C] hover:bg-red-700 text-white font-bold text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isVoiding ? 'Memverifikasi...' : 'Konfirmasi Void'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Cetak Ulang Nota (reuse ReceiptModal) */}
      {reprintRecord && reprintData && (
        <ReceiptModal
          isOpen={true}
          onClose={() => {
            setReprintId(null);
            setReprintShowWhatsapp(false);
            resetVoidState();
          }}
          transactionId={reprintRecord.id}
          receiptShiftId={reprintRecord.shift_id}
          receiptCreatedAt={reprintRecord.created_at}
          isReprint={true}
          isVoided={reprintRecord.status === 'Voided'}
          allowVoid={isOnline && reprintRecord.status === 'Done'}
          activeShift={activeShift}
          capturedCustomerName={reprintRecord.customer_name}
          activeCustomer={reprintData.activeCustomer}
          CHECKOUT_V2_ENABLED={false}
          paymentMethod={reprintRecord.payment_method}
          isOnline={isOnline}
          offlineVerificationMode="sender"
          senderName=""
          cart={reprintData.cart}
          subtotal={reprintRecord.subtotal}
          discountAmount={reprintRecord.discount_amount}
          activeDiscount={reprintData.activeDiscount}
          grandTotal={reprintRecord.total_amount}
          savedCashReceived={reprintRecord.cash_received}
          onSaveCustomerPhone={handleSaveReprintPhone}
          defaultShowWhatsapp={reprintShowWhatsapp}
          showVoidInput={showReceiptVoidInput}
          setShowVoidInput={(show) => {
            setShowReceiptVoidInput(show);
            if (!show) {
              setVoidError('');
              setVoidPin('');
            }
          }}
          voidReason={voidReason}
          setVoidReason={setVoidReason}
          voidPin={voidPin}
          setVoidPin={setVoidPin}
          voidError={voidError}
          handleVoidTransaction={() => executeVoid(reprintRecord)}
          isVoiding={isVoiding}
        />
      )}
    </div>
  );
}
