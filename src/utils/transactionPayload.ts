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
  walkin_id?: string | null;
  discount_id?: string | null;
  discount_amount?: number;
  payment_method: string;
  offline_sender?: string | null;
  offline_media?: string | null;
  status?: string;
  total_amount: number;
  cash_received?: number | null;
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
    walkin_id: payload.walkin_id || null,
    discount_id: payload.discount_id || null,
    discount_amount: payload.discount_amount || 0,
    payment_method: payload.payment_method,
    offline_sender: payload.offline_sender || null,
    offline_media: payload.offline_media || null,
    status: options.status ?? payload.status ?? 'Done',
    total_amount: payload.total_amount,
    cash_received: payload.cash_received ?? null,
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

export interface RawWalkinPayload {
  id: string;
  queue_date?: string;
  queue_number?: number;
  customer_id?: string | null;
  customer_name?: string;
  service_id?: string | null;
  service_ids?: string[];
  preferred_therapist_id?: string | null;
  assigned_therapist_id?: string | null;
  status?: string;
  is_paid?: boolean;
  notes?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  created_at?: string;
}

function normalizeServiceIdsList(primaryId?: string | null, list?: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of Array.isArray(list) ? list : []) {
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  if (primaryId && !seen.has(primaryId)) {
    out.unshift(primaryId);
  }
  return out;
}

export function buildWalkinPayload(payload: RawWalkinPayload) {
  const serviceIds = normalizeServiceIdsList(payload.service_id, payload.service_ids);
  return {
    id: payload.id,
    queue_date: payload.queue_date,
    queue_number: Math.max(1, Math.floor(Number(payload.queue_number) || 1)),
    customer_id: payload.customer_id || null,
    customer_name: (payload.customer_name || 'Tamu Walk-in').trim(),
    service_id: serviceIds[0] || null,
    service_ids: serviceIds,
    preferred_therapist_id: payload.preferred_therapist_id || null,
    assigned_therapist_id: payload.assigned_therapist_id || null,
    status: payload.status || 'Waiting',
    is_paid: Boolean(payload.is_paid ?? false),
    notes: payload.notes || null,
    started_at: payload.started_at || null,
    completed_at: payload.completed_at || null,
    created_at: payload.created_at || new Date().toISOString(),
  };
}

export function buildWalkinUpdatePayload(updates: Partial<RawWalkinPayload>) {
  const result: Record<string, unknown> = {};
  if (updates.status !== undefined) result.status = updates.status;
  if (updates.is_paid !== undefined) result.is_paid = Boolean(updates.is_paid);
  if (updates.assigned_therapist_id !== undefined) result.assigned_therapist_id = updates.assigned_therapist_id || null;
  if (updates.preferred_therapist_id !== undefined) result.preferred_therapist_id = updates.preferred_therapist_id || null;
  if (updates.service_ids !== undefined) {
    const normalized = normalizeServiceIdsList(updates.service_id, updates.service_ids);
    result.service_ids = normalized;
    result.service_id = normalized[0] || null;
  } else if (updates.service_id !== undefined) {
    result.service_id = updates.service_id || null;
  }
  if (updates.notes !== undefined) result.notes = updates.notes || null;
  if (updates.started_at !== undefined) result.started_at = updates.started_at || null;
  if (updates.completed_at !== undefined) result.completed_at = updates.completed_at || null;
  return result;
}

export function buildAppointmentUpdatePayload(updates: {
  status?: string;
  is_paid?: boolean;
}) {
  const result: Record<string, unknown> = {};
  if (updates.status !== undefined) result.status = updates.status;
  if (updates.is_paid !== undefined) result.is_paid = Boolean(updates.is_paid);
  return result;
}

export interface RawServicePayload {
  id: string;
  nama_layanan?: string;
  kategori?: string;
  harga_jual?: number;
  duration_minutes?: number;
  duration?: number;
  item_type?: 'service' | 'product';
  stock_qty?: number | null;
  low_stock_threshold?: number;
  description?: string | null;
  available_offline?: boolean;
  availableOffline?: boolean;
  is_active?: boolean;
}

export function buildServicePayload(payload: RawServicePayload) {
  const isProduct = payload.item_type === 'product';
  const duration = Math.max(1, Math.floor(Number(payload.duration_minutes ?? payload.duration) || (isProduct ? 5 : 60)));
  return {
    id: payload.id,
    nama_layanan: (payload.nama_layanan || '').trim(),
    kategori: (payload.kategori || (isProduct ? 'Produk Ritel' : 'Hair Care')).trim(),
    harga_jual: Math.max(1, Number(payload.harga_jual) || 0),
    duration_minutes: duration,
    item_type: isProduct ? 'product' : 'service',
    stock_qty: isProduct ? Math.max(0, Math.floor(Number(payload.stock_qty ?? 0))) : null,
    low_stock_threshold: Math.max(0, Math.floor(Number(payload.low_stock_threshold ?? 5))),
    description: payload.description || null,
    available_offline: Boolean(payload.available_offline ?? payload.availableOffline ?? true),
    is_active: Boolean(payload.is_active ?? true),
  };
}

export function buildServiceUpdatePayload(updates: Partial<RawServicePayload>) {
  const result: Record<string, unknown> = {};
  if (updates.nama_layanan !== undefined) result.nama_layanan = updates.nama_layanan.trim();
  if (updates.kategori !== undefined) result.kategori = updates.kategori.trim();
  if (updates.harga_jual !== undefined) result.harga_jual = Math.max(1, Number(updates.harga_jual) || 0);
  if (updates.duration_minutes !== undefined || updates.duration !== undefined) {
    result.duration_minutes = Math.max(1, Math.floor(Number(updates.duration_minutes ?? updates.duration) || 60));
  }
  if (updates.item_type !== undefined) {
    const isProduct = updates.item_type === 'product';
    result.item_type = isProduct ? 'product' : 'service';
    if (!isProduct) result.stock_qty = null;
  }
  if (updates.stock_qty !== undefined) {
    result.stock_qty = updates.stock_qty === null ? null : Math.max(0, Math.floor(Number(updates.stock_qty) || 0));
  }
  if (updates.low_stock_threshold !== undefined) {
    result.low_stock_threshold = Math.max(0, Math.floor(Number(updates.low_stock_threshold) || 0));
  }
  if (updates.description !== undefined) result.description = updates.description || null;
  if (updates.available_offline !== undefined || updates.availableOffline !== undefined) {
    result.available_offline = Boolean(updates.available_offline ?? updates.availableOffline);
  }
  if (updates.is_active !== undefined) result.is_active = Boolean(updates.is_active);
  return result;
}
