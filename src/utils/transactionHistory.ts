import { CartItem, Customer, Discount, Therapist, Treatment } from '../types';
import { formatReceiptNumber } from './posCalculations';
import { getTodayJakartaDateKey } from './walkinQueue';
import { loadActiveShift, saveActiveShift } from './storageEngine';
import { sanitizeInitialWhatsappPhone } from './whatsappReceipt';

export type HistoryPaymentMethod = 'Cash' | 'QRIS' | 'Bank Transfer';
export type TransactionSource = 'Booking' | 'Walk-in';

export interface TodayTransactionItem {
  service_id: string;
  service_name: string;
  quantity: number;
  price_at_sale: number;
  therapist_id: string | null;
  therapist_name: string | null;
}

export interface TodayTransactionRecord {
  id: string;
  receipt_number: string;
  created_at: string;
  status: 'Done' | 'Voided';
  payment_method: HistoryPaymentMethod;
  total_amount: number;
  cash_received: number | null;
  discount_amount: number;
  subtotal: number;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string | null;
  appointment_id: string | null;
  walkin_id: string | null;
  source: TransactionSource;
  shift_id: string | null;
  voided_at: string | null;
  void_reason: string | null;
  items: TodayTransactionItem[];
}

export interface TodayHistorySummary {
  doneCount: number;
  voidedCount: number;
  netRevenue: number;
  voidedTotal: number;
}

export interface VoidTransactionResult {
  id: string;
  payment_method: HistoryPaymentMethod;
  total_amount: number;
  shift_id: string | null;
  appointment_id: string | null;
  walkin_id: string | null;
  voided_at: string;
  void_reason: string;
}

export const OWNER_PIN_REGEX = /^[0-9]{4,6}$/;

export function sanitizeOwnerPinInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6);
}

export function isValidOwnerPin(pin: string): boolean {
  return OWNER_PIN_REGEX.test(pin.trim());
}

export function getJakartaStartOfDayIso(date: Date = new Date()): string {
  return `${getTodayJakartaDateKey(date)}T00:00:00+07:00`;
}

export function normalizeTodayTransactions(
  rows: any[],
  lookups: {
    treatments: Treatment[];
    therapists: Therapist[];
    customers: Customer[];
  }
): TodayTransactionRecord[] {
  const treatmentMap = new Map(lookups.treatments.map((t) => [t.id, t]));
  const therapistMap = new Map(lookups.therapists.map((t) => [t.id, t]));
  const customerMap = new Map(lookups.customers.map((c) => [c.id, c]));

  return (rows || []).map((row) => {
    const rawItems = Array.isArray(row.transaction_items) ? row.transaction_items : [];
    const items: TodayTransactionItem[] = rawItems.map((item: any) => {
      const svc = treatmentMap.get(item.service_id);
      const barber = item.therapist_id ? therapistMap.get(item.therapist_id) : undefined;
      return {
        service_id: item.service_id,
        service_name: svc?.nama_layanan || 'Layanan Barber',
        quantity: Math.max(1, Number(item.quantity) || 1),
        price_at_sale: Number(item.price_at_sale) || 0,
        therapist_id: item.therapist_id || null,
        therapist_name: barber?.nama || null,
      };
    });

    const discountAmount = Math.max(0, Number(row.discount_amount) || 0);
    const totalAmount = Math.max(0, Number(row.total_amount) || 0);
    const computedSubtotal = items.reduce(
      (sum, item) => sum + item.price_at_sale * item.quantity,
      0
    );
    const subtotal = computedSubtotal > 0 ? computedSubtotal : totalAmount + discountAmount;
    const customer = row.customer_id ? customerMap.get(row.customer_id) : undefined;
    const customerName =
      row.customer_name ||
      customer?.name ||
      'Walk-in Guest';
    const appointmentId = row.appointment_id || null;
    const walkinId = row.walkin_id || null;
    const source: TransactionSource = appointmentId ? 'Booking' : 'Walk-in';

    return {
      id: row.id,
      receipt_number: formatReceiptNumber(row.id, row.shift_id),
      created_at: row.created_at,
      status: row.status === 'Voided' ? 'Voided' : 'Done',
      payment_method: (row.payment_method || 'Cash') as HistoryPaymentMethod,
      total_amount: totalAmount,
      cash_received:
        row.cash_received === null || row.cash_received === undefined
          ? null
          : Math.max(0, Number(row.cash_received) || 0),
      discount_amount: discountAmount,
      subtotal,
      customer_id: row.customer_id || null,
      customer_name: customerName,
      customer_phone:
        sanitizeInitialWhatsappPhone(row.customer_phone) ||
        sanitizeInitialWhatsappPhone(customer?.phone) ||
        null,
      appointment_id: appointmentId,
      walkin_id: walkinId,
      source,
      shift_id: row.shift_id || null,
      voided_at: row.voided_at || null,
      void_reason: row.void_reason || null,
      items,
    };
  });
}

export function filterTodayTransactions(
  records: TodayTransactionRecord[],
  filters: {
    statusFilter: 'ALL' | 'Done' | 'Voided';
    paymentFilter: 'ALL' | HistoryPaymentMethod;
    sourceFilter?: 'ALL' | TransactionSource;
    query: string;
  }
): TodayTransactionRecord[] {
  const q = filters.query.trim().toLowerCase();
  const sourceFilter = filters.sourceFilter ?? 'ALL';
  return records.filter((tx) => {
    if (filters.statusFilter !== 'ALL' && tx.status !== filters.statusFilter) return false;
    if (filters.paymentFilter !== 'ALL' && tx.payment_method !== filters.paymentFilter) return false;
    if (sourceFilter !== 'ALL' && tx.source !== sourceFilter) return false;
    if (!q) return true;
    return (
      tx.receipt_number.toLowerCase().includes(q) ||
      tx.customer_name.toLowerCase().includes(q) ||
      tx.source.toLowerCase().includes(q) ||
      tx.payment_method.toLowerCase().includes(q) ||
      tx.items.some(
        (item) =>
          item.service_name.toLowerCase().includes(q) ||
          (item.therapist_name?.toLowerCase().includes(q) ?? false)
      )
    );
  });
}

export function selectTodayHistorySummary(records: TodayTransactionRecord[]): TodayHistorySummary {
  let doneCount = 0;
  let voidedCount = 0;
  let netRevenue = 0;
  let voidedTotal = 0;

  for (const tx of records) {
    if (tx.status === 'Voided') {
      voidedCount += 1;
      voidedTotal += tx.total_amount;
    } else {
      doneCount += 1;
      netRevenue += tx.total_amount;
    }
  }

  return { doneCount, voidedCount, netRevenue, voidedTotal };
}

export function buildReceiptDataFromHistory(record: TodayTransactionRecord): {
  cart: CartItem[];
  activeCustomer: Customer;
  activeDiscount: Discount | null;
} {
  const cart: CartItem[] = record.items.map((item, index) => ({
    treatment: {
      id: item.service_id || `item-${index}`,
      nama_layanan: item.service_name,
      kategori: 'Barber',
      harga_jual: item.price_at_sale,
    },
    quantity: item.quantity,
    therapist_id: item.therapist_id,
    therapist_name: item.therapist_name,
  }));

  const activeCustomer: Customer = {
    id: record.customer_id || '00000000-0000-0000-0000-000000000000',
    name: record.customer_name,
    phone: record.customer_phone || '',
    totalVisits: 0,
    tier: 'Silver',
  };

  const activeDiscount: Discount | null =
    record.discount_amount > 0
      ? {
          id: 'history-discount',
          nama: 'Diskon',
          tipe: 'nominal',
          nilai: record.discount_amount,
          is_active: true,
        }
      : null;

  return { cart, activeCustomer, activeDiscount };
}

export async function fetchTodayTransactionRowsFromSupabase(): Promise<any[]> {
  const { supabase } = await import('../lib/supabaseClient');
  const startOfDay = getJakartaStartOfDayIso();

  const { data, error } = await supabase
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
      customer_phone,
      appointment_id,
      walkin_id,
      shift_id,
      voided_at,
      void_reason,
      transaction_items (
        service_id,
        quantity,
        price_at_sale,
        therapist_id
      )
    `)
    .in('status', ['Done', 'Voided'])
    .gte('created_at', startOfDay)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function fetchTodayTransactionsFromSupabase(lookups: {
  treatments: Treatment[];
  therapists: Therapist[];
  customers: Customer[];
}): Promise<TodayTransactionRecord[]> {
  const rows = await fetchTodayTransactionRowsFromSupabase();
  return normalizeTodayTransactions(rows, lookups);
}

export async function voidTransactionWithOwnerPin(params: {
  transactionId: string;
  reason: string;
  pin: string;
  isOnline: boolean;
  syncActiveShiftCash?: boolean;
}): Promise<VoidTransactionResult> {
  if (!params.isOnline) {
    throw new Error('Anda sedang offline. Void transaksi hanya dapat dilakukan saat online.');
  }

  const cleanReason = params.reason.trim();
  const cleanPin = params.pin.trim();
  if (!cleanReason) throw new Error('Alasan void wajib diisi.');
  if (!isValidOwnerPin(cleanPin)) throw new Error('PIN Owner harus 4 sampai 6 digit angka.');

  const { supabase } = await import('../lib/supabaseClient');
  const { data, error } = await supabase.rpc('void_transaction_with_pin', {
    p_transaction_id: params.transactionId,
    p_reason: cleanReason,
    p_pin: cleanPin,
  });

  if (error) {
    throw new Error(error.message || 'Gagal melakukan void transaksi.');
  }

  const result: VoidTransactionResult = {
    id: data?.id || params.transactionId,
    payment_method: (data?.payment_method || 'Cash') as HistoryPaymentMethod,
    total_amount: Number(data?.total_amount) || 0,
    shift_id: data?.shift_id || null,
    appointment_id: data?.appointment_id || null,
    walkin_id: data?.walkin_id || null,
    voided_at: data?.voided_at || new Date().toISOString(),
    void_reason: data?.void_reason || cleanReason,
  };

  // Sesuaikan expected_cash shift aktif bila transaksi tunai milik shift yang sedang dibuka
  if (params.syncActiveShiftCash !== false && result.payment_method === 'Cash') {
    try {
      const activeShift = await loadActiveShift();
      if (
        activeShift &&
        activeShift.status === 'Open' &&
        (!result.shift_id || activeShift.id === result.shift_id)
      ) {
        const nextExpected = Math.max(
          activeShift.starting_cash,
          Math.round((activeShift.expected_cash || activeShift.starting_cash) - result.total_amount)
        );
        await saveActiveShift({ ...activeShift, expected_cash: nextExpected });
        await supabase
          .from('cash_shifts')
          .update({ expected_cash: nextExpected })
          .eq('id', activeShift.id);
      }
    } catch (shiftErr) {
      console.warn('Failed to adjust active shift expected_cash after void:', shiftErr);
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('global-sync-complete'));
    window.dispatchEvent(new CustomEvent('shift-updated'));
  }

  return result;
}
