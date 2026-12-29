import { describe, expect, it } from 'vitest';
import {
  parsePositiveRupiahInput,
  summarizeBarberTips,
  summarizePettyCash,
  validatePettyCashInput,
  validateTipInput,
} from './cashLedger';
import { selectShiftSummary } from './dashboardSelectors';
import { BarberTip, PettyCashExpense, Therapist } from '../types';

describe('cashLedger & shift petty cash', () => {
  const therapists: Therapist[] = [
    { id: 'th-1', nama: 'Raka', is_active: true, commission_rate: 30 },
    { id: 'th-2', nama: 'Budi', is_active: true, commission_rate: 25 },
  ];

  it('memvalidasi input tip dan menyaring angka nominal rupiah', () => {
    expect(parsePositiveRupiahInput('Rp 25.000')).toBe(25000);
    expect(parsePositiveRupiahInput('0')).toBe(0);
    expect(parsePositiveRupiahInput('')).toBe(0);

    expect(validateTipInput({ therapistId: '', amount: 20000 }).valid).toBe(false);
    expect(validateTipInput({ therapistId: 'th-1', amount: 0 }).valid).toBe(false);
    expect(validateTipInput({ therapistId: 'th-1', amount: 20000 }).valid).toBe(true);
  });

  it('mewajibkan shift aktif dan keterangan saat mencatat kas keluar', () => {
    expect(
      validatePettyCashInput({
        activeShiftId: null,
        category: 'Kebersihan',
        amount: 15000,
        description: 'Beli tisu',
      }).valid
    ).toBe(false);

    expect(
      validatePettyCashInput({
        activeShiftId: 'shift-1',
        category: 'Kebersihan',
        amount: 15000,
        description: '   ',
      }).valid
    ).toBe(false);

    expect(
      validatePettyCashInput({
        activeShiftId: 'shift-1',
        category: 'Kebersihan',
        amount: 15000,
        description: 'Beli tisu & sabun',
      }).valid
    ).toBe(true);
  });

  it('merangkum tip kapster per orang dengan pemisahan tunai dan non-tunai', () => {
    const tips: BarberTip[] = [
      { id: 't1', therapist_id: 'th-1', amount: 20000, payment_method: 'Cash', created_at: '2026-12-29T04:00:00Z' },
      { id: 't2', therapist_id: 'th-1', amount: 30000, payment_method: 'QRIS', created_at: '2026-12-29T05:00:00Z' },
      { id: 't3', therapist_id: 'th-2', amount: 15000, payment_method: 'Cash', created_at: '2026-12-29T06:00:00Z' },
    ];

    const report = summarizeBarberTips(tips, therapists);
    expect(report.totalAmount).toBe(65000);
    expect(report.cashTotal).toBe(35000);
    expect(report.nonCashTotal).toBe(30000);
    expect(report.byTherapist).toHaveLength(2);
    expect(report.byTherapist[0]).toMatchObject({
      therapistId: 'th-1',
      therapistName: 'Raka',
      count: 2,
      cashTotal: 20000,
      nonCashTotal: 30000,
      totalAmount: 50000,
    });
  });

  it('merangkum kas keluar hari ini vs shift aktif dan memotong expectedCash shift dengan benar', () => {
    const expenses: PettyCashExpense[] = [
      {
        id: 'e1',
        shift_id: 'shift-1',
        category: 'Perlengkapan Cukur',
        amount: 25000,
        description: 'Beli silet',
        created_at: '2026-12-29T04:00:00Z',
      },
      {
        id: 'e2',
        shift_id: 'shift-1',
        category: 'Konsumsi/Air',
        amount: 15000,
        description: 'Isi ulang galon',
        created_at: '2026-12-29T05:00:00Z',
      },
      {
        id: 'e3',
        shift_id: 'shift-lama',
        category: 'Kebersihan',
        amount: 10000,
        description: 'Sabun lantai',
        created_at: '2026-12-29T01:00:00Z',
      },
    ];

    const pettyReport = summarizePettyCash(expenses, 'shift-1');
    expect(pettyReport.totalToday).toBe(50000);
    expect(pettyReport.totalActiveShift).toBe(40000);
    expect(pettyReport.countActiveShift).toBe(2);

    const shiftSummary = selectShiftSummary(
      {
        id: 'shift-1',
        operator_name: 'Kasir A',
        starting_cash: 200000,
        status: 'Open',
        start_time: '2026-12-29T03:00:00Z',
      },
      [
        {
          id: 'tx-1',
          total_amount: 100000,
          payment_method: 'Cash',
          status: 'Done',
          shift_id: 'shift-1',
          created_at: '2026-12-29T04:30:00Z',
        },
      ],
      [],
      expenses
    );

    // 200.000 (modal) + 100.000 (tunai) - 40.000 (kas keluar shift-1 saja) = 260.000
    expect(shiftSummary.cashSales).toBe(100000);
    expect(shiftSummary.pettyCashOut).toBe(40000);
    expect(shiftSummary.expectedCash).toBe(260000);
  });
});
