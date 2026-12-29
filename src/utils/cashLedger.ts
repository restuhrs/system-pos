import { BarberTip, PettyCashCategory, PettyCashExpense, Therapist, TipPaymentMethod } from '../types';
import { getJakartaStartOfDayIso } from './transactionHistory';

export const PETTY_CASH_CATEGORIES: PettyCashCategory[] = [
  'Perlengkapan Cukur',
  'Kebersihan',
  'Konsumsi/Air',
  'Operasional',
  'Lainnya',
];

export const TIP_PAYMENT_METHODS: TipPaymentMethod[] = ['Cash', 'QRIS', 'Bank Transfer'];

export interface BarberTipSummaryRow {
  therapistId: string;
  therapistName: string;
  count: number;
  cashTotal: number;
  nonCashTotal: number;
  totalAmount: number;
}

export interface BarberTipsReport {
  totalAmount: number;
  cashTotal: number;
  nonCashTotal: number;
  count: number;
  byTherapist: BarberTipSummaryRow[];
}

export interface PettyCashReport {
  totalToday: number;
  countToday: number;
  totalActiveShift: number;
  countActiveShift: number;
  byCategory: Array<{ category: PettyCashCategory; total: number; count: number }>;
}

/** Parsing angka nominal bulat positif dari input string. */
export function parsePositiveRupiahInput(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  const parsed = Number(digits);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.round(parsed);
}

export function validateTipInput(params: {
  therapistId: string;
  amount: number;
}): { valid: boolean; error?: string } {
  if (!params.therapistId) {
    return { valid: false, error: 'Pilih kapster penerima tip terlebih dahulu.' };
  }
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    return { valid: false, error: 'Nominal tip harus lebih dari Rp 0.' };
  }
  return { valid: true };
}

export function validatePettyCashInput(params: {
  activeShiftId?: string | null;
  category: string;
  amount: number;
  description: string;
}): { valid: boolean; error?: string } {
  if (!params.activeShiftId) {
    return { valid: false, error: 'Buka shift kasir di Terminal POS terlebih dahulu untuk mencatat kas keluar.' };
  }
  if (!PETTY_CASH_CATEGORIES.includes(params.category as PettyCashCategory)) {
    return { valid: false, error: 'Kategori kas keluar tidak valid.' };
  }
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    return { valid: false, error: 'Nominal kas keluar harus lebih dari Rp 0.' };
  }
  if (!params.description.trim()) {
    return { valid: false, error: 'Keterangan pengeluaran wajib diisi.' };
  }
  return { valid: true };
}

/** Agregasi total tip kapster (tunai, non-tunai) tanpa mencampur ke omset. */
export function summarizeBarberTips(
  tips: BarberTip[],
  therapists: Therapist[] = []
): BarberTipsReport {
  const therapistMap = new Map(therapists.map((t) => [t.id, t.nama]));
  const rowMap = new Map<string, BarberTipSummaryRow>();
  let totalAmount = 0;
  let cashTotal = 0;
  let nonCashTotal = 0;

  for (const tip of tips) {
    const amount = Math.max(0, Math.round(Number(tip.amount) || 0));
    if (amount <= 0) continue;

    totalAmount += amount;
    if (tip.payment_method === 'Cash') {
      cashTotal += amount;
    } else {
      nonCashTotal += amount;
    }

    const existing = rowMap.get(tip.therapist_id);
    if (existing) {
      existing.count += 1;
      existing.totalAmount += amount;
      if (tip.payment_method === 'Cash') existing.cashTotal += amount;
      else existing.nonCashTotal += amount;
    } else {
      rowMap.set(tip.therapist_id, {
        therapistId: tip.therapist_id,
        therapistName: therapistMap.get(tip.therapist_id) || 'Kapster',
        count: 1,
        cashTotal: tip.payment_method === 'Cash' ? amount : 0,
        nonCashTotal: tip.payment_method === 'Cash' ? 0 : amount,
        totalAmount: amount,
      });
    }
  }

  const byTherapist = Array.from(rowMap.values()).sort((a, b) => b.totalAmount - a.totalAmount);
  return {
    totalAmount,
    cashTotal,
    nonCashTotal,
    count: tips.length,
    byTherapist,
  };
}

/** Agregasi total kas keluar harian dan khusus shift aktif. */
export function summarizePettyCash(
  expenses: PettyCashExpense[],
  activeShiftId?: string | null
): PettyCashReport {
  let totalToday = 0;
  let totalActiveShift = 0;
  let countActiveShift = 0;
  const catMap = new Map<PettyCashCategory, { total: number; count: number }>();

  for (const exp of expenses) {
    const amount = Math.max(0, Math.round(Number(exp.amount) || 0));
    if (amount <= 0) continue;

    totalToday += amount;
    if (activeShiftId && exp.shift_id === activeShiftId) {
      totalActiveShift += amount;
      countActiveShift += 1;
    }

    const cat = PETTY_CASH_CATEGORIES.includes(exp.category) ? exp.category : 'Lainnya';
    const current = catMap.get(cat) || { total: 0, count: 0 };
    current.total += amount;
    current.count += 1;
    catMap.set(cat, current);
  }

  const byCategory = Array.from(catMap.entries())
    .map(([category, stats]) => ({ category, ...stats }))
    .sort((a, b) => b.total - a.total);

  return {
    totalToday,
    countToday: expenses.length,
    totalActiveShift,
    countActiveShift,
    byCategory,
  };
}

export async function fetchTodayLedgerFromSupabase(): Promise<{
  tips: BarberTip[];
  expenses: PettyCashExpense[];
}> {
  const { supabase } = await import('../lib/supabaseClient');
  const startOfDay = getJakartaStartOfDayIso();

  const [tipsRes, expRes] = await Promise.all([
    supabase
      .from('barber_tips')
      .select('id, therapist_id, shift_id, amount, payment_method, notes, recorded_by, operator_name, created_at')
      .gte('created_at', startOfDay)
      .order('created_at', { ascending: false }),
    supabase
      .from('petty_cash_expenses')
      .select('id, shift_id, category, amount, description, recorded_by, operator_name, created_at')
      .gte('created_at', startOfDay)
      .order('created_at', { ascending: false }),
  ]);

  if (tipsRes.error) throw tipsRes.error;
  if (expRes.error) throw expRes.error;

  const tips: BarberTip[] = (tipsRes.data || []).map((row: any) => ({
    ...row,
    amount: Math.max(0, Math.round(Number(row.amount) || 0)),
    payment_method: (row.payment_method || 'Cash') as TipPaymentMethod,
  }));

  const expenses: PettyCashExpense[] = (expRes.data || []).map((row: any) => ({
    ...row,
    amount: Math.max(0, Math.round(Number(row.amount) || 0)),
    category: (row.category || 'Lainnya') as PettyCashCategory,
  }));

  return { tips, expenses };
}

export async function createBarberTipOnSupabase(payload: {
  therapist_id: string;
  shift_id?: string | null;
  amount: number;
  payment_method: TipPaymentMethod;
  notes?: string | null;
  recorded_by?: string | null;
  operator_name?: string | null;
}): Promise<BarberTip> {
  const { supabase } = await import('../lib/supabaseClient');
  const row = {
    id: crypto.randomUUID(),
    therapist_id: payload.therapist_id,
    shift_id: payload.shift_id || null,
    amount: Math.round(payload.amount),
    payment_method: payload.payment_method,
    notes: payload.notes?.trim() || null,
    recorded_by: payload.recorded_by || null,
    operator_name: payload.operator_name || null,
    created_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('barber_tips')
    .insert(row)
    .select('id, therapist_id, shift_id, amount, payment_method, notes, recorded_by, operator_name, created_at')
    .single();

  if (error) throw error;
  return {
    ...(data as any),
    amount: Math.round(Number(data.amount) || 0),
    payment_method: (data.payment_method || 'Cash') as TipPaymentMethod,
  };
}

export async function deleteBarberTipOnSupabase(id: string): Promise<void> {
  const { supabase } = await import('../lib/supabaseClient');
  const { error } = await supabase.from('barber_tips').delete().eq('id', id);
  if (error) throw error;
}

export async function createPettyCashExpenseOnSupabase(payload: {
  shift_id: string;
  category: PettyCashCategory;
  amount: number;
  description: string;
  recorded_by?: string | null;
  operator_name?: string | null;
}): Promise<PettyCashExpense> {
  const { supabase } = await import('../lib/supabaseClient');
  const row = {
    id: crypto.randomUUID(),
    shift_id: payload.shift_id,
    category: payload.category,
    amount: Math.round(payload.amount),
    description: payload.description.trim(),
    recorded_by: payload.recorded_by || null,
    operator_name: payload.operator_name || null,
    created_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('petty_cash_expenses')
    .insert(row)
    .select('id, shift_id, category, amount, description, recorded_by, operator_name, created_at')
    .single();

  if (error) throw error;
  return {
    ...(data as any),
    amount: Math.round(Number(data.amount) || 0),
    category: (data.category || 'Lainnya') as PettyCashCategory,
  };
}

export async function deletePettyCashExpenseOnSupabase(id: string): Promise<void> {
  const { supabase } = await import('../lib/supabaseClient');
  const { error } = await supabase.from('petty_cash_expenses').delete().eq('id', id);
  if (error) throw error;
}
