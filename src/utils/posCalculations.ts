/**
 * Utilitas perhitungan murni untuk validasi dan selisih kas shift (uang laci).
 */

export interface CashVarianceEvaluation {
  isValid: boolean;
  isNegative: boolean;
  actualCash: number;
  variance: number;
  label: string;
}

/**
 * Memvalidasi input kas fisik aktual di laci dan menghitung selisih (variance)
 * terhadap ekspektasi uang di laci (expectedCash).
 */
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
