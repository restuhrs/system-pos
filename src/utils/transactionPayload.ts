import { sanitizeCommissionRate } from './posCalculations';

export interface RawTransactionItem {
  service_id: string;
  harga_jual?: number;
  price_at_sale?: number;
  quantity?: number;
  therapist_id?: string | null;
  commission_rate?: number;
  commission_amount?: number;
}

export interface RawTransactionPayload {
  id: string;
  session_id?: string | null;
  customer_id?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  processed_by: string;
  appointment_id?: string | null;
  discount_id?: string | null;
  discount_amount?: number;
  payment_method: string;
  offline_sender?: string | null;
  offline_media?: string | null;
  status?: string;
  total_amount: number;
  shift_id?: string | null;
  created_at: string;
  cart?: RawTransactionItem[];
  items?: RawTransactionItem[];
}

export function extractTransactionItems(payload: RawTransactionPayload): RawTransactionItem[] {
  if (Array.isArray(payload.cart) && payload.cart.length > 0) {
    return payload.cart;
  }
  if (Array.isArray(payload.items) && payload.items.length > 0) {
    return payload.items;
  }
  return [];
}

export function buildTransactionHeader(
  payload: RawTransactionPayload,
  options: { status?: string; synchronizedAt?: string | null } = {}
) {
  const header: Record<string, unknown> = {
    id: payload.id,
    session_id: payload.session_id || crypto.randomUUID(),
    customer_id: payload.customer_id || null,
    customer_name: payload.customer_name || null,
    customer_phone: payload.customer_phone || null,
    processed_by: payload.processed_by,
    appointment_id: payload.appointment_id || null,
    discount_id: payload.discount_id || null,
    discount_amount: payload.discount_amount || 0,
    payment_method: payload.payment_method,
    offline_sender: payload.offline_sender || null,
    offline_media: payload.offline_media || null,
    status: options.status ?? payload.status ?? 'Done',
    total_amount: payload.total_amount,
    shift_id: payload.shift_id || null,
    created_at: payload.created_at,
  };

  if (options.synchronizedAt !== undefined) {
    header.synchronized_at = options.synchronizedAt;
  }

  return header;
}

export function buildTransactionItemRows(
  transactionId: string,
  items: RawTransactionItem[]
) {
  return items.map((item) => ({
    transaction_id: transactionId,
    service_id: item.service_id,
    therapist_id: item.therapist_id || null,
    price_at_sale: item.harga_jual ?? item.price_at_sale ?? 0,
    quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
    commission_rate: sanitizeCommissionRate(item.commission_rate),
    commission_amount: Math.max(0, Math.round(Number(item.commission_amount) || 0)),
  }));
}

export interface RawTherapistPayload {
  id: string;
  nama?: string;
  is_active?: boolean;
  commission_rate?: number;
  created_at?: string;
}

export function buildTherapistPayload(payload: RawTherapistPayload) {
  return {
    id: payload.id,
    nama: payload.nama || '',
    is_active: Boolean(payload.is_active ?? true),
    commission_rate: sanitizeCommissionRate(payload.commission_rate),
    created_at: payload.created_at || new Date().toISOString(),
  };
}

export function buildTherapistUpdatePayload(updates: Partial<RawTherapistPayload>) {
  const result: Record<string, unknown> = {};
  if (updates.nama !== undefined) result.nama = updates.nama;
  if (updates.is_active !== undefined) result.is_active = Boolean(updates.is_active);
  if (updates.commission_rate !== undefined) {
    result.commission_rate = sanitizeCommissionRate(updates.commission_rate);
  }
  return result;
}
