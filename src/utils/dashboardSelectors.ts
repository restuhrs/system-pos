// =========================================================================
// src/utils/dashboardSelectors.ts
// FSRMS v2.0 — Pure Selector Functions for Dashboard ViewModels
// =========================================================================

import { sanitizeCommissionRate } from './posCalculations';

export interface SelectorTransactionItem {
  service_id: string;
  quantity?: number;
  price_at_sale?: number;
  therapist_id?: string | null;
  commission_rate?: number;
  commission_amount?: number;
}

export interface SelectorOfflineQueueItem {
  id: string;
  type: string;
  metadata?: {
    total_amount?: number;
    customer_id?: string | null;
    service_ids?: string[];
    items?: SelectorTransactionItem[];
    payment_method?: 'Cash' | 'QRIS' | 'Bank Transfer' | null;
    shift_id?: string | null;
    status?: string;
    operator_name?: string;
    starting_cash?: number;
    actual_cash?: number;
    expected_cash?: number;
  };
  created_at?: string;
}

export interface SelectorOnlineTransaction {
  id: string;
  total_amount: number;
  customer_id?: string | null;
  payment_method: 'Cash' | 'QRIS' | 'Bank Transfer';
  shift_id?: string | null;
  status?: string;
  created_at?: string;
  transaction_items?: SelectorTransactionItem[];
}

export type CommissionPeriod = 'today' | 'week' | 'month';

export interface BarberCommissionRow {
  therapistId: string;
  therapistName: string;
  commissionRate: number;
  serviceCount: number;
  grossRevenue: number;
  totalCommission: number;
}

export interface BarberCommissionReport {
  rows: BarberCommissionRow[];
  totalServices: number;
  totalRevenue: number;
  totalCommission: number;
  unassignedServices: number;
}

const FALLBACK_GUEST_ID = '00000000-0000-0000-0000-000000000000';

/**
 * Checks if a customer ID represents a guest/walk-in.
 */
export function isGuestId(id?: string | null): boolean {
  return !id || id === FALLBACK_GUEST_ID;
}

/**
 * Calculates total revenue combining online sales sum and offline queue transactions.
 */
export function selectRevenue(
  onlineSum: number,
  offlineQueue: SelectorOfflineQueueItem[],
  startOfDayStr?: string
): number {
  const offlineSum = offlineQueue
    .filter(item => {
      if (item.type !== 'CREATE_TRANSACTION' || !item.metadata) return false;
      if (!startOfDayStr) return true;
      const itemTime = item.created_at ? new Date(item.created_at).getTime() : Date.now();
      const startOfDayTime = new Date(startOfDayStr).getTime();
      return itemTime >= startOfDayTime;
    })
    .reduce((sum, item) => sum + (Number(item.metadata?.total_amount) || 0), 0);
  return onlineSum + offlineSum;
}

/**
 * Calculates total transaction count combining online count and offline queue count.
 */
export function selectTransactionCount(
  onlineCount: number,
  offlineQueue: SelectorOfflineQueueItem[],
  startOfDayStr?: string
): number {
  const offlineCount = offlineQueue.filter(item => {
    if (item.type !== 'CREATE_TRANSACTION') return false;
    if (!startOfDayStr) return true;
    const itemTime = item.created_at ? new Date(item.created_at).getTime() : Date.now();
    const startOfDayTime = new Date(startOfDayStr).getTime();
    return itemTime >= startOfDayTime;
  }).length;
  return onlineCount + offlineCount;
}

/**
 * Calculates yesterday's revenue.
 */
export function selectYesterdayRevenue(
  onlineYesterdaySum: number,
  offlineQueue: SelectorOfflineQueueItem[],
  startOfYesterdayStr: string,
  startOfDayStr: string
): number {
  const startOfYesterdayTime = new Date(startOfYesterdayStr).getTime();
  const startOfDayTime = new Date(startOfDayStr).getTime();
  
  const offlineSum = offlineQueue
    .filter(item => {
      if (item.type !== 'CREATE_TRANSACTION' || !item.metadata) return false;
      const itemTime = item.created_at ? new Date(item.created_at).getTime() : 0;
      return itemTime >= startOfYesterdayTime && itemTime < startOfDayTime;
    })
    .reduce((sum, item) => sum + (Number(item.metadata?.total_amount) || 0), 0);
    
  return onlineYesterdaySum + offlineSum;
}

/**
 * Calculates yesterday's transaction count.
 */
export function selectYesterdayTransactionCount(
  onlineYesterdayCount: number,
  offlineQueue: SelectorOfflineQueueItem[],
  startOfYesterdayStr: string,
  startOfDayStr: string
): number {
  const startOfYesterdayTime = new Date(startOfYesterdayStr).getTime();
  const startOfDayTime = new Date(startOfDayStr).getTime();
  
  const offlineCount = offlineQueue.filter(item => {
    if (item.type !== 'CREATE_TRANSACTION') return false;
    const itemTime = item.created_at ? new Date(item.created_at).getTime() : 0;
    return itemTime >= startOfYesterdayTime && itemTime < startOfDayTime;
  }).length;
  
  return onlineYesterdayCount + offlineCount;
}


/**
 * Calculates average ticket size.
 */
export function selectAverageTicketSize(revenue: number, count: number): number {
  if (count <= 0) return 0;
  return Math.round(revenue / count);
}

/**
 * Calculates guest vs customer ratio from online and offline transaction data.
 * Returns a number between 0 and 1.
 */
export function selectGuestRatio(
  onlineTxs: SelectorOnlineTransaction[],
  offlineQueue: SelectorOfflineQueueItem[]
): number {
  let guestCount = 0;
  let totalCount = 0;

  // Process online
  if (Array.isArray(onlineTxs)) {
    totalCount += onlineTxs.length;
    guestCount += onlineTxs.filter(tx => isGuestId(tx.customer_id)).length;
  }

  // Process offline
  const offlineTxs = offlineQueue.filter(item => item.type === 'CREATE_TRANSACTION');
  totalCount += offlineTxs.length;
  guestCount += offlineTxs.filter(item => isGuestId(item.metadata?.customer_id)).length;

  if (totalCount === 0) return 0;
  return Number((guestCount / totalCount).toFixed(2));
}

/**
 * Computes simple sync health status based on connection, queue depth, and quarantined count.
 */
export function selectSyncStatus(
  isOnline: boolean,
  pendingCount: number,
  quarantinedCount: number
): 'HEALTHY' | 'WARNING' | 'CRITICAL' {
  if (quarantinedCount > 0) {
    return 'CRITICAL';
  }
  if (!isOnline || pendingCount > 0) {
    return 'WARNING';
  }
  return 'HEALTHY';
}

/**
 * Aggregates top services combining online counts and offline queue metadata.
 * Returns sorted top 3 services.
 */
export function selectTopServices(
  onlineCounts: Record<string, number>,
  offlineQueue: SelectorOfflineQueueItem[],
  services: Array<{ id: string; nama_layanan: string }>
): Array<{ name: string; count: number; percentage: number; color: string; textClass: string }> {
  const counts: Record<string, number> = { ...onlineCounts };

  // Aggregate offline queue metadata
  offlineQueue
    .filter(item => item.type === 'CREATE_TRANSACTION' && item.metadata?.service_ids)
    .forEach(item => {
      item.metadata?.service_ids?.forEach(svcId => {
        counts[svcId] = (counts[svcId] || 0) + 1;
      });
    });

  const totalItems = Object.values(counts).reduce((a, b) => a + b, 0);

  const colors = ['#0089CB', 'var(--text-strong)', '#B9E7FE'];
  const textClasses = ['text-brand-text', 'text-ink', 'text-ink-muted'];

  return Object.entries(counts)
    .map(([serviceId, count]) => {
      const svc = services.find(s => s.id === serviceId);
      return {
        name: svc?.nama_layanan || 'Unknown Service',
        count,
        percentage: totalItems > 0 ? Math.round((count / totalItems) * 100) : 0,
        color: '',
        textClass: ''
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((item, idx) => ({
      ...item,
      color: colors[idx] || colors[0],
      textClass: textClasses[idx] || textClasses[0]
    }));
}

export function selectPaymentMethodSplits(
  onlineTxs: SelectorOnlineTransaction[],
  offlineQueue: SelectorOfflineQueueItem[]
): { Cash: number; QRIS: number; BankTransfer: number } {
  const splits = { Cash: 0, QRIS: 0, BankTransfer: 0 };

  if (Array.isArray(onlineTxs)) {
    onlineTxs.forEach(tx => {
      if (tx.payment_method === 'Cash') splits.Cash += tx.total_amount;
      else if (tx.payment_method === 'QRIS') splits.QRIS += tx.total_amount;
      else if (tx.payment_method === 'Bank Transfer') splits.BankTransfer += tx.total_amount;
    });
  }

  if (Array.isArray(offlineQueue)) {
    offlineQueue
      .filter(item => item.type === 'CREATE_TRANSACTION' && item.metadata)
      .forEach(item => {
        const pm = (item.metadata as any)?.payment_method;
        const amt = Number(item.metadata?.total_amount) || 0;
        if (pm === 'Cash') splits.Cash += amt;
        else if (pm === 'QRIS') splits.QRIS += amt;
        else if (pm === 'Bank Transfer') splits.BankTransfer += amt;
      });
  }

  const total = splits.Cash + splits.QRIS + splits.BankTransfer;
  if (total === 0) return { Cash: 0, QRIS: 0, BankTransfer: 0 };

  return {
    Cash: Math.round((splits.Cash / total) * 100),
    QRIS: Math.round((splits.QRIS / total) * 100),
    BankTransfer: Math.round((splits.BankTransfer / total) * 100)
  };
}

/**
 * Counts customers by membership tier from local customer cache.
 */
export function selectMembershipTierCounts(customers: any[]): { Platinum: number; Gold: number; Silver: number } {
  const counts = { Platinum: 0, Gold: 0, Silver: 0 };
  if (!Array.isArray(customers)) return counts;

  customers.forEach(c => {
    if (c.tier === 'Platinum') counts.Platinum++;
    else if (c.tier === 'Gold') counts.Gold++;
    else counts.Silver++; // Fallback standard
  });

  return counts;
}

/**
 * Formulates the active cashier shift summary.
 * expected_cash = starting_cash + shift Cash sales - shift petty cash expenses.
 */
export function selectShiftSummary(
  activeShift: any,
  onlineTxs: SelectorOnlineTransaction[],
  offlineQueue: SelectorOfflineQueueItem[] = [],
  pettyCashExpenses: Array<{ shift_id?: string | null; amount?: number | null }> = []
): {
  id?: string;
  operatorName: string;
  shiftStatus: 'Open' | 'Closed';
  startingCash: number;
  cashSales: number;
  pettyCashOut: number;
  expectedCash: number;
  shiftDuration: string;
} {
  if (!activeShift) {
    return {
      id: undefined,
      operatorName: '',
      shiftStatus: 'Closed',
      startingCash: 0,
      cashSales: 0,
      pettyCashOut: 0,
      expectedCash: 0,
      shiftDuration: '00:00'
    };
  }

  const startingCash = Math.max(0, Math.round(Number(activeShift.starting_cash) || 0));
  const shiftStartMs = activeShift.start_time ? new Date(activeShift.start_time).getTime() : 0;
  const seenTxIds = new Set<string>();

  const belongsToShift = (txShiftId?: string | null, txCreatedAt?: string) => {
    if (txShiftId && activeShift.id) {
      return txShiftId === activeShift.id;
    }
    // Fallback untuk transaksi lama sebelum kolom shift_id diisi
    if (shiftStartMs > 0) {
      if (!txCreatedAt) return false;
      const txMs = new Date(txCreatedAt).getTime();
      return Number.isFinite(txMs) && txMs >= shiftStartMs;
    }
    return true;
  };

  const isExcludedStatus = (status?: string) =>
    status === 'Voided' || status === 'Cancelled' || status === 'Refunded';

  let cashSalesRaw = 0;
  const collectCash = (
    id: string | undefined,
    paymentMethod: string | null | undefined,
    status: string | undefined,
    shiftId: string | null | undefined,
    createdAt: string | undefined,
    amount: unknown
  ) => {
    if (id && seenTxIds.has(id)) return;
    if (id) seenTxIds.add(id);
    if (isExcludedStatus(status)) return;
    if (paymentMethod === 'Cash' && belongsToShift(shiftId, createdAt)) {
      cashSalesRaw += Math.max(0, Number(amount) || 0);
    }
  };

  if (Array.isArray(onlineTxs)) {
    onlineTxs.forEach(tx =>
      collectCash(tx.id, tx.payment_method, tx.status, tx.shift_id, tx.created_at, tx.total_amount)
    );
  }

  if (Array.isArray(offlineQueue)) {
    offlineQueue.forEach(item => {
      if (item.type !== 'CREATE_TRANSACTION' || !item.metadata) return;
      collectCash(
        item.id,
        item.metadata.payment_method,
        item.metadata.status,
        item.metadata.shift_id,
        item.created_at,
        item.metadata.total_amount
      );
    });
  }

  const cashSales = Math.round(cashSalesRaw);
  const pettyCashOut = Array.isArray(pettyCashExpenses)
    ? Math.round(
        pettyCashExpenses.reduce((sum, exp) => {
          if (activeShift.id && exp?.shift_id && exp.shift_id !== activeShift.id) return sum;
          return sum + Math.max(0, Number(exp?.amount) || 0);
        }, 0)
      )
    : 0;
  const expectedCash = Math.max(0, Math.round(startingCash + cashSales - pettyCashOut));

  // Calculate shift duration
  let shiftDuration = '00:00';
  if (activeShift.start_time) {
    const start = new Date(activeShift.start_time).getTime();
    const now = Date.now();
    const diffMs = Math.max(0, now - start);
    const hours = Math.floor(diffMs / 3600000);
    const minutes = Math.floor((diffMs % 3600000) / 60000);
    shiftDuration = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
  }

  return {
    id: activeShift.id,
    operatorName: activeShift.operator_name || 'Kasir',
    shiftStatus: (activeShift.status as any) || 'Open',
    startingCash,
    cashSales,
    pettyCashOut,
    expectedCash,
    shiftDuration
  };
}

/**
 * Aggregates booking statistics from appointment caches.
 */
export function selectBookingStatistics(appointments: any[]): {
  total: number;
  done: number;
  inProgress: number;
  scheduled: number;
} {
  const stats = { total: 0, done: 0, inProgress: 0, scheduled: 0 };
  if (!Array.isArray(appointments)) return stats;

  stats.total = appointments.length;
  appointments.forEach(app => {
    const status = app.status?.toLowerCase();
    if (status === 'done') stats.done++;
    else if (status === 'in progress') stats.inProgress++;
    else if (status === 'scheduled') stats.scheduled++;
  });

  return stats;
}

/**
 * Builds the System Diagnostics ViewModel with role gating.
 * Returns null if user is not Owner/Manager (Selector-level gate).
 */
export function selectSystemDiagnostics(
  userRole: string,
  snapshot: any,
  drift: any,
  integrity: any
): any | null {
  if (userRole !== 'Owner/Manager') {
    return null; // Strict selector-level gating
  }

  return {
    circuitBreakerStatus: snapshot?.syncEngine?.frozen ? 'OPEN' : 'CLOSED',
    circuitBreakerFailures: snapshot?.quarantine?.count || 0,
    cooldownRemainingMs: 0,
    syncFailureRate: 0,
    integrityStatus: integrity?.overallStatus || 'CLEAN',
    clockDriftMs: drift?.driftMs || 0,
    localIssues: snapshot?.quarantine?.items || [],
    recentErrors: snapshot?.recentErrors || []
  };
}

export interface HybridRevenueResult {
  finalRevenueSeries: Array<{ date: string; total: number }>;
  serverRevenueSeries: Array<{ date: string; total: number }>;
  offlineDeltaSeries: Array<{ date: string; total: number }>;
  conflictResolutionLog: Array<{
    type: string;
    message: string;
    timestamp: string;
  }>;
}

/**
 * Hybrid Revenue Selector: Merges aggregated server revenue series and client offline queue mutations.
 * Enforces metadata fast-path only, zero decryption, deduplicates by UUID, and limits loop iterations to 500 max.
 * Returns the final merged series, server base series, offline delta series, and conflict logs.
 */
export function selectHybridRevenueSeries(
  serverRevenue: Array<{ date: string; total: number }>,
  offlineQueue: SelectorOfflineQueueItem[]
): HybridRevenueResult {
  const serverMap: Record<string, number> = {};
  const offlineMap: Record<string, number> = {};
  const finalMap: Record<string, number> = {};
  const conflictResolutionLog: Array<{ type: string; message: string; timestamp: string }> = [];

  // 1. Initialize server map (Immutable authority)
  if (Array.isArray(serverRevenue)) {
    serverRevenue.forEach(item => {
      if (item.date) {
        const amt = Number(item.total) || 0;
        serverMap[item.date] = amt;
        finalMap[item.date] = amt;
      }
    });
  }

  // 2. Add offline uncommitted transactions (overlay delta)
  const maxOfflineItems = 500;
  const pendingOfflineTxs = (offlineQueue || [])
    .filter(item => {
      const isPendingTx = item.type === 'CREATE_TRANSACTION';
      const metadataStatus = (item.metadata as any)?.status;
      const isNotRefundedOrCancelled = metadataStatus !== 'Refunded' && metadataStatus !== 'Cancelled';
      return isPendingTx && isNotRefundedOrCancelled && item.metadata && item.metadata.total_amount !== undefined;
    })
    .slice(0, maxOfflineItems);

  const processedIds = new Set<string>();

  pendingOfflineTxs.forEach(item => {
    if (item.id) {
      if (processedIds.has(item.id)) {
        conflictResolutionLog.push({
          type: 'DUPLICATE_OFFLINE_ID',
          message: `Deduplicated offline transaction UUID ${item.id}`,
          timestamp: new Date().toISOString()
        });
        return;
      }
      processedIds.add(item.id);

      // Extract date in YYYY-MM-DD Jakarta timezone
      let dateStr: string;
      try {
        dateStr = item.created_at 
          ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(item.created_at))
          : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      } catch (err) {
        dateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      }

      const amount = Number(item.metadata?.total_amount) || 0;

      offlineMap[dateStr] = (offlineMap[dateStr] || 0) + amount;
      finalMap[dateStr] = (finalMap[dateStr] || 0) + amount;
    }
  });

  // 3. Map back to arrays and sort
  const serverRevenueSeries = Object.entries(serverMap).map(([date, total]) => ({
    date,
    total
  })).sort((a, b) => a.date.localeCompare(b.date));

  const offlineDeltaSeries = Object.entries(offlineMap).map(([date, total]) => ({
    date,
    total
  })).sort((a, b) => a.date.localeCompare(b.date));

  const finalRevenueSeries = Object.entries(finalMap).map(([date, total]) => ({
    date,
    total
  })).sort((a, b) => a.date.localeCompare(b.date));

  return {
    finalRevenueSeries,
    serverRevenueSeries,
    offlineDeltaSeries,
    conflictResolutionLog
  };
}

function getCommissionPeriodCutoffMs(period: CommissionPeriod, referenceDate: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(referenceDate);

  const y = parts.find(p => p.type === 'year')!.value;
  const m = parts.find(p => p.type === 'month')!.value;
  const d = parts.find(p => p.type === 'day')!.value;
  const todayStartMs = new Date(`${y}-${m}-${d}T00:00:00+07:00`).getTime();

  if (period === 'today') return todayStartMs;
  if (period === 'week') return todayStartMs - 6 * 24 * 60 * 60 * 1000;
  return new Date(`${y}-${m}-01T00:00:00+07:00`).getTime();
}

// Rekap otomatis komisi per kapster (online + antrean offline terdeduplikasi, tanpa Voided)
export function selectBarberCommissionReport(
  therapists: Array<{ id: string; nama: string; is_active?: boolean; commission_rate?: number }>,
  onlineTxs: SelectorOnlineTransaction[],
  offlineQueue: SelectorOfflineQueueItem[] = [],
  period: CommissionPeriod = 'today',
  referenceDate: Date = new Date()
): BarberCommissionReport {
  const cutoffMs = getCommissionPeriodCutoffMs(period, referenceDate);
  const rowsMap = new Map<string, BarberCommissionRow>();

  (therapists || []).forEach(t => {
    if (t.is_active === false) return;
    rowsMap.set(t.id, {
      therapistId: t.id,
      therapistName: t.nama,
      commissionRate: sanitizeCommissionRate(t.commission_rate),
      serviceCount: 0,
      grossRevenue: 0,
      totalCommission: 0,
    });
  });

  const allTherapistLookup = new Map((therapists || []).map(t => [t.id, t]));
  const seenTxIds = new Set<string>();
  let unassignedServices = 0;

  const isExcludedStatus = (status?: string) =>
    status === 'Voided' || status === 'Cancelled' || status === 'Refunded';

  const processTransaction = (
    txId: string | undefined,
    status: string | undefined,
    createdAt: string | undefined,
    items: SelectorTransactionItem[] | undefined
  ) => {
    if (!Array.isArray(items) || items.length === 0) return;
    if (txId && seenTxIds.has(txId)) return;
    if (txId) seenTxIds.add(txId);
    if (isExcludedStatus(status)) return;

    const txMs = createdAt ? new Date(createdAt).getTime() : Date.now();
    if (!Number.isFinite(txMs) || txMs < cutoffMs) return;

    items.forEach(item => {
      const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
      const price = Math.max(0, Number(item.price_at_sale) || 0);
      const lineRevenue = Math.round(price * qty);

      if (!item.therapist_id) {
        unassignedServices += qty;
        return;
      }

      let row = rowsMap.get(item.therapist_id);
      if (!row) {
        const ref = allTherapistLookup.get(item.therapist_id);
        row = {
          therapistId: item.therapist_id,
          therapistName: ref?.nama || 'Kapster Nonaktif',
          commissionRate: sanitizeCommissionRate(ref?.commission_rate ?? item.commission_rate),
          serviceCount: 0,
          grossRevenue: 0,
          totalCommission: 0,
        };
        rowsMap.set(item.therapist_id, row);
      }

      const itemRate = sanitizeCommissionRate(item.commission_rate ?? row.commissionRate);
      const itemCommission = item.commission_amount !== undefined && item.commission_amount !== null
        ? Math.max(0, Math.round(Number(item.commission_amount) || 0))
        : Math.round((lineRevenue * itemRate) / 100);

      row.serviceCount += qty;
      row.grossRevenue += lineRevenue;
      row.totalCommission += itemCommission;
    });
  };

  if (Array.isArray(onlineTxs)) {
    onlineTxs.forEach(tx =>
      processTransaction(tx.id, tx.status, tx.created_at, tx.transaction_items)
    );
  }

  if (Array.isArray(offlineQueue)) {
    offlineQueue.forEach(item => {
      if (item.type !== 'CREATE_TRANSACTION' || !item.metadata) return;
      processTransaction(item.id, item.metadata.status, item.created_at, item.metadata.items);
    });
  }

  const rows = Array.from(rowsMap.values()).sort((a, b) =>
    b.totalCommission - a.totalCommission ||
    b.serviceCount - a.serviceCount ||
    a.therapistName.localeCompare(b.therapistName)
  );

  const totalServices = rows.reduce((sum, r) => sum + r.serviceCount, 0);
  const totalRevenue = rows.reduce((sum, r) => sum + r.grossRevenue, 0);
  const totalCommission = rows.reduce((sum, r) => sum + r.totalCommission, 0);

  return {
    rows,
    totalServices,
    totalRevenue,
    totalCommission,
    unassignedServices,
  };
}
