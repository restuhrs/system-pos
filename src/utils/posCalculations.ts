import { CartItem, Discount } from '../types';

export type ReceiptPaymentMethod = 'Cash' | 'QRIS' | 'Bank Transfer';

export interface CashVarianceEvaluation {
  isValid: boolean;
  isNegative: boolean;
  actualCash: number;
  variance: number;
  label: string;
}

export interface ReceiptPaymentEvaluation {
  cashPaid: number;
  changeAmount: number;
  shortfall: number;
  isInsufficient: boolean;
  isInvalidInput: boolean;
}

export function formatReceiptNumber(
  transactionId?: string | null,
  fallbackShiftId?: string | null
): string {
  const source = (transactionId || fallbackShiftId || '').replace(/[^a-zA-Z0-9]/g, '');
  if (!source) return '#NOTA-001';
  return `#${source.slice(0, 8).toUpperCase()}`;
}

export function getPaymentMethodLabel(paymentMethod: ReceiptPaymentMethod): string {
  switch (paymentMethod) {
    case 'QRIS':
      return 'QRIS';
    case 'Bank Transfer':
      return 'Transfer Bank';
    case 'Cash':
    default:
      return 'Tunai (Cash)';
  }
}

export function calculateReceiptPayment(
  grandTotal: number,
  paymentMethod: ReceiptPaymentMethod,
  customCashInput: string
): ReceiptPaymentEvaluation {
  const safeTotal = Math.max(0, Math.round(Number(grandTotal) || 0));

  if (paymentMethod !== 'Cash') {
    return {
      cashPaid: safeTotal,
      changeAmount: 0,
      shortfall: 0,
      isInsufficient: false,
      isInvalidInput: false,
    };
  }

  const trimmed = (customCashInput || '').trim();
  if (trimmed === '') {
    return {
      cashPaid: safeTotal,
      changeAmount: 0,
      shortfall: 0,
      isInsufficient: false,
      isInvalidInput: false,
    };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return {
      cashPaid: 0,
      changeAmount: 0,
      shortfall: safeTotal,
      isInsufficient: safeTotal > 0,
      isInvalidInput: true,
    };
  }

  const cashPaid = Math.round(parsed);
  const changeAmount = Math.max(0, cashPaid - safeTotal);
  const shortfall = Math.max(0, safeTotal - cashPaid);

  return {
    cashPaid,
    changeAmount,
    shortfall,
    isInsufficient: shortfall > 0,
    isInvalidInput: false,
  };
}

export function calculateCartSubtotal(cart: CartItem[]): number {
  if (!Array.isArray(cart)) return 0;
  return cart.reduce((sum, item) => {
    const price = Math.max(0, Number(item?.treatment?.harga_jual) || 0);
    const qty = Math.max(1, Math.floor(Number(item?.quantity) || 1));
    return sum + price * qty;
  }, 0);
}

// Diskon dibatasi <= subtotal agar selaras dengan trigger DB
export function calculateDiscountAndTotal(
  subtotal: number,
  activeDiscount: Discount | null
): { discountAmount: number; grandTotal: number } {
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  const roundedSubtotal = Math.round(safeSubtotal);

  if (!activeDiscount) {
    return {
      discountAmount: 0,
      grandTotal: roundedSubtotal,
    };
  }

  const rawRate = Math.max(0, Number(activeDiscount.nilai) || 0);
  const rawDiscount =
    activeDiscount.tipe === 'percentage'
      ? (safeSubtotal * Math.min(100, rawRate)) / 100
      : rawRate;

  const discountAmount = Math.min(roundedSubtotal, Math.max(0, Math.round(rawDiscount)));
  const grandTotal = Math.max(0, roundedSubtotal - discountAmount);

  return { discountAmount, grandTotal };
}

export function sanitizeCommissionRate(rate: unknown): number {
  const parsed = Number(rate);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(100, Math.round(parsed * 100) / 100);
}

export function calculateItemCommission(
  priceAtSale: number,
  quantity: number,
  commissionRate: number
): number {
  const safePrice = Math.max(0, Number(priceAtSale) || 0);
  const safeQty = Math.max(1, Math.floor(Number(quantity) || 1));
  const safeRate = sanitizeCommissionRate(commissionRate);
  return Math.round((safePrice * safeQty * safeRate) / 100);
}

export function evaluateCashVariance(
  actualCashInput: string,
  expectedCash: number
): CashVarianceEvaluation {
  const trimmed = (actualCashInput || '').trim();
  if (trimmed === '') {
    return { isValid: false, isNegative: false, actualCash: 0, variance: 0, label: '' };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { isValid: false, isNegative: false, actualCash: 0, variance: 0, label: '' };
  }

  if (parsed < 0) {
    return { isValid: false, isNegative: true, actualCash: 0, variance: 0, label: '' };
  }

  const actualCash = Math.round(parsed);
  const safeExpected = Math.max(0, Math.round(Number(expectedCash) || 0));
  const variance = actualCash - safeExpected;

  const label =
    variance === 0
      ? 'Sesuai (Rp 0)'
      : variance > 0
      ? `Surplus +Rp ${variance.toLocaleString('id-ID')}`
      : `Defisit -Rp ${Math.abs(variance).toLocaleString('id-ID')}`;

  return { isValid: true, isNegative: false, actualCash, variance, label };
}
