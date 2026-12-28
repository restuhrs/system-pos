import { CartItem, Discount } from '../types';

export interface CashVarianceEvaluation {
  isValid: boolean;
  isNegative: boolean;
  actualCash: number;
  variance: number;
  label: string;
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
