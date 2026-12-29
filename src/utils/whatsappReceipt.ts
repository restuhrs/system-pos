import { CartItem, Discount } from '../types';
import { getPaymentMethodLabel } from './posCalculations';

export interface WhatsappReceiptParams {
  receiptNumber: string;
  formattedDate: string;
  formattedTime: string;
  kasirName: string;
  customerName: string;
  paymentMethod: 'Cash' | 'QRIS' | 'Bank Transfer';
  cart: CartItem[];
  subtotal: number;
  discountAmount: number;
  activeDiscount: Discount | null;
  grandTotal: number;
  cashPaid: number;
  changeAmount: number;
  isReprint?: boolean;
  isVoided?: boolean;
}

const formatRupiah = (amount: number): string =>
  `Rp ${Math.round(Math.max(0, amount)).toLocaleString('id-ID')}`;

/** Hanya ambil karakter angka untuk input nomor WA (maks 15 digit). */
export function sanitizeWhatsappPhoneInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 15);
}

/** Normalisasi nomor WA Indonesia */
export function normalizeWhatsappPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;

  if (/^08\d{8,12}$/.test(digits)) {
    return `62${digits.slice(1)}`;
  }
  if (/^628\d{8,12}$/.test(digits)) {
    return digits;
  }

  return null;
}

export function sanitizeInitialWhatsappPhone(raw: string | null | undefined): string {
  const normalized = normalizeWhatsappPhone(raw);
  if (!normalized) return '';
  return `0${normalized.slice(2)}`;
}

export function formatWhatsappReceiptText(params: WhatsappReceiptParams): string {
  const {
    receiptNumber,
    formattedDate,
    formattedTime,
    kasirName,
    customerName,
    paymentMethod,
    cart,
    subtotal,
    discountAmount,
    activeDiscount,
    grandTotal,
    cashPaid,
    changeAmount,
    isReprint = false,
    isVoided = false,
  } = params;

  const lines: string[] = [
    '*GOAT BARBER*',
    'Ruko Hollywood Boulevard, Jl. Rodeo Drive No.27 Blok B6, Cikarang Utara',
    '------------------------------',
    isReprint ? '*SALINAN NOTA*' : '*NOTA KASIR*',
  ];

  if (isVoided) {
    lines.push('*[VOID / DIBATALKAN]*');
  }

  lines.push(
    `No. Nota : ${receiptNumber}`,
    `Tanggal  : ${formattedDate} ${formattedTime} WIB`,
    `Kasir    : ${kasirName}`,
    `Pelanggan: ${customerName}`,
    `Metode   : ${paymentMethod}`,
    '------------------------------',
    '*Rincian Transaksi:*'
  );

  for (const item of cart) {
    const qty = Math.max(1, Number(item.quantity) || 1);
    const unitPrice = Math.round(Number(item.treatment.harga_jual) || 0);
    const lineTotal = unitPrice * qty;
    lines.push(`• ${item.treatment.nama_layanan} x${qty} — ${formatRupiah(lineTotal)}`);
    if (item.therapist_name) {
      lines.push(`  _Kapster: ${item.therapist_name}_`);
    }
  }

  lines.push('------------------------------');
  lines.push(`Subtotal : ${formatRupiah(subtotal)}`);

  if (discountAmount > 0) {
    const discountLabel = activeDiscount?.nama ? `Diskon (${activeDiscount.nama})` : 'Diskon';
    lines.push(`${discountLabel} : -${formatRupiah(discountAmount)}`);
  }

  lines.push(`*TOTAL   : ${formatRupiah(grandTotal)}*`);
  lines.push(`${getPaymentMethodLabel(paymentMethod)} : ${formatRupiah(cashPaid)}`);

  if (paymentMethod === 'Cash') {
    lines.push(`Kembalian : ${formatRupiah(changeAmount)}`);
  }

  lines.push(
    '------------------------------',
    '_Terima kasih atas kunjungan Anda di Goat Barber!_',
    'IG: @GOATBARBER | WA: +62 812 8114 7726'
  );

  return lines.join('\n');
}

export function buildWhatsappShareUrl(
  phone: string | null | undefined,
  message: string
): string {
  const normalizedPhone = normalizeWhatsappPhone(phone);
  const encoded = encodeURIComponent(message);
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}
