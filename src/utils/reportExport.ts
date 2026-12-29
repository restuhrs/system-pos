import { BarberTip, CashShift, Customer, PettyCashExpense, Therapist, Treatment } from '../types';
import { calculateItemCommission, formatReceiptNumber, sanitizeCommissionRate } from './posCalculations';
import { getTodayJakartaDateKey } from './walkinQueue';
import { buildXlsxBlob, sanitizeSpreadsheetText, XlsxCellValue, XlsxSheetInput } from './xlsxWriter';

export interface ReportTransactionItem {
  service_id: string;
  service_name: string;
  quantity: number;
  price_at_sale: number;
  therapist_id: string | null;
  therapist_name: string | null;
  commission_rate: number;
  commission_amount: number;
}

export interface ReportTransactionRow {
  id: string;
  receipt_number: string;
  created_at: string;
  status: 'Done' | 'Voided';
  payment_method: 'Cash' | 'QRIS' | 'Bank Transfer';
  source: 'Booking' | 'Walk-in';
  customer_name: string;
  subtotal: number;
  discount_amount: number;
  total_amount: number;
  cash_received: number | null;
  shift_id: string | null;
  void_reason: string | null;
  items: ReportTransactionItem[];
}

export interface BarberPayrollRow {
  therapistId: string;
  therapistName: string;
  commissionRate: number;
  serviceCount: number;
  serviceRevenue: number;
  commissionTotal: number;
  tipCashTotal: number;
  tipNonCashTotal: number;
  tipTotal: number;
  totalPayout: number; // Komisi + Tip Tunai + Tip Non-Tunai
}

export type ShiftVarianceStatus = 'Pas' | 'Lebih' | 'Kurang' | 'Terbuka';

export interface ShiftArchiveRow {
  id: string;
  operator_name: string;
  status: 'Open' | 'Closed';
  start_time: string;
  end_time: string | null;
  starting_cash: number;
  cash_sales: number;
  qris_sales: number;
  transfer_sales: number;
  total_sales: number;
  transaction_count: number;
  petty_cash_out: number;
  expected_cash: number;
  actual_cash: number | null;
  variance: number | null;
  variance_status: ShiftVarianceStatus;
  expenses: PettyCashExpense[];
}

export interface PeriodReportBundle {
  startDate: string; // YYYY-MM-DD (WIB)
  endDate: string;   // YYYY-MM-DD (WIB)
  transactions: ReportTransactionRow[];
  tips: BarberTip[];
  expenses: PettyCashExpense[];
  shifts: ShiftArchiveRow[];
  payrollRows: BarberPayrollRow[];
  summary: {
    doneTxCount: number;
    voidedTxCount: number;
    netRevenue: number;
    cashRevenue: number;
    qrisRevenue: number;
    transferRevenue: number;
    totalCommission: number;
    totalTips: number;
    totalTipsCash: number;
    totalTipsNonCash: number;
    totalPettyCash: number;
    closedShiftCount: number;
    totalShiftVariance: number;
  };
}

export function formatJakartaDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const datePart = d.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timePart = d
    .toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    .replace(/\./g, ':');
  return `${datePart} ${timePart}`;
}

export function getPresetDateRange(
  preset: 'today' | 'week' | 'month' | 'last_month',
  now: Date = new Date()
): { startDate: string; endDate: string } {
  const todayKey = getTodayJakartaDateKey(now);
  const [yStr, mStr, dStr] = todayKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);

  if (preset === 'today') {
    return { startDate: todayKey, endDate: todayKey };
  }
  if (preset === 'week') {
    const start = new Date(Date.UTC(year, month - 1, day - 6));
    const startKey = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}-${String(start.getUTCDate()).padStart(2, '0')}`;
    return { startDate: startKey, endDate: todayKey };
  }
  if (preset === 'month') {
    return { startDate: `${yStr}-${mStr}-01`, endDate: todayKey };
  }
  // last_month
  const prevMonthEnd = new Date(Date.UTC(year, month - 1, 0));
  const py = prevMonthEnd.getUTCFullYear();
  const pm = String(prevMonthEnd.getUTCMonth() + 1).padStart(2, '0');
  const pd = String(prevMonthEnd.getUTCDate()).padStart(2, '0');
  return { startDate: `${py}-${pm}-01`, endDate: `${py}-${pm}-${pd}` };
}

/** Bangun string CSV (UTF-8 BOM + pemisah titik koma ';' untuk Excel Indonesia + proteksi formula injection). */
export function buildCsvContent(
  headers: string[],
  rows: XlsxCellValue[][],
  delimiter: ';' | ',' = ';'
): string {
  const needsQuotePattern = delimiter === ';' ? /[;"\r\n]/ : /[,"\r\n]/;

  const encodeCell = (value: XlsxCellValue): string => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
    if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
    const safe = sanitizeSpreadsheetText(String(value));
    if (needsQuotePattern.test(safe)) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };

  const lines = [
    headers.map(encodeCell).join(delimiter),
    ...rows.map((row) => row.map(encodeCell).join(delimiter)),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

/** Gabungkan komisi layanan selesai + tip kapster (tunai/non-tunai) untuk hitung gaji periode. */
export function buildBarberPayrollRows(
  transactions: ReportTransactionRow[],
  tips: BarberTip[],
  therapists: Therapist[]
): BarberPayrollRow[] {
  const rowMap = new Map<string, BarberPayrollRow>();

  for (const barber of therapists) {
    rowMap.set(barber.id, {
      therapistId: barber.id,
      therapistName: barber.nama,
      commissionRate: sanitizeCommissionRate(barber.commission_rate),
      serviceCount: 0,
      serviceRevenue: 0,
      commissionTotal: 0,
      tipCashTotal: 0,
      tipNonCashTotal: 0,
      tipTotal: 0,
      totalPayout: 0,
    });
  }

  const ensureRow = (id: string, fallbackName?: string | null, fallbackRate?: number) => {
    let row = rowMap.get(id);
    if (!row) {
      row = {
        therapistId: id,
        therapistName: fallbackName || 'Kapster',
        commissionRate: sanitizeCommissionRate(fallbackRate),
        serviceCount: 0,
        serviceRevenue: 0,
        commissionTotal: 0,
        tipCashTotal: 0,
        tipNonCashTotal: 0,
        tipTotal: 0,
        totalPayout: 0,
      };
      rowMap.set(id, row);
    }
    return row;
  };

  for (const tx of transactions) {
    if (tx.status !== 'Done') continue;
    for (const item of tx.items) {
      if (!item.therapist_id) continue;
      const row = ensureRow(item.therapist_id, item.therapist_name, item.commission_rate);
      const qty = Math.max(1, item.quantity);
      const gross = Math.max(0, Math.round(item.price_at_sale * qty));
      const rate = item.commission_rate > 0 ? item.commission_rate : row.commissionRate;
      const commission =
        item.commission_amount > 0
          ? Math.round(item.commission_amount)
          : calculateItemCommission(item.price_at_sale, qty, rate);

      row.serviceCount += qty;
      row.serviceRevenue += gross;
      row.commissionTotal += commission;
    }
  }

  for (const tip of tips) {
    if (!tip.therapist_id) continue;
    const amount = Math.max(0, Math.round(Number(tip.amount) || 0));
    if (amount <= 0) continue;
    const row = ensureRow(tip.therapist_id);
    row.tipTotal += amount;
    if (tip.payment_method === 'Cash') {
      row.tipCashTotal += amount;
    } else {
      row.tipNonCashTotal += amount;
    }
  }

  const rows = Array.from(rowMap.values()).map((row) => ({
    ...row,
    totalPayout: row.commissionTotal + row.tipTotal,
  }));

  return rows.sort(
    (a, b) =>
      b.commissionTotal + b.tipTotal - (a.commissionTotal + a.tipTotal) ||
      a.therapistName.localeCompare(b.therapistName)
  );
}

/** Hitung rekap rinci setiap shift (penjualan per metode, kas keluar, ekspektasi, aktual, selisih). */
export function buildShiftArchiveRows(
  rawShifts: CashShift[],
  transactions: ReportTransactionRow[],
  expenses: PettyCashExpense[]
): ShiftArchiveRow[] {
  const txByShift = new Map<string, ReportTransactionRow[]>();
  for (const tx of transactions) {
    if (tx.status !== 'Done' || !tx.shift_id) continue;
    const list = txByShift.get(tx.shift_id) || [];
    list.push(tx);
    txByShift.set(tx.shift_id, list);
  }

  const expByShift = new Map<string, PettyCashExpense[]>();
  for (const exp of expenses) {
    if (!exp.shift_id) continue;
    const list = expByShift.get(exp.shift_id) || [];
    list.push(exp);
    expByShift.set(exp.shift_id, list);
  }

  return [...rawShifts]
    .sort((a, b) => {
      const ta = new Date(a.start_time || a.created_at || 0).getTime();
      const tb = new Date(b.start_time || b.created_at || 0).getTime();
      return tb - ta;
    })
    .map((shift) => {
      const shiftTxs = txByShift.get(shift.id) || [];
      const shiftExps = expByShift.get(shift.id) || [];

      let cashSales = 0;
      let qrisSales = 0;
      let transferSales = 0;
      for (const tx of shiftTxs) {
        if (tx.payment_method === 'Cash') cashSales += tx.total_amount;
        else if (tx.payment_method === 'QRIS') qrisSales += tx.total_amount;
        else transferSales += tx.total_amount;
      }

      const startingCash = Math.max(0, Math.round(Number(shift.starting_cash) || 0));
      const pettyCashOut = Math.round(shiftExps.reduce((sum, e) => sum + Math.max(0, Number(e.amount) || 0), 0));
      const computedExpected = Math.max(0, Math.round(startingCash + cashSales - pettyCashOut));
      const storedExpected = Number(shift.expected_cash);
      const expectedCash =
        shift.status === 'Closed' && Number.isFinite(storedExpected) && storedExpected >= 0
          ? Math.round(storedExpected)
          : computedExpected;

      const actualCash =
        shift.actual_cash === null || shift.actual_cash === undefined
          ? null
          : Math.max(0, Math.round(Number(shift.actual_cash) || 0));

      const variance = shift.status === 'Closed' && actualCash !== null ? actualCash - expectedCash : null;
      const varianceStatus: ShiftVarianceStatus =
        shift.status !== 'Closed' || variance === null
          ? 'Terbuka'
          : variance === 0
            ? 'Pas'
            : variance > 0
              ? 'Lebih'
              : 'Kurang';

      return {
        id: shift.id,
        operator_name: shift.operator_name || 'Kasir',
        status: shift.status === 'Closed' ? 'Closed' : 'Open',
        start_time: shift.start_time || shift.created_at || new Date().toISOString(),
        end_time: shift.end_time || null,
        starting_cash: startingCash,
        cash_sales: cashSales,
        qris_sales: qrisSales,
        transfer_sales: transferSales,
        total_sales: cashSales + qrisSales + transferSales,
        transaction_count: shiftTxs.length,
        petty_cash_out: pettyCashOut,
        expected_cash: expectedCash,
        actual_cash: actualCash,
        variance,
        variance_status: varianceStatus,
        expenses: shiftExps,
      };
    });
}

export function buildPeriodReportSheets(
  bundle: PeriodReportBundle,
  therapists: Therapist[]
): {
  summarySheet: XlsxSheetInput;
  transactionsSheet: XlsxSheetInput;
  payrollSheet: XlsxSheetInput;
  pettyCashSheet: XlsxSheetInput;
  shiftsSheet: XlsxSheetInput;
} {
  const therapistMap = new Map(therapists.map((t) => [t.id, t.nama]));
  const { summary } = bundle;

  const summarySheet: XlsxSheetInput = {
    name: 'Ringkasan',
    headers: ['Metrik Tutup Buku', 'Nilai'],
    rows: [
      ['Periode Laporan (WIB)', `${bundle.startDate} s/d ${bundle.endDate}`],
      ['Transaksi Sukses', summary.doneTxCount],
      ['Transaksi Void', summary.voidedTxCount],
      ['Omset Net (Rp)', summary.netRevenue],
      ['Penjualan Cash (Rp)', summary.cashRevenue],
      ['Penjualan QRIS (Rp)', summary.qrisRevenue],
      ['Penjualan Bank Transfer (Rp)', summary.transferRevenue],
      ['Total Komisi Kapster (Rp)', summary.totalCommission],
      ['Total Tip Kapster (Rp)', summary.totalTips],
      ['Tip Tunai (Rp)', summary.totalTipsCash],
      ['Tip Non-Tunai / Titip Toko (Rp)', summary.totalTipsNonCash],
      ['Total Kas Keluar / Petty Cash (Rp)', summary.totalPettyCash],
      ['Jumlah Shift Selesai', summary.closedShiftCount],
      ['Akumulasi Selisih Laci Shift (Rp)', summary.totalShiftVariance],
    ],
  };

  const transactionsSheet: XlsxSheetInput = {
    name: 'Transaksi',
    headers: [
      'No. Nota',
      'Waktu (WIB)',
      'Pelanggan',
      'Sumber',
      'Metode Bayar',
      'Status',
      'Rincian Layanan/Produk',
      'Subtotal (Rp)',
      'Diskon (Rp)',
      'Total (Rp)',
      'Uang Diterima (Rp)',
      'Alasan Void',
    ],
    rows: bundle.transactions.map((tx) => [
      tx.receipt_number,
      formatJakartaDateTime(tx.created_at),
      tx.customer_name,
      tx.source,
      tx.payment_method,
      tx.status === 'Voided' ? 'Void' : 'Sukses',
      tx.items
        .map((i) => `${i.service_name} x${i.quantity}${i.therapist_name ? ` (${i.therapist_name})` : ''}`)
        .join(' | '),
      tx.subtotal,
      tx.discount_amount,
      tx.total_amount,
      tx.cash_received ?? '',
      tx.void_reason || '',
    ]),
  };

  const payrollSheet: XlsxSheetInput = {
    name: 'Komisi_Tip_Kapster',
    headers: [
      'Nama Kapster',
      'Tarif Komisi (%)',
      'Jumlah Layanan',
      'Omset Layanan (Rp)',
      'Total Komisi (Rp)',
      'Tip Tunai (Rp)',
      'Tip Non-Tunai (Rp)',
      'Total Tip (Rp)',
      'Total Komisi + Tip (Rp)',
    ],
    rows: bundle.payrollRows.map((row) => [
      row.therapistName,
      row.commissionRate,
      row.serviceCount,
      row.serviceRevenue,
      row.commissionTotal,
      row.tipCashTotal,
      row.tipNonCashTotal,
      row.tipTotal,
      row.totalPayout,
    ]),
  };

  const pettyCashSheet: XlsxSheetInput = {
    name: 'Kas_Keluar',
    headers: ['Waktu (WIB)', 'Operator', 'Kategori', 'Keterangan', 'Nominal (Rp)', 'ID Shift'],
    rows: bundle.expenses.map((exp) => [
      formatJakartaDateTime(exp.created_at),
      exp.operator_name || '-',
      exp.category,
      exp.description,
      exp.amount,
      exp.shift_id.slice(0, 8).toUpperCase(),
    ]),
  };

  const shiftsSheet: XlsxSheetInput = {
    name: 'Rekap_Shift',
    headers: [
      'Waktu Buka (WIB)',
      'Waktu Tutup (WIB)',
      'Operator',
      'Status',
      'Jumlah Transaksi',
      'Modal Awal (Rp)',
      'Penjualan Cash (Rp)',
      'Penjualan QRIS (Rp)',
      'Penjualan Transfer (Rp)',
      'Kas Keluar Shift (Rp)',
      'Ekspektasi Laci (Rp)',
      'Aktual Laci (Rp)',
      'Selisih Laci (Rp)',
      'Keterangan Selisih',
    ],
    rows: bundle.shifts.map((shift) => [
      formatJakartaDateTime(shift.start_time),
      formatJakartaDateTime(shift.end_time),
      shift.operator_name,
      shift.status === 'Closed' ? 'Tutup' : 'Aktif',
      shift.transaction_count,
      shift.starting_cash,
      shift.cash_sales,
      shift.qris_sales,
      shift.transfer_sales,
      shift.petty_cash_out,
      shift.expected_cash,
      shift.actual_cash ?? '',
      shift.variance ?? '',
      shift.variance_status,
    ]),
  };

  // Tambah referensi nama kapster jika tip ada di sheet terpisah? Sudah tergabung di Komisi_Tip_Kapster;
  // pastikan unused map tidak dibiarkan sia-sia bila dibutuhkan nanti.
  void therapistMap;

  return {
    summarySheet,
    transactionsSheet,
    payrollSheet,
    pettyCashSheet,
    shiftsSheet,
  };
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSheetAsCsv(sheet: XlsxSheetInput, filename: string): void {
  const csv = buildCsvContent(sheet.headers, sheet.rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerFileDownload(blob, filename);
}

export function downloadReportWorkbookXlsx(
  bundle: PeriodReportBundle,
  therapists: Therapist[]
): void {
  const { summarySheet, transactionsSheet, payrollSheet, pettyCashSheet, shiftsSheet } =
    buildPeriodReportSheets(bundle, therapists);
  const blob = buildXlsxBlob([
    summarySheet,
    payrollSheet,
    shiftsSheet,
    transactionsSheet,
    pettyCashSheet,
  ]);
  triggerFileDownload(
    blob,
    `laporan-goat-barber_${bundle.startDate}_sd_${bundle.endDate}.xlsx`
  );
}

export async function fetchPeriodReportBundle(params: {
  startDate: string; // YYYY-MM-DD (WIB)
  endDate: string;   // YYYY-MM-DD (WIB)
  treatments: Treatment[];
  therapists: Therapist[];
  customers: Customer[];
}): Promise<PeriodReportBundle> {
  const { startDate, endDate, treatments, therapists, customers } = params;
  const startIso = `${startDate}T00:00:00+07:00`;
  const endIso = `${endDate}T23:59:59.999+07:00`;

  const { supabase } = await import('../lib/supabaseClient');

  const [txRes, tipsRes, expRes, shiftsRes] = await Promise.all([
    supabase
      .from('transactions')
      .select(`
        id,
        created_at,
        status,
        payment_method,
        total_amount,
        cash_received,
        discount_amount,
        customer_id,
        customer_name,
        appointment_id,
        walkin_id,
        shift_id,
        void_reason,
        transaction_items (
          service_id,
          quantity,
          price_at_sale,
          therapist_id,
          commission_rate,
          commission_amount
        )
      `)
      .in('status', ['Done', 'Voided'])
      .gte('created_at', startIso)
      .lte('created_at', endIso)
      .order('created_at', { ascending: false }),
    supabase
      .from('barber_tips')
      .select('id, therapist_id, shift_id, amount, payment_method, notes, recorded_by, operator_name, created_at')
      .gte('created_at', startIso)
      .lte('created_at', endIso)
      .order('created_at', { ascending: false }),
    supabase
      .from('petty_cash_expenses')
      .select('id, shift_id, category, amount, description, recorded_by, operator_name, created_at')
      .gte('created_at', startIso)
      .lte('created_at', endIso)
      .order('created_at', { ascending: false }),
    supabase
      .from('cash_shifts')
      .select('id, cashier_id, operator_name, starting_cash, expected_cash, actual_cash, status, start_time, end_time')
      .gte('start_time', startIso)
      .lte('start_time', endIso)
      .order('start_time', { ascending: false }),
  ]);

  if (txRes.error) throw txRes.error;
  if (tipsRes.error) throw tipsRes.error;
  if (expRes.error) throw expRes.error;
  if (shiftsRes.error) throw shiftsRes.error;

  const treatmentMap = new Map(treatments.map((t) => [t.id, t]));
  const therapistMap = new Map(therapists.map((t) => [t.id, t]));
  const customerMap = new Map(customers.map((c) => [c.id, c]));

  const transactions: ReportTransactionRow[] = (txRes.data || []).map((row: any) => {
    const rawItems = Array.isArray(row.transaction_items) ? row.transaction_items : [];
    const items: ReportTransactionItem[] = rawItems.map((item: any) => {
      const svc = treatmentMap.get(item.service_id);
      const barber = item.therapist_id ? therapistMap.get(item.therapist_id) : undefined;
      const qty = Math.max(1, Number(item.quantity) || 1);
      const price = Math.max(0, Math.round(Number(item.price_at_sale) || 0));
      const rate = sanitizeCommissionRate(item.commission_rate ?? barber?.commission_rate);
      const comm =
        Number(item.commission_amount) > 0
          ? Math.round(Number(item.commission_amount))
          : item.therapist_id
            ? calculateItemCommission(price, qty, rate)
            : 0;
      return {
        service_id: item.service_id,
        service_name: svc?.nama_layanan || 'Layanan Barber',
        quantity: qty,
        price_at_sale: price,
        therapist_id: item.therapist_id || null,
        therapist_name: barber?.nama || null,
        commission_rate: rate,
        commission_amount: comm,
      };
    });

    const discountAmount = Math.max(0, Math.round(Number(row.discount_amount) || 0));
    const totalAmount = Math.max(0, Math.round(Number(row.total_amount) || 0));
    const computedSub = items.reduce((sum, i) => sum + i.price_at_sale * i.quantity, 0);
    const customer = row.customer_id ? customerMap.get(row.customer_id) : undefined;

    return {
      id: row.id,
      receipt_number: formatReceiptNumber(row.id, row.shift_id),
      created_at: row.created_at,
      status: row.status === 'Voided' ? 'Voided' : 'Done',
      payment_method: (row.payment_method || 'Cash') as 'Cash' | 'QRIS' | 'Bank Transfer',
      source: row.appointment_id ? 'Booking' : 'Walk-in',
      customer_name: row.customer_name || customer?.name || 'Walk-in Guest',
      subtotal: computedSub > 0 ? computedSub : totalAmount + discountAmount,
      discount_amount: discountAmount,
      total_amount: totalAmount,
      cash_received:
        row.cash_received === null || row.cash_received === undefined
          ? null
          : Math.max(0, Math.round(Number(row.cash_received) || 0)),
      shift_id: row.shift_id || null,
      void_reason: row.void_reason || null,
      items,
    };
  });

  const tips: BarberTip[] = (tipsRes.data || []).map((row: any) => ({
    ...row,
    amount: Math.max(0, Math.round(Number(row.amount) || 0)),
  }));

  const expenses: PettyCashExpense[] = (expRes.data || []).map((row: any) => ({
    ...row,
    amount: Math.max(0, Math.round(Number(row.amount) || 0)),
  }));

  const rawShifts: CashShift[] = (shiftsRes.data || []).map((row: any) => ({
    ...row,
    starting_cash: Math.max(0, Math.round(Number(row.starting_cash) || 0)),
    expected_cash: Math.max(0, Math.round(Number(row.expected_cash) || 0)),
    actual_cash:
      row.actual_cash === null || row.actual_cash === undefined
        ? undefined
        : Math.max(0, Math.round(Number(row.actual_cash) || 0)),
  }));

  const payrollRows = buildBarberPayrollRows(transactions, tips, therapists);
  const shifts = buildShiftArchiveRows(rawShifts, transactions, expenses);

  let doneTxCount = 0;
  let voidedTxCount = 0;
  let netRevenue = 0;
  let cashRevenue = 0;
  let qrisRevenue = 0;
  let transferRevenue = 0;

  for (const tx of transactions) {
    if (tx.status === 'Voided') {
      voidedTxCount += 1;
    } else {
      doneTxCount += 1;
      netRevenue += tx.total_amount;
      if (tx.payment_method === 'Cash') cashRevenue += tx.total_amount;
      else if (tx.payment_method === 'QRIS') qrisRevenue += tx.total_amount;
      else transferRevenue += tx.total_amount;
    }
  }

  const totalCommission = payrollRows.reduce((sum, r) => sum + r.commissionTotal, 0);
  const totalTipsCash = payrollRows.reduce((sum, r) => sum + r.tipCashTotal, 0);
  const totalTipsNonCash = payrollRows.reduce((sum, r) => sum + r.tipNonCashTotal, 0);
  const totalTips = totalTipsCash + totalTipsNonCash;
  const totalPettyCash = expenses.reduce((sum, e) => sum + e.amount, 0);
  const closedShifts = shifts.filter((s) => s.status === 'Closed');
  const totalShiftVariance = closedShifts.reduce((sum, s) => sum + (s.variance || 0), 0);

  return {
    startDate,
    endDate,
    transactions,
    tips,
    expenses,
    shifts,
    payrollRows,
    summary: {
      doneTxCount,
      voidedTxCount,
      netRevenue,
      cashRevenue,
      qrisRevenue,
      transferRevenue,
      totalCommission,
      totalTips,
      totalTipsCash,
      totalTipsNonCash,
      totalPettyCash,
      closedShiftCount: closedShifts.length,
      totalShiftVariance,
    },
  };
}
