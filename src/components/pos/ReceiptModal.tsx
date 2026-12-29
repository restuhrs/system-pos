import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, CheckCircle, Copy, FileText, Phone, Instagram, MapPin, MessageCircle, Send, Sparkle, Heart, Wallet, RotateCcw, Lock } from 'lucide-react';
import { CartItem, Customer, Discount, CashShift } from '../../types';
import {
  calculateReceiptPayment,
  formatReceiptNumber,
  getPaymentMethodLabel,
} from '../../utils/posCalculations';
import { isValidOwnerPin, sanitizeOwnerPinInput } from '../../utils/transactionHistory';
import {
  buildWhatsappShareUrl,
  formatWhatsappReceiptText,
  normalizeWhatsappPhone,
  sanitizeInitialWhatsappPhone,
  sanitizeWhatsappPhoneInput,
} from '../../utils/whatsappReceipt';
import goatLogo from '../../assets/goat-logo.jpeg';

interface ReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  transactionId?: string | null;
  receiptShiftId?: string | null;
  receiptCreatedAt?: string | null;
  isReprint?: boolean;
  isVoided?: boolean;
  allowVoid?: boolean;
  activeShift: CashShift | null;
  capturedCustomerName: string;
  activeCustomer: Customer;
  CHECKOUT_V2_ENABLED: boolean;
  paymentMethod: 'Cash' | 'QRIS' | 'Bank Transfer';
  isOnline: boolean;
  offlineVerificationMode: 'sender' | 'photo';
  senderName: string;
  cart: CartItem[];
  subtotal: number;
  discountAmount: number;
  activeDiscount: Discount | null;
  grandTotal: number;
  savedCashReceived?: number | null;
  onSaveCashReceived?: (cashReceived: number) => Promise<void> | void;
  onSaveCustomerPhone?: (phone: string) => Promise<void> | void;
  defaultShowWhatsapp?: boolean;
  showVoidInput: boolean;
  setShowVoidInput: (show: boolean) => void;
  voidReason: string;
  setVoidReason: (reason: string) => void;
  voidPin: string;
  setVoidPin: (pin: string) => void;
  voidError?: string;
  handleVoidTransaction: () => void;
  isVoiding: boolean;
}

export default function ReceiptModal({
  isOpen,
  onClose,
  transactionId,
  receiptShiftId,
  receiptCreatedAt,
  isReprint = false,
  isVoided = false,
  allowVoid = true,
  activeShift,
  capturedCustomerName,
  activeCustomer,
  CHECKOUT_V2_ENABLED,
  paymentMethod,
  isOnline,
  offlineVerificationMode,
  senderName,
  cart,
  subtotal,
  discountAmount,
  activeDiscount,
  grandTotal,
  savedCashReceived = null,
  onSaveCashReceived,
  onSaveCustomerPhone,
  defaultShowWhatsapp = false,
  showVoidInput,
  setShowVoidInput,
  voidReason,
  setVoidReason,
  voidPin,
  setVoidPin,
  voidError = '',
  handleVoidTransaction,
  isVoiding,
}: ReceiptModalProps) {
  const [customCashPaid, setCustomCashPaid] = useState<string>('');
  const [showWhatsappPanel, setShowWhatsappPanel] = useState<boolean>(defaultShowWhatsapp);
  const [whatsappPhone, setWhatsappPhone] = useState<string>('');
  const [copiedReceipt, setCopiedReceipt] = useState<boolean>(false);
  const lastSavedCashRef = useRef<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      const initialPhone = sanitizeInitialWhatsappPhone(activeCustomer.phone);
      setCustomCashPaid('');
      setWhatsappPhone(initialPhone);
      setShowWhatsappPanel(defaultShowWhatsapp || Boolean(initialPhone));
      setCopiedReceipt(false);
      lastSavedCashRef.current = null;
    }
  }, [isOpen, transactionId, activeCustomer.phone, defaultShowWhatsapp]);

  const receiptTimestamp = useMemo(
    () => (receiptCreatedAt ? new Date(receiptCreatedAt) : new Date()),
    [isOpen, transactionId, receiptCreatedAt]
  );

  const effectiveCashInput =
    isReprint && savedCashReceived !== null && savedCashReceived !== undefined
      ? String(savedCashReceived)
      : customCashPaid;

  const paymentEval = useMemo(
    () => calculateReceiptPayment(grandTotal, paymentMethod, effectiveCashInput),
    [grandTotal, paymentMethod, effectiveCashInput]
  );

  if (!isOpen) return null;

  const receiptNumber = formatReceiptNumber(transactionId, receiptShiftId ?? activeShift?.id);
  const paymentLabel = getPaymentMethodLabel(paymentMethod);
  const currentCustomerName = CHECKOUT_V2_ENABLED ? capturedCustomerName : activeCustomer.name;
  const kasirName = (activeShift?.operator_name || 'Front Desk').toUpperCase();
  const formattedDate = receiptTimestamp.toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const formattedTime = receiptTimestamp
    .toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    .replace(/\./g, ':');
  const { cashPaid, changeAmount, shortfall, isInsufficient, isInvalidInput } = paymentEval;
  const isPrintBlocked = !isReprint && paymentMethod === 'Cash' && (isInsufficient || isInvalidInput);

  const persistCashReceivedIfNeeded = async () => {
    if (isReprint || paymentMethod !== 'Cash' || !onSaveCashReceived) return;
    if (isInsufficient || isInvalidInput) return;
    if (lastSavedCashRef.current === cashPaid) return;
    lastSavedCashRef.current = cashPaid;
    await onSaveCashReceived(cashPaid);
  };

  const handlePrintClick = async () => {
    await persistCashReceivedIfNeeded();
    window.print();
  };

  const trimmedWhatsappPhone = whatsappPhone.trim();
  const normalizedWhatsappPhone = normalizeWhatsappPhone(trimmedWhatsappPhone);
  const isWhatsappPhoneInvalid = trimmedWhatsappPhone.length > 0 && !normalizedWhatsappPhone;

  const whatsappReceiptText = formatWhatsappReceiptText({
    receiptNumber,
    formattedDate,
    formattedTime,
    kasirName,
    customerName: currentCustomerName,
    paymentMethod,
    cart,
    subtotal,
    discountAmount,
    activeDiscount,
    grandTotal,
    cashPaid,
    changeAmount: isInsufficient ? 0 : changeAmount,
    isReprint,
    isVoided,
  });

  const handleSendWhatsapp = async () => {
    if (isPrintBlocked || !normalizedWhatsappPhone) return;
    await persistCashReceivedIfNeeded();
    if (onSaveCustomerPhone && normalizedWhatsappPhone !== normalizeWhatsappPhone(activeCustomer.phone)) {
      await onSaveCustomerPhone(trimmedWhatsappPhone);
    }
    const shareUrl = buildWhatsappShareUrl(normalizedWhatsappPhone, whatsappReceiptText);
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
  };

  const handleCopyWhatsappText = async () => {
    try {
      await navigator.clipboard.writeText(whatsappReceiptText);
      setCopiedReceipt(true);
      window.setTimeout(() => setCopiedReceipt(false), 2000);
    } catch {
      // Abaikan jika clipboard diblokir browser
    }
  };

  const handleCloseClick = async () => {
    await persistCashReceivedIfNeeded();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 font-sans">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-[#0D2430]/40 backdrop-blur-md" onClick={handleCloseClick} />
      
      {/* Modal Container */}
      <div className="relative bg-surface text-ink max-w-sm w-full rounded-3xl p-6 shadow-premium-lg border border-border max-h-[90vh] overflow-y-auto anim-zoom-in">
        
        {/* Success / Reprint Header */}
        <div className="flex flex-col items-center text-center no-print">
          {isReprint ? (
            <FileText className="text-[#0089CB] w-11 h-11 mb-2.5" />
          ) : (
            <CheckCircle className="text-[#4F8A6B] w-12 h-12 mb-3 animate-bounce" />
          )}
          <h3 className="text-base font-bold text-ink">
            {isReprint ? 'Cetak Ulang Nota' : 'Transaksi Sukses!'}
          </h3>
          <p className="text-[10px] text-ink-muted font-semibold mt-1">
            {isReprint
              ? isVoided
                ? 'Salinan nota untuk transaksi yang sudah dibatalkan (VOID).'
                : 'Salinan struk dari riwayat transaksi hari ini.'
              : isOnline
                ? 'Struk dicetak & data disinkronkan langsung ke database cloud.'
                : 'Struk dicetak & data disimpan ke antrean lokal.'}
          </p>
        </div>

        {/* 58mm Thermal Simulation (Pure Black & White) */}
        <div className="mt-6 flex justify-center">
          <div
            id="thermal-receipt-area"
            className="w-[240px] bg-white border border-zinc-200 rounded-lg shadow-inner text-zinc-950 p-3 select-all relative overflow-hidden animate-fade-in"
            style={{ 
              boxShadow: 'inset 0 0 0 1px #E4E4E7, 2px 2px 8px rgba(0,0,0,0.02)',
              fontFamily: 'Georgia, serif' 
            }}
          >
            {/* Header */}
            <div className="flex flex-col items-center mb-2">
              <img src={goatLogo} alt="Goat Barber Logo" className="w-12 h-12 object-contain grayscale contrast-125 mb-1" />
              <h1 className="text-[12px] font-bold text-center uppercase tracking-[0.08em] text-zinc-900 font-serif leading-tight mt-0.5">
                GOAT BARBER
              </h1>
              
              {/* Divider Line with Diamond Center */}
              <div className="w-full flex items-center justify-center my-1.5 opacity-80">
                <div className="h-[0.5px] bg-zinc-900 flex-1" />
                <div className="mx-1 text-[8px] text-zinc-900">✦</div>
                <div className="h-[0.5px] bg-zinc-900 flex-1" />
              </div>

              {/* Contact Info */}
              <div className="w-full text-[7.5px] text-zinc-700 leading-relaxed text-center space-y-0.5">
                <div className="flex items-center justify-center gap-1">
                  <Phone className="w-2.5 h-2.5 shrink-0 text-zinc-800" />
                  <span>+62 812 8114 7726</span>
                </div>
                <div className="flex items-center justify-center gap-1">
                  <Instagram className="w-2.5 h-2.5 shrink-0 text-zinc-800" />
                  <span>@GOATBARBER</span>
                </div>
                <div className="flex items-center justify-center gap-0.5 px-1 mt-0.5">
                  <MapPin className="w-2.5 h-2.5 shrink-0 text-zinc-800 mt-0.5 self-start" />
                  <span className="leading-tight text-zinc-600">
                    Ruko Hollywood Boulevard, Jl. Rodeo Drive No.27 Blok B6, Mekarmukti, Cikarang Utara, Bekasi 17530
                  </span>
                </div>
              </div>

              <div className="w-full h-[0.5px] bg-zinc-900 my-2 opacity-60" />
              <p className="text-[9px] font-bold tracking-[0.2em] text-zinc-900 font-serif my-0.5">
                {isReprint ? 'SALINAN NOTA' : 'NOTA KASIR'}
              </p>
              {isVoided && (
                <p className="text-[8px] font-bold tracking-[0.15em] text-zinc-900 border border-zinc-900 px-2 py-0.5 mt-0.5 font-mono">
                  *** VOID / DIBATALKAN ***
                </p>
              )}
            </div>

            {/* Metadata Section (Formatted with font-mono & strict spacing) */}
            <div className="w-full border-t border-b border-zinc-900 py-1.5 my-2 space-y-0.5 text-[8.5px] font-mono text-zinc-900">
              <div className="flex w-full">
                <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>No. Nota</span>
                <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                <span className="font-bold">{receiptNumber}</span>
              </div>
              <div className="flex w-full">
                <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>Tanggal</span>
                <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                <span>{formattedDate}</span>
              </div>
              <div className="flex w-full">
                <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>Jam</span>
                <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                <span>{formattedTime}</span>
              </div>
              <div className="flex w-full">
                <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>Kasir</span>
                <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                <span className="font-bold">{kasirName}</span>
              </div>
              <div className="flex w-full">
                <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>Pelanggan</span>
                <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                <span className="font-bold break-all" style={{ maxWidth: '138px' }}>{currentCustomerName}</span>
              </div>
              <div className="flex w-full">
                <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>Metode</span>
                <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                <span className="font-bold">{paymentMethod}</span>
              </div>
              {!isOnline && paymentMethod !== 'Cash' && (
                <div className="flex w-full">
                  <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>Verif.</span>
                  <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                  <span className="font-medium">
                    {offlineVerificationMode === 'photo' ? 'JPEG OK' : senderName}
                  </span>
                </div>
              )}
            </div>

            {/* Layout Table using HTML Table for continuous dotted borders and perfect alignment */}
            <table className="w-full border-collapse font-mono text-[8px] text-zinc-900 mt-2">
              <thead>
                <tr className="border-t border-b border-zinc-900 font-bold">
                  <th className="text-left py-1 font-bold" style={{ width: '105px', paddingLeft: '1px' }}>LAYANAN</th>
                  <th className="border-l border-zinc-300 border-dotted text-center py-1 font-bold" style={{ width: '25px' }}>QTY</th>
                  <th className="border-l border-zinc-300 border-dotted text-center py-1 font-bold" style={{ width: '40px' }}>HARGA</th>
                  <th className="border-l border-zinc-300 border-dotted text-right py-1 pr-1 font-bold" style={{ width: '50px' }}>SUBTOTAL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {cart.map((item, idx) => (
                  <tr key={item.treatment.id} className={idx % 2 === 1 ? 'bg-zinc-50' : ''}>
                    {/* Layanan Name with Sparkle Icon */}
                    <td className="py-1 text-left align-top" style={{ width: '105px', paddingLeft: '1px' }}>
                      <div className="flex items-start gap-1 pr-0.5">
                        <Sparkle className="w-2 h-2 text-zinc-700 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="leading-tight break-words font-medium block">{item.treatment.nama_layanan}</span>
                          {item.therapist_name && (
                            <span className="text-[7px] text-zinc-600 leading-tight block">
                              Kapster: {item.therapist_name}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    {/* Qty */}
                    <td className="border-l border-zinc-300 border-dotted text-center align-middle font-bold" style={{ width: '25px' }}>
                      {item.quantity}
                    </td>
                    <td className="border-l border-zinc-300 border-dotted text-center align-middle text-zinc-700 whitespace-nowrap" style={{ width: '40px' }}>
                      {Math.round(item.treatment.harga_jual).toLocaleString('id-ID')}
                    </td>
                    <td className="border-l border-zinc-300 border-dotted text-right pr-1 align-middle font-bold whitespace-nowrap" style={{ width: '50px' }}>
                      {Math.round(item.treatment.harga_jual * item.quantity).toLocaleString('id-ID')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals Section */}
            <div className="border-t border-zinc-900 mt-1 pt-1.5 space-y-1 text-[8.5px] font-mono">
              <div className="flex justify-between items-center text-zinc-700">
                <span>SUBTOTAL</span>
                <span className="font-medium text-zinc-900">Rp {subtotal.toLocaleString('id-ID')}</span>
              </div>
              {discountAmount > 0 && activeDiscount && (
                <div className="flex justify-between items-center text-zinc-700">
                  <span>DISKON ({activeDiscount.nama})</span>
                  <span className="font-bold text-zinc-950">- Rp {discountAmount.toLocaleString('id-ID')}</span>
                </div>
              )}
              
              <div className="border-t border-zinc-900 border-double pt-1.5 mt-1 text-[10px] font-bold flex justify-between items-center text-zinc-950 font-serif">
                <span>TOTAL</span>
                <span>Rp {grandTotal.toLocaleString('id-ID')}</span>
              </div>
            </div>

            <div className="border-t border-zinc-900 border-dotted mt-2 pt-1.5 space-y-1 text-[8.5px] font-mono text-zinc-700">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-1">
                  <Wallet className="w-2.5 h-2.5 text-zinc-800" />
                  <span>{paymentLabel}</span>
                </div>
                <span className="font-medium text-zinc-900">Rp {cashPaid.toLocaleString('id-ID')}</span>
              </div>
              {paymentMethod === 'Cash' && (
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-1">
                    <RotateCcw className="w-2.5 h-2.5 text-zinc-800" />
                    <span>{isInsufficient ? 'Kurang Bayar' : 'Kembalian (Change)'}</span>
                  </div>
                  <span className="font-bold text-zinc-950">
                    Rp {(isInsufficient ? shortfall : changeAmount).toLocaleString('id-ID')}
                  </span>
                </div>
              )}
            </div>

            {/* Footer Branding & Greetings */}
            <div className="border-t border-zinc-900 border-dotted mt-3 pt-2 text-center text-[7.5px] text-zinc-650 space-y-1.5">
              <div className="flex flex-col items-center">
                <p className="font-serif italic text-[10px] font-bold text-zinc-900 leading-none">Terima Kasih</p>
                <p className="text-[8px] font-semibold text-zinc-700 leading-tight">Atas Kunjungan Anda!</p>
                <Heart className="w-2 h-2 text-zinc-900 fill-zinc-900 mt-0.5" />
              </div>
              
              {/* Closing ornament */}
              <div className="flex justify-center text-[10px] text-zinc-900 font-serif pt-1">
                ✂
              </div>
            </div>

          </div>
        </div>

        {/* Buttons & Input */}
        <div className="mt-6 flex flex-col gap-2 no-print font-sans">
          {/* Uang Diterima Input for Cash payment (hanya saat checkout baru) */}
          {!isReprint && paymentMethod === 'Cash' && (
            <div className="bg-surface-dim border border-border rounded-2xl p-3 space-y-2 text-left">
              <label className="text-[10px] font-bold uppercase tracking-wider text-ink-body block">Jumlah Uang Diterima (Cash):</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-ink-muted">Rp</span>
                <input
                  type="number"
                  min={0}
                  value={customCashPaid}
                  onChange={(e) => setCustomCashPaid(e.target.value)}
                  placeholder={grandTotal.toString()}
                  className={`w-full min-h-[48px] text-xs py-2.5 pl-8 pr-3 rounded-xl border bg-surface focus:outline-none text-ink font-bold shadow-[0_2px_6px_rgba(0,0,0,0.02)] ${
                    isPrintBlocked
                      ? 'border-[#C85C5C] focus:border-[#C85C5C]'
                      : 'border-border focus:border-[#0089CB]'
                  }`}
                />
              </div>
              {isInvalidInput ? (
                <p className="text-[10px] font-semibold text-[#C85C5C] flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Nominal uang diterima tidak valid.
                </p>
              ) : isInsufficient ? (
                <p className="text-[10px] font-semibold text-[#C85C5C] flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Uang diterima kurang Rp {shortfall.toLocaleString('id-ID')} dari total belanja.
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2 pt-0.5">
                {[grandTotal, Math.ceil(grandTotal / 50000) * 50000, Math.ceil(grandTotal / 100000) * 100000].filter((val, i, self) => self.indexOf(val) === i).map((suggestedVal) => (
                  <button
                    key={suggestedVal}
                    onClick={() => setCustomCashPaid(suggestedVal.toString())}
                    className="min-h-[48px] px-3 py-2 text-[11px] font-bold bg-surface border border-border text-ink-body rounded-xl hover:border-[#0089CB] hover:text-[#0089CB] transition-colors cursor-pointer"
                  >
                    Rp {suggestedVal.toLocaleString('id-ID')}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={handlePrintClick}
            disabled={isPrintBlocked}
            className="w-full min-h-[48px] bg-[#0089CB] text-white font-bold uppercase tracking-wider text-xs py-3 rounded-xl hover:bg-[#006396] shadow-premium-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center gap-2 transition-all duration-150"
          >
            <FileText className="w-4 h-4" />
            Cetak Struk Thermal
          </button>

          {!showWhatsappPanel ? (
            <button
              type="button"
              onClick={() => setShowWhatsappPanel(true)}
              className="w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold uppercase tracking-wider text-xs py-3 rounded-xl shadow-premium-sm cursor-pointer flex justify-center items-center gap-2 transition-all duration-150"
            >
              <MessageCircle className="w-4 h-4" />
              Kirim Struk ke WhatsApp
            </button>
          ) : (
            <div className="bg-surface-dim border border-border rounded-2xl p-3.5 space-y-2.5 text-left">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10px] font-bold uppercase tracking-wider text-ink-body flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                  Kirim Struk via WhatsApp
                </label>
                {normalizedWhatsappPhone && (
                  <span className="text-[10px] font-mono font-bold text-emerald-600">
                    +{normalizedWhatsappPhone}
                  </span>
                )}
              </div>

              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={15}
                value={whatsappPhone}
                onChange={(e) => setWhatsappPhone(sanitizeWhatsappPhoneInput(e.target.value))}
                placeholder="081234567890"
                className={`w-full min-h-[48px] text-xs px-3.5 py-2.5 rounded-xl border bg-surface focus:outline-none text-ink font-mono font-semibold ${
                  isWhatsappPhoneInvalid
                    ? 'border-[#C85C5C] focus:border-[#C85C5C]'
                    : 'border-border focus:border-emerald-600'
                }`}
              />

              {isWhatsappPhoneInvalid && (
                <p className="text-[10px] font-semibold text-[#C85C5C] flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Wajib nomor Indonesia diawali 08 (10–14 digit angka, cth: 081234567890).
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleSendWhatsapp}
                  disabled={isPrintBlocked || !normalizedWhatsappPhone}
                  className="flex-1 min-h-[48px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold uppercase tracking-wider text-[11px] px-3 rounded-xl shadow-premium-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  Kirim WA
                </button>
                <button
                  type="button"
                  onClick={handleCopyWhatsappText}
                  className="min-h-[48px] px-3.5 bg-surface hover:bg-surface-hover border border-border text-ink-body font-bold uppercase tracking-wider text-[11px] rounded-xl cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                  title="Salin teks nota"
                >
                  {copiedReceipt ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Salin
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <button
            onClick={handleCloseClick}
            className="w-full min-h-[48px] bg-brand-secondary text-ink-accent font-bold uppercase tracking-wider text-xs py-3 rounded-xl hover:bg-[#0089CB]/20 shadow-premium-sm cursor-pointer transition-all duration-150"
          >
            {isReprint ? 'Tutup Salinan Nota' : 'Tutup & Mulai Transaksi Baru'}
          </button>

          {allowVoid && !isVoided && (
            !showVoidInput ? (
              <button
                onClick={() => setShowVoidInput(true)}
                className="w-full min-h-[48px] bg-surface-dim text-[#C85C5C] font-bold uppercase tracking-wider text-[10px] py-3 rounded-xl hover:bg-rose-500/10 transition-colors border border-border cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5" />
                Void Transaksi (Wajib PIN Owner)
              </button>
            ) : (
              <div className="bg-surface-dim border border-border rounded-2xl p-3.5 space-y-3 mt-2 text-left">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#C85C5C] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  Otorisasi Void (PIN Owner)
                </p>
                {voidError && (
                  <p className="text-[11px] font-semibold text-[#C85C5C] bg-danger-soft border border-danger-border rounded-xl p-2.5 flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{voidError}</span>
                  </p>
                )}
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-ink-muted block">Alasan Void</label>
                  <input
                    type="text"
                    value={voidReason}
                    onChange={(e) => setVoidReason(e.target.value)}
                    placeholder="Contoh: Salah input layanan / batal transaksi"
                    className="w-full min-h-[48px] text-xs p-3 rounded-xl border border-border bg-surface focus:outline-none focus:border-[#0089CB] text-ink font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-ink-muted block">PIN Owner (4–6 Digit)</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="off"
                    value={voidPin}
                    onChange={(e) => setVoidPin(sanitizeOwnerPinInput(e.target.value))}
                    placeholder="Masukkan PIN Owner"
                    className="w-full min-h-[48px] text-xs p-3 rounded-xl border border-border bg-surface focus:outline-none focus:border-[#0089CB] text-ink font-mono tracking-[0.25em] font-bold"
                  />
                </div>
                <div className="flex gap-2 font-sans">
                  <button
                    type="button"
                    onClick={() => {
                      setShowVoidInput(false);
                      setVoidPin('');
                    }}
                    className="flex-1 min-h-[48px] bg-surface border border-border text-ink font-bold uppercase tracking-wider text-[10px] py-2 rounded-xl cursor-pointer hover:bg-surface-hover"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleVoidTransaction}
                    disabled={isVoiding || !voidReason.trim() || !isValidOwnerPin(voidPin)}
                    className="flex-1 min-h-[48px] bg-[#C85C5C] text-white font-bold uppercase tracking-wider text-[10px] py-2 rounded-xl cursor-pointer hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isVoiding ? 'Memverifikasi...' : 'Konfirmasi Void'}
                  </button>
                </div>
              </div>
            )
          )}
        </div>

      </div>
    </div>
  );
}
