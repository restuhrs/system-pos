import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  RefreshCw,
  Scissors,
  Search,
  X,
} from 'lucide-react';
import { Customer, Therapist, Treatment } from '../types';
import {
  buildPeriodReportSheets,
  downloadReportWorkbookXlsx,
  downloadSheetAsCsv,
  fetchPeriodReportBundle,
  formatJakartaDateTime,
  getPresetDateRange,
  PeriodReportBundle,
  ShiftArchiveRow,
} from '../utils/reportExport';
import Pagination, { paginateItems } from './Pagination';

interface ReportsAndShiftsViewProps {
  treatments: Treatment[];
  therapists: Therapist[];
  customers: Customer[];
  isOnline: boolean;
}

const PAGE_SIZE = 10;

export default function ReportsAndShiftsView({
  treatments,
  therapists,
  customers,
  isOnline,
}: ReportsAndShiftsViewProps) {
  const initialRange = useMemo(() => getPresetDateRange('month'), []);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [activePreset, setActivePreset] = useState<'today' | 'week' | 'month' | 'last_month' | 'custom'>('month');

  const [bundle, setBundle] = useState<PeriodReportBundle | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [activeSection, setActiveSection] = useState<'shifts' | 'payroll'>('shifts');
  const [shiftStatusFilter, setShiftStatusFilter] = useState<'ALL' | 'Closed' | 'Open'>('ALL');
  const [shiftQuery, setShiftQuery] = useState('');
  const [shiftPage, setShiftPage] = useState(1);
  const [payrollPage, setPayrollPage] = useState(1);
  const [selectedShift, setSelectedShift] = useState<ShiftArchiveRow | null>(null);

  const loadReport = useCallback(
    async (fromDate: string, toDate: string) => {
      if (!isOnline) {
        setIsLoading(false);
        return;
      }
      if (!fromDate || !toDate || fromDate > toDate) {
        setLoadError('Tanggal mulai tidak boleh lebih besar dari tanggal akhir.');
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      setLoadError('');
      try {
        const result = await fetchPeriodReportBundle({
          startDate: fromDate,
          endDate: toDate,
          treatments,
          therapists,
          customers,
        });
        setBundle(result);
        setShiftPage(1);
        setPayrollPage(1);
      } catch (err: any) {
        setLoadError(err?.message || 'Gagal memuat laporan periode.');
      } finally {
        setIsLoading(false);
      }
    },
    [isOnline, treatments, therapists, customers]
  );

  useEffect(() => {
    loadReport(startDate, endDate);
  }, [loadReport, startDate, endDate]);

  const applyPreset = (preset: 'today' | 'week' | 'month' | 'last_month') => {
    const range = getPresetDateRange(preset);
    setActivePreset(preset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  };

  const filteredShifts = useMemo(() => {
    const list = bundle?.shifts || [];
    const q = shiftQuery.trim().toLowerCase();
    return list.filter((shift) => {
      if (shiftStatusFilter !== 'ALL' && shift.status !== shiftStatusFilter) return false;
      if (!q) return true;
      return (
        shift.operator_name.toLowerCase().includes(q) ||
        shift.variance_status.toLowerCase().includes(q) ||
        formatJakartaDateTime(shift.start_time).toLowerCase().includes(q)
      );
    });
  }, [bundle?.shifts, shiftStatusFilter, shiftQuery]);

  useEffect(() => {
    setShiftPage(1);
  }, [shiftStatusFilter, shiftQuery]);

  const paginatedShifts = useMemo(
    () => paginateItems(filteredShifts, shiftPage, PAGE_SIZE),
    [filteredShifts, shiftPage]
  );

  const payrollRows = bundle?.payrollRows || [];
  const paginatedPayroll = useMemo(
    () => paginateItems(payrollRows, payrollPage, PAGE_SIZE),
    [payrollRows, payrollPage]
  );

  const handleDownloadXlsx = () => {
    if (!bundle) return;
    downloadReportWorkbookXlsx(bundle, therapists);
  };

  const handleDownloadCsv = (kind: 'transactions' | 'payroll' | 'petty_cash' | 'shifts') => {
    if (!bundle) return;
    const sheets = buildPeriodReportSheets(bundle, therapists);
    const suffix = `${bundle.startDate}_sd_${bundle.endDate}.csv`;
    if (kind === 'transactions') {
      downloadSheetAsCsv(sheets.transactionsSheet, `transaksi-goat-barber_${suffix}`);
    } else if (kind === 'payroll') {
      downloadSheetAsCsv(sheets.payrollSheet, `komisi-tip-kapster_${suffix}`);
    } else if (kind === 'petty_cash') {
      downloadSheetAsCsv(sheets.pettyCashSheet, `kas-keluar_${suffix}`);
    } else {
      downloadSheetAsCsv(sheets.shiftsSheet, `rekap-shift_${suffix}`);
    }
  };

  const varianceBadgeClass = (status: ShiftArchiveRow['variance_status']) => {
    if (status === 'Pas') return 'bg-success-soft text-success-ink border-success-border';
    if (status === 'Lebih') return 'bg-brand-soft text-ink-accent border-border-brand-soft';
    if (status === 'Kurang') return 'bg-danger-soft text-danger-ink border-danger-border';
    return 'bg-warning-soft text-warning-ink border-warning-border';
  };

  const formatSignedRupiah = (value: number) => {
    if (value === 0) return 'Rp 0';
    const prefix = value > 0 ? '+ Rp ' : '- Rp ';
    return `${prefix}${Math.abs(value).toLocaleString('id-ID')}`;
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header & Filter Periode */}
      <div className="bg-surface border border-border rounded-2xl p-5 shadow-premium-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-ink flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-brand-text" />
              Laporan &amp; Rekap Shift Lama
            </h2>
            <p className="text-xs text-ink-muted font-medium mt-0.5">
              Unduh file Excel (.xlsx) atau CSV untuk tutup buku, audit selisih laci shift, dan hitung gaji kapster.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {([
              { key: 'today', label: 'Hari Ini' },
              { key: 'week', label: '7 Hari' },
              { key: 'month', label: 'Bulan Ini' },
              { key: 'last_month', label: 'Bulan Lalu' },
            ] as const).map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => applyPreset(p.key)}
                className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                  activePreset === p.key
                    ? 'bg-[#0089CB] text-white border-[#0089CB]'
                    : 'bg-surface-dim text-ink-muted border-border hover:text-ink'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              Dari Tanggal (WIB)
            </label>
            <input
              type="date"
              value={startDate}
              max={endDate}
              onChange={(e) => {
                setActivePreset('custom');
                setStartDate(e.target.value);
              }}
              className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs font-mono font-bold text-ink focus:outline-none focus:border-[#0089CB]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              Sampai Tanggal (WIB)
            </label>
            <input
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => {
                setActivePreset('custom');
                setEndDate(e.target.value);
              }}
              className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs font-mono font-bold text-ink focus:outline-none focus:border-[#0089CB]"
            />
          </div>

          <button
            type="button"
            disabled={!isOnline || isLoading}
            onClick={() => loadReport(startDate, endDate)}
            className="min-h-[48px] px-4 rounded-xl bg-surface-dim hover:bg-surface-hover border border-border text-ink-body text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            Muat Ulang Periode
          </button>
        </div>
      </div>

      {!isOnline && (
        <div className="bg-surface-dim border border-border rounded-2xl p-4 text-xs font-semibold text-ink-muted flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-brand-text shrink-0" />
          <span>Mode offline: laporan periode dan arsip shift memerlukan koneksi internet ke Supabase.</span>
        </div>
      )}

      {loadError && (
        <div className="bg-danger-soft border border-danger-border rounded-2xl p-4 text-xs font-bold text-danger-ink flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      <div className="bg-surface border border-border rounded-2xl p-5 shadow-premium-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-ink flex items-center gap-2">
              <Download className="w-4 h-4 text-brand-text" />
              Unduh Laporan Tutup Buku
            </h3>
            <p className="text-[11px] text-ink-muted font-medium mt-0.5">
              Excel (.xlsx) berisi 5 sheet lengkap (Ringkasan, Komisi &amp; Tip Kapster, Rekap Shift, Transaksi, Kas Keluar).
            </p>
          </div>

          <button
            type="button"
            disabled={!bundle || isLoading}
            onClick={handleDownloadXlsx}
            className="min-h-[48px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold tracking-wider flex items-center justify-center gap-2 shadow-premium-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Unduh Laporan (.xlsx)
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {([
            { key: 'payroll', label: 'Komisi & Tip (.csv)' },
            { key: 'shifts', label: 'Rekap Shift (.csv)' },
            { key: 'transactions', label: 'Transaksi (.csv)' },
            { key: 'petty_cash', label: 'Kas Keluar (.csv)' },
          ] as const).map((item) => (
            <button
              key={item.key}
              type="button"
              disabled={!bundle || isLoading}
              onClick={() => handleDownloadCsv(item.key)}
              className="min-h-[48px] px-3.5 rounded-xl bg-surface-dim hover:bg-brand-soft border border-border hover:border-border-brand-soft text-ink-body hover:text-ink-accent text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Ringkasan KPI Periode */}
      {bundle && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-surface border border-border rounded-2xl p-4 shadow-premium-sm">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
              Omset Net ({bundle.summary.doneTxCount} tx)
            </span>
            <span className="text-base font-extrabold text-ink font-mono mt-1 block">
              Rp {bundle.summary.netRevenue.toLocaleString('id-ID')}
            </span>
            <span className="text-[10px] text-ink-muted font-semibold mt-0.5 block">
              Void: {bundle.summary.voidedTxCount} transaksi
            </span>
          </div>

          <div className="bg-brand-soft border border-border-brand-soft rounded-2xl p-4 shadow-premium-sm">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-accent block">
              Komisi &amp; Tip Kapster
            </span>
            <span className="text-base font-extrabold text-brand-text font-mono mt-1 block">
              Rp {bundle.summary.totalCommission.toLocaleString('id-ID')}
            </span>
            <span className="text-[10px] text-ink-muted font-semibold mt-0.5 block">
              Tip: Rp {bundle.summary.totalTips.toLocaleString('id-ID')} (Non-tunai Rp {bundle.summary.totalTipsNonCash.toLocaleString('id-ID')})
            </span>
          </div>

          <div className="bg-warning-soft border border-warning-border rounded-2xl p-4 shadow-premium-sm">
            <span className="text-[10px] font-bold uppercase tracking-wider text-warning-ink block">
              Total Kas Keluar
            </span>
            <span className="text-base font-extrabold text-ink font-mono mt-1 block">
              Rp {bundle.summary.totalPettyCash.toLocaleString('id-ID')}
            </span>
            <span className="text-[10px] text-ink-muted font-semibold mt-0.5 block">
              {bundle.expenses.length} catatan petty cash
            </span>
          </div>

          <div className="bg-surface border border-border rounded-2xl p-4 shadow-premium-sm">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
              Akumulasi Selisih Shift ({bundle.summary.closedShiftCount})
            </span>
            <span
              className={`text-base font-extrabold font-mono mt-1 block ${
                bundle.summary.totalShiftVariance < 0
                  ? 'text-danger-ink'
                  : bundle.summary.totalShiftVariance > 0
                    ? 'text-brand-text'
                    : 'text-success-ink'
              }`}
            >
              {formatSignedRupiah(bundle.summary.totalShiftVariance)}
            </span>
            <span className="text-[10px] text-ink-muted font-semibold mt-0.5 block">
              Dari shift berstatus Tutup
            </span>
          </div>
        </div>
      )}

      {/* Switcher Pratinjau: Rekap Shift Lama vs Komisi & Tip Kapster */}
      <div className="flex gap-2 bg-surface p-1.5 rounded-2xl border border-border shadow-premium-sm">
        <button
          type="button"
          onClick={() => setActiveSection('shifts')}
          className={`flex-1 min-h-[48px] px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
            activeSection === 'shifts'
              ? 'bg-[#0089CB] text-white shadow-premium-sm'
              : 'text-ink-muted hover:text-ink hover:bg-surface-dim'
          }`}
        >
          <History className="w-4 h-4" />
          Rekap Shift Lama ({bundle?.shifts.length ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('payroll')}
          className={`flex-1 min-h-[48px] px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
            activeSection === 'payroll'
              ? 'bg-[#0089CB] text-white shadow-premium-sm'
              : 'text-ink-muted hover:text-ink hover:bg-surface-dim'
          }`}
        >
          <Scissors className="w-4 h-4" />
          Rekap Hitung Gaji &amp; Tip ({bundle?.payrollRows.length ?? 0})
        </button>
      </div>

      {isLoading ? (
        <div className="bg-surface border border-border rounded-2xl p-12 text-center space-y-3">
          <RefreshCw className="w-6 h-6 animate-spin text-brand-text mx-auto" />
          <p className="text-xs font-semibold text-ink-muted">Menyiapkan laporan periode...</p>
        </div>
      ) : activeSection === 'shifts' ? (
        <div className="bg-surface border border-border rounded-2xl p-5 shadow-premium-sm space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={shiftQuery}
                onChange={(e) => setShiftQuery(e.target.value)}
                placeholder="Cari operator shift, tanggal, atau status selisih..."
                className="w-full min-h-[48px] pl-10 pr-4 bg-surface-dim border border-border rounded-xl text-xs text-ink focus:outline-none focus:border-[#0089CB]"
              />
            </div>

            <div className="flex gap-1 bg-surface-dim p-1 rounded-xl border border-border shrink-0">
              {([
                { key: 'ALL', label: 'Semua' },
                { key: 'Closed', label: 'Tutup' },
                { key: 'Open', label: 'Aktif' },
              ] as const).map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setShiftStatusFilter(st.key)}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    shiftStatusFilter === st.key
                      ? 'bg-surface text-ink-accent border border-border/60 shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {filteredShifts.length === 0 ? (
            <p className="text-xs text-ink-muted font-medium py-8 text-center">
              Tidak ada data shift pada periode ini.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="overflow-x-auto border border-border rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-dim/50 border-b border-border text-ink-muted text-[10px] uppercase">
                      <th className="py-3 px-3.5 font-bold">Waktu Buka / Tutup</th>
                      <th className="py-3 px-3.5 font-bold">Operator</th>
                      <th className="py-3 px-3.5 font-bold text-right">Tunai / Keluar</th>
                      <th className="py-3 px-3.5 font-bold text-right">Ekspektasi</th>
                      <th className="py-3 px-3.5 font-bold text-right">Aktual</th>
                      <th className="py-3 px-3.5 font-bold text-right">Selisih</th>
                      <th className="py-3 px-3.5 font-bold text-center">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {paginatedShifts.items.map((shift) => (
                      <tr key={shift.id} className="hover:bg-surface-dim/30 transition-colors">
                        <td className="py-3 px-3.5 font-mono text-[11px] whitespace-nowrap">
                          <span className="font-bold text-ink block">{formatJakartaDateTime(shift.start_time)}</span>
                          <span className="text-ink-muted text-[10px]">
                            {shift.end_time ? `Tutup: ${formatJakartaDateTime(shift.end_time)}` : 'Masih aktif'}
                          </span>
                        </td>
                        <td className="py-3 px-3.5">
                          <span className="font-bold text-ink block">{shift.operator_name}</span>
                          <span className="text-[10px] text-ink-muted">{shift.transaction_count} transaksi</span>
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono whitespace-nowrap">
                          <span className="text-success-ink font-semibold block">
                            +Rp {shift.cash_sales.toLocaleString('id-ID')}
                          </span>
                          {shift.petty_cash_out > 0 && (
                            <span className="text-danger-ink text-[10px] font-semibold">
                              -Rp {shift.petty_cash_out.toLocaleString('id-ID')}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono font-semibold text-ink whitespace-nowrap">
                          Rp {shift.expected_cash.toLocaleString('id-ID')}
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono font-semibold text-ink whitespace-nowrap">
                          {shift.actual_cash !== null
                            ? `Rp ${shift.actual_cash.toLocaleString('id-ID')}`
                            : '-'}
                        </td>
                        <td className="py-3 px-3.5 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${varianceBadgeClass(
                              shift.variance_status
                            )}`}
                          >
                            {shift.variance !== null
                              ? `${shift.variance_status} (${formatSignedRupiah(shift.variance)})`
                              : shift.variance_status}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => setSelectedShift(shift)}
                            className="min-h-[40px] px-3 rounded-xl bg-surface-dim hover:bg-brand-soft border border-border text-ink-body hover:text-ink-accent text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Rincian
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Pagination
                currentPage={paginatedShifts.currentPage}
                totalItems={filteredShifts.length}
                pageSize={PAGE_SIZE}
                onPageChange={setShiftPage}
                itemLabel="shift"
              />
            </div>
          )}
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-2xl p-5 shadow-premium-sm space-y-3">
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink">
              Rekap Gaji, Komisi &amp; Tip per Kapster ({startDate} s/d {endDate})
            </h3>
            <p className="text-[11px] text-ink-muted font-medium mt-0.5">
              Kolom Total menjumlahkan Komisi, Tip Tunai dan Non-Tunai per kapster.
            </p>
          </div>

          <div className="overflow-x-auto border border-border rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-dim/50 border-b border-border text-ink-muted text-[10px] uppercase">
                  <th className="py-3 px-3.5 font-bold">Kapster</th>
                  <th className="py-3 px-3.5 font-bold text-center">Tarif</th>
                  <th className="py-3 px-3.5 font-bold text-right">Layanan</th>
                  <th className="py-3 px-3.5 font-bold text-right">Omset Layanan</th>
                  <th className="py-3 px-3.5 font-bold text-right">Komisi</th>
                  <th className="py-3 px-3.5 font-bold text-right">Tip Tunai</th>
                  <th className="py-3 px-3.5 font-bold text-right">Tip Non-Tunai</th>
                  <th className="py-3 px-3.5 font-bold text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {paginatedPayroll.items.length > 0 ? (
                  paginatedPayroll.items.map((row) => (
                    <tr key={row.therapistId} className="hover:bg-surface-dim/30">
                      <td className="py-3 px-3.5 font-bold text-ink">{row.therapistName}</td>
                      <td className="py-3 px-3.5 text-center font-mono font-bold text-ink-accent">
                        {row.commissionRate}%
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono text-ink">{row.serviceCount}</td>
                      <td className="py-3 px-3.5 text-right font-mono text-ink-body whitespace-nowrap">
                        Rp {row.serviceRevenue.toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono font-bold text-ink whitespace-nowrap">
                        Rp {row.commissionTotal.toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono text-ink-body whitespace-nowrap">
                        Rp {row.tipCashTotal.toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono text-ink-body whitespace-nowrap">
                        Rp {row.tipNonCashTotal.toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono font-extrabold text-brand-text whitespace-nowrap">
                        Rp {row.totalPayout.toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-xs text-ink-muted">
                      Belum ada data kapster untuk periode ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={paginatedPayroll.currentPage}
            totalItems={payrollRows.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPayrollPage}
            itemLabel="kapster"
          />
        </div>
      )}

      {/* Modal Detail Shift */}
      {selectedShift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[#0D2430]/50 backdrop-blur-xs"
            onClick={() => setSelectedShift(null)}
          />
          <div className="relative bg-surface text-ink max-w-lg w-full rounded-2xl p-6 shadow-premium-lg border border-border z-10 max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-ink">Detail Rekap Shift</h3>
                <p className="text-[11px] text-ink-muted font-mono">
                  {selectedShift.operator_name} · ID #{selectedShift.id.slice(0, 8).toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedShift(null)}
                className="min-w-[44px] min-h-[44px] rounded-full hover:bg-surface-dim flex items-center justify-center text-ink-muted cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-surface-dim border border-border rounded-xl p-4 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-ink-muted">Waktu Buka</span>
                <span className="font-mono font-bold">{formatJakartaDateTime(selectedShift.start_time)} WIB</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Waktu Tutup</span>
                <span className="font-mono font-bold">
                  {selectedShift.end_time ? `${formatJakartaDateTime(selectedShift.end_time)} WIB` : 'Masih Aktif'}
                </span>
              </div>
              <div className="flex justify-between border-t border-border pt-2">
                <span className="text-ink-muted">Modal Awal</span>
                <span className="font-mono font-bold">Rp {selectedShift.starting_cash.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Penjualan Cash</span>
                <span className="font-mono font-bold text-success-ink">+ Rp {selectedShift.cash_sales.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Penjualan QRIS</span>
                <span className="font-mono font-semibold">Rp {selectedShift.qris_sales.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Penjualan Bank Transfer</span>
                <span className="font-mono font-semibold">Rp {selectedShift.transfer_sales.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Kas Keluar Shift</span>
                <span className="font-mono font-bold text-danger-ink">- Rp {selectedShift.petty_cash_out.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2">
                <span className="font-bold">Ekspektasi Uang Laci</span>
                <span className="font-mono font-extrabold text-brand-text">
                  Rp {selectedShift.expected_cash.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold">Uang Fisik Aktual</span>
                <span className="font-mono font-extrabold">
                  {selectedShift.actual_cash !== null
                    ? `Rp ${selectedShift.actual_cash.toLocaleString('id-ID')}`
                    : '-'}
                </span>
              </div>
              <div className="flex justify-between items-center pt-1">
                <span className="font-bold">Selisih Laci</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${varianceBadgeClass(
                    selectedShift.variance_status
                  )}`}
                >
                  {selectedShift.variance !== null
                    ? `${selectedShift.variance_status} (${formatSignedRupiah(selectedShift.variance)})`
                    : selectedShift.variance_status}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-ink">
                Rincian Kas Keluar Shift ({selectedShift.expenses.length})
              </h4>
              {selectedShift.expenses.length === 0 ? (
                <p className="text-xs text-ink-muted">Tidak ada kas keluar pada shift ini.</p>
              ) : (
                <div className="space-y-2">
                  {selectedShift.expenses.map((exp) => (
                    <div
                      key={exp.id}
                      className="bg-surface-dim border border-border rounded-xl p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase text-warning-ink block">{exp.category}</span>
                        <span className="font-semibold text-ink break-words">{exp.description}</span>
                      </div>
                      <span className="font-mono font-bold text-danger-ink whitespace-nowrap">
                        - Rp {exp.amount.toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
