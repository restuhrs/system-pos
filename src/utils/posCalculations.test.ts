import { describe, expect, it } from 'vitest';
import { CartItem, Discount } from '../types';
import {
  calculateCartSubtotal,
  calculateDiscountAndTotal,
  calculateItemCommission,
  calculateReceiptPayment,
} from './posCalculations';

const makeCartItem = (hargaJual: number, quantity: number): CartItem => ({
  treatment: {
    id: 'svc-1',
    nama_layanan: 'Haircut Classic',
    kategori: 'Hair',
    harga_jual: hargaJual,
  },
  quantity,
});

describe('hitungan uang (total, diskon, tunai, komisi)', () => {
  it('menghitung 2 layanan Rp50.000 dengan diskon 10% menjadi Rp90.000', () => {
    const cart = [makeCartItem(50000, 2)];
    const subtotal = calculateCartSubtotal(cart);
    const diskon10Persen: Discount = {
      id: 'disc-10',
      nama: 'Promo 10%',
      tipe: 'percentage',
      nilai: 10,
      is_active: true,
    };

    const result = calculateDiscountAndTotal(subtotal, diskon10Persen);

    expect(subtotal).toBe(100000);
    expect(result.discountAmount).toBe(10000);
    expect(result.grandTotal).toBe(90000);
  });

  it('membatasi diskon yang lebih besar dari total agar grand total tidak negatif (0)', () => {
    const diskonNominalBesar: Discount = {
      id: 'disc-nom',
      nama: 'Voucher Rp150.000',
      tipe: 'nominal',
      nilai: 150000,
      is_active: true,
    };
    const diskonPersenLebih: Discount = {
      id: 'disc-over',
      nama: 'Promo 150%',
      tipe: 'percentage',
      nilai: 150,
      is_active: true,
    };

    expect(calculateDiscountAndTotal(100000, diskonNominalBesar)).toEqual({
      discountAmount: 100000,
      grandTotal: 0,
    });
    expect(calculateDiscountAndTotal(100000, diskonPersenLebih)).toEqual({
      discountAmount: 100000,
      grandTotal: 0,
    });
  });

  it('mendeteksi uang tunai kurang dan menghitung kekurangan bayar', () => {
    const payment = calculateReceiptPayment(90000, 'Cash', '50000');

    expect(payment).toEqual({
      cashPaid: 50000,
      changeAmount: 0,
      shortfall: 40000,
      isInsufficient: true,
      isInvalidInput: false,
    });
  });

  it('menghitung kembalian saat uang tunai lebih besar dari total belanja', () => {
    const payment = calculateReceiptPayment(90000, 'Cash', '100000');

    expect(payment).toEqual({
      cashPaid: 100000,
      changeAmount: 10000,
      shortfall: 0,
      isInsufficient: false,
      isInvalidInput: false,
    });
  });

  it('menghitung komisi 0% (dan nilai negatif) tetap menghasilkan Rp0', () => {
    expect(calculateItemCommission(50000, 2, 0)).toBe(0);
    expect(calculateItemCommission(50000, 1, -15)).toBe(0);
  });

  it('menghitung komisi 40% secara akurat', () => {
    expect(calculateItemCommission(50000, 1, 40)).toBe(20000);
    expect(calculateItemCommission(50000, 2, 40)).toBe(40000);
  });
});
