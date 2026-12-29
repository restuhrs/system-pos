import { describe, expect, it } from 'vitest';
import {
  buildBarberPayrollRows,
  buildCsvContent,
  buildShiftArchiveRows,
  getPresetDateRange,
  ReportTransactionRow,
} from './reportExport';
import { buildXlsxBytes, sanitizeSpreadsheetText } from './xlsxWriter';
import { BarberTip, CashShift, PettyCashExpense, Therapist } from '../types';

describe('reportExport & xlsxWriter', () => {
  const therapists: Therapist[] = [
    { id: 'th-1', nama: 'Raka', is_active: true, commission_rate: 40 },
    { id: 'th-2', nama: 'Budi', is_active: true, commission_rate: 30 },
  ];

  it('menghasilkan CSV UTF-8 BOM berpemisah titik koma (;) dengan escaping aman terhadap formula injection', () => {
    expect(sanitizeSpreadsheetText('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(sanitizeSpreadsheetText('+cmd')).toBe("'+cmd");
    expect(sanitizeSpreadsheetText('Normal Text')).toBe('Normal Text');

    const csv = buildCsvContent(
      ['Nama', 'Catatan', 'Nominal'],
      [
        ['Andi; Jr', '=1+1', 50000],
        ['Budi "Pro"', 'Haircut & Wash', 75000],
      ]
    );

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Nama;Catatan;Nominal');
    expect(csv).toContain('"Andi; Jr";\'=1+1;50000');
    expect(csv).toContain('"Budi ""Pro""";Haircut & Wash;75000');
  });

  it('membangun biner .xlsx (OOXML multi-sheet) dengan struktur ZIP dan sheet valid', () => {
    const bytes = buildXlsxBytes([
      {
        name: 'Ringkasan',
        headers: ['Metrik', 'Nilai'],
        rows: [
          ['Omset Net', 250000],
          ['Catatan Aman', '=EVIL()'],
        ],
      },
      {
        name: 'Komisi/Tip:Kapster*2026',
        headers: ['Kapster', 'Komisi'],
        rows: [['Raka', 100000]],
      },
    ]);

    // Signature ZIP Local File Header: PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain('[Content_Types].xml');
    expect(decoded).toContain('xl/workbook.xml');
    expect(decoded).toContain('xl/styles.xml');
    expect(decoded).toContain('xl/worksheets/sheet1.xml');
    expect(decoded).toContain('xl/worksheets/sheet2.xml');
    expect(decoded).toContain('<v>250000</v>');
    expect(decoded).toContain('&apos;=EVIL()');
    // Karakter ilegal nama sheet (: / *) harus dibersihkan
    expect(decoded).toContain('name="Komisi Tip Kapster 2026"');
  });

  it('menggabungkan komisi layanan selesai dan tip kapster sambil mengabaikan transaksi Void', () => {
    const txs: ReportTransactionRow[] = [
      {
        id: 'tx-1',
        receipt_number: 'INV-001',
        created_at: '2026-12-29T04:00:00Z',
        status: 'Done',
        payment_method: 'Cash',
        source: 'Walk-in',
        customer_name: 'Andi',
        subtotal: 100000,
        discount_amount: 0,
        total_amount: 100000,
        cash_received: 100000,
        shift_id: 's1',
        void_reason: null,
        items: [
          {
            service_id: 'svc-1',
            service_name: 'Haircut',
            quantity: 2,
            price_at_sale: 50000,
            therapist_id: 'th-1',
            therapist_name: 'Raka',
            commission_rate: 40,
            commission_amount: 40000,
          },
        ],
      },
      {
        id: 'tx-void',
        receipt_number: 'INV-002',
        created_at: '2026-12-29T05:00:00Z',
        status: 'Voided',
        payment_method: 'Cash',
        source: 'Walk-in',
        customer_name: 'Batal',
        subtotal: 50000,
        discount_amount: 0,
        total_amount: 50000,
        cash_received: 50000,
        shift_id: 's1',
        void_reason: 'Salah input',
        items: [
          {
            service_id: 'svc-1',
            service_name: 'Haircut',
            quantity: 1,
            price_at_sale: 50000,
            therapist_id: 'th-1',
            therapist_name: 'Raka',
            commission_rate: 40,
            commission_amount: 20000,
          },
        ],
      },
    ];

    const tips: BarberTip[] = [
      { id: 'tip-1', therapist_id: 'th-1', amount: 15000, payment_method: 'Cash', created_at: '2026-12-29T04:10:00Z' },
      { id: 'tip-2', therapist_id: 'th-1', amount: 25000, payment_method: 'QRIS', created_at: '2026-12-29T04:20:00Z' },
    ];

    const rows = buildBarberPayrollRows(txs, tips, therapists);
    const raka = rows.find((r) => r.therapistId === 'th-1')!;
    expect(raka.serviceCount).toBe(2);
    expect(raka.commissionTotal).toBe(40000);
    expect(raka.tipCashTotal).toBe(15000);
    expect(raka.tipNonCashTotal).toBe(25000);
    expect(raka.tipTotal).toBe(40000);
    // Komisi (40.000) + Tip Tunai (15.000) + Tip Non-Tunai (25.000) = 80.000
    expect(raka.totalPayout).toBe(80000);
  });

  it('menghitung rekap shift lama beserta status selisih Pas, Kurang, dan Terbuka', () => {
    const shifts: CashShift[] = [
      {
        id: 'shift-pas',
        cashier_id: 'u1',
        operator_name: 'Siti',
        starting_cash: 200000,
        expected_cash: 270000,
        actual_cash: 270000,
        status: 'Closed',
        start_time: '2026-12-28T02:00:00Z',
        end_time: '2026-12-28T10:00:00Z',
      },
      {
        id: 'shift-kurang',
        cashier_id: 'u1',
        operator_name: 'Dodi',
        starting_cash: 100000,
        expected_cash: 150000,
        actual_cash: 145000,
        status: 'Closed',
        start_time: '2026-12-29T02:00:00Z',
        end_time: '2026-12-29T08:00:00Z',
      },
    ];

    const txs: ReportTransactionRow[] = [
      {
        id: 't1',
        receipt_number: 'INV-1',
        created_at: '2026-12-28T04:00:00Z',
        status: 'Done',
        payment_method: 'Cash',
        source: 'Walk-in',
        customer_name: 'A',
        subtotal: 100000,
        discount_amount: 0,
        total_amount: 100000,
        cash_received: 100000,
        shift_id: 'shift-pas',
        void_reason: null,
        items: [],
      },
      {
        id: 't2',
        receipt_number: 'INV-2',
        created_at: '2026-12-28T05:00:00Z',
        status: 'Done',
        payment_method: 'QRIS',
        source: 'Booking',
        customer_name: 'B',
        subtotal: 80000,
        discount_amount: 0,
        total_amount: 80000,
        cash_received: null,
        shift_id: 'shift-pas',
        void_reason: null,
        items: [],
      },
    ];

    const expenses: PettyCashExpense[] = [
      {
        id: 'e1',
        shift_id: 'shift-pas',
        category: 'Kebersihan',
        amount: 30000,
        description: 'Tisu',
        created_at: '2026-12-28T06:00:00Z',
      },
    ];

    const archive = buildShiftArchiveRows(shifts, txs, expenses);
    const sKurang = archive.find((s) => s.id === 'shift-kurang')!;
    const sPas = archive.find((s) => s.id === 'shift-pas')!;

    expect(sPas.cash_sales).toBe(100000);
    expect(sPas.qris_sales).toBe(80000);
    expect(sPas.petty_cash_out).toBe(30000);
    expect(sPas.variance).toBe(0);
    expect(sPas.variance_status).toBe('Pas');

    expect(sKurang.variance).toBe(-5000);
    expect(sKurang.variance_status).toBe('Kurang');

    const lastMonth = getPresetDateRange('last_month', new Date('2026-12-29T04:00:00Z'));
    expect(lastMonth).toEqual({ startDate: '2026-11-01', endDate: '2026-11-30' });
  });
});
