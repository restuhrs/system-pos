import React from 'react';
import { Trash2, FileText, AlertCircle, CloudOff, Camera, CheckCircle, Info, ShoppingBag, Scissors } from 'lucide-react';
import { CartItem, Customer, Discount, Therapist } from '../../types';
import PaymentSelector from './PaymentSelector';

interface CartPanelProps {
  cart: CartItem[];
  removeFromCart: (treatmentId: string) => void;
  barbers?: Therapist[];
  onSelectBarber?: (treatmentId: string, therapistId: string) => void;
  subtotal: number;
  discountAmount: number;
  activeDiscount: Discount | null;
  grandTotal: number;
  activeCustomer: Customer;
  selectedCustomerId: string;
  setSelectedCustomerId: (id: string) => void;
  customers: Customer[];
  CHECKOUT_V2_ENABLED: boolean;
  isCheckoutDisabled: boolean;
  hasPendingClose: boolean;
  requiresOfflineVerification: boolean;
  offlineVerificationMode: 'sender' | 'photo';
  setOfflineVerificationMode: (mode: 'sender' | 'photo') => void;
  senderName: string;
  setSenderName: (name: string) => void;
  compressedImageMeta: { originalSizeKB: number; sizeKB: number; base64: string } | null;
  isCompressing: boolean;
  triggerFileSelect: () => void;
  handleCheckout: () => void;
  paymentMethod: 'Cash' | 'QRIS' | 'Bank Transfer';
  setPaymentMethod: (method: 'Cash' | 'QRIS' | 'Bank Transfer') => void;
  isOnline: boolean;
}

export default function CartPanel({
  cart,
  removeFromCart,
  barbers = [],
  onSelectBarber,
  subtotal,
  discountAmount,
  activeDiscount,
  grandTotal,
  activeCustomer,
  selectedCustomerId,
  setSelectedCustomerId,
  customers,
  CHECKOUT_V2_ENABLED,
  isCheckoutDisabled,
  hasPendingClose,
  requiresOfflineVerification,
  offlineVerificationMode,
  setOfflineVerificationMode,
  senderName,
  setSenderName,
  compressedImageMeta,
  isCompressing,
  triggerFileSelect,
  handleCheckout,
  paymentMethod,
  setPaymentMethod,
  isOnline,
}: CartPanelProps) {
  
  // Get dynamic loyalty tier badge classes
  const getTierGradient = (tier: string) => {
    switch (tier) {
      case 'Platinum':
        return 'from-slate-200 to-zinc-400 text-ink border border-zinc-300';
      case 'Gold':
        return 'from-amber-200 to-yellow-400 text-amber-950 border border-amber-300';
      case 'Silver':
      default:
        return 'from-[#B9E7FE] to-[#E3F5FE] text-ink border border-border';
    }
  };

  return (
    <aside className="w-full flex-shrink-0 flex flex-col h-full min-h-0 bg-surface border border-border rounded-2xl shadow-[0_8px_24px_rgba(15,23,42,0.05)] overflow-hidden font-sans">
      
      {/* Customer Header Selector */}
      <div className="p-4 border-b border-border bg-surface space-y-3 flex-shrink-0">
        {CHECKOUT_V2_ENABLED ? (
          <div className="p-3 bg-brand-soft border border-border-brand-soft rounded-xl flex items-start gap-2.5">
            <Info className="w-4 h-4 text-ink-accent mt-0.5 flex-shrink-0" />
            <span className="text-[10px] font-semibold text-ink-accent leading-relaxed">
              Checkout Cepat Aktif — Data pelanggan dapat ditambahkan setelah transaksi selesai.
            </span>
          </div>
        ) : (
          <div className="flex justify-between items-center">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-ink-accent truncate">{activeCustomer.name}</h3>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="min-h-[48px] text-xs font-bold bg-brand-soft px-3 py-2 rounded-lg border border-border-brand-soft text-ink-accent focus:outline-none focus:border-[#0089CB] cursor-pointer"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <span className={`mt-1.5 inline-block text-[9px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider bg-gradient-to-r ${getTierGradient(activeCustomer.tier)}`}>
                💎 {activeCustomer.tier} MEMBER
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Scrollable Middle Area (Cart Items + Offline Verification) */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
        {/* Cart Items List */}
        <div className="flex-1 min-h-[110px] p-4 sm:p-5 flex flex-col gap-3 sm:gap-4">
        {cart.length > 0 ? (
          cart.map((item) => (
            <div key={item.treatment.id} className="border-b border-border/70 pb-3 space-y-2">
              <div className="flex justify-between items-start">
                <div className="flex-1 min-w-0 pr-2">
                  <h4 className="text-xs font-bold text-ink truncate leading-normal">{item.treatment.nama_layanan}</h4>
                  <p className="text-[10px] text-ink-muted mt-1 font-semibold">
                    {item.quantity} x Rp {item.treatment.harga_jual.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="text-right flex flex-col items-end flex-shrink-0 ml-2">
                  <span className="text-xs font-bold text-ink-accent font-mono whitespace-nowrap">
                    Rp {(item.treatment.harga_jual * item.quantity).toLocaleString('id-ID')}
                  </span>
                  <button
                    onClick={() => removeFromCart(item.treatment.id)}
                    className="min-w-[48px] min-h-[48px] flex items-center justify-center text-danger-ink mt-1 opacity-80 hover:opacity-100 transition-opacity hover:bg-danger-soft rounded-xl cursor-pointer"
                    aria-label="Hapus item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {onSelectBarber && barbers.length > 0 && (
                <div className="relative">
                  <Scissors className="w-3.5 h-3.5 text-brand-text absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    aria-label={`Pilih kapster untuk ${item.treatment.nama_layanan}`}
                    value={item.therapist_id || ''}
                    onChange={(e) => onSelectBarber(item.treatment.id, e.target.value)}
                    className={`w-full min-h-[48px] pl-8 pr-3 py-2 rounded-xl text-xs font-semibold bg-surface-dim text-ink focus:outline-none focus:border-[#0089CB] cursor-pointer border transition-colors ${
                      item.therapist_id ? 'border-border-brand-soft' : 'border-amber-400/60'
                    }`}
                  >
                    <option value="">— Pilih Kapster (Opsional) —</option>
                    {barbers.map((barber) => (
                      <option key={barber.id} value={barber.id}>
                        {barber.nama}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ))
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3.5">
            <div className="w-12 h-12 rounded-2xl bg-brand-soft border border-border-brand-soft flex items-center justify-center text-ink-accent animate-pulse">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div className="max-w-[200px]">
              <span className="font-bold text-ink-accent block text-xs">Keranjang Kosong</span>
              <span className="text-[10px] text-ink-muted font-medium block mt-1 leading-relaxed">
                Pilih layanan dari katalog di sebelah kiri untuk menambah ke keranjang.
              </span>
            </div>
          </div>
        )}
        </div>

        {/* Offline Verification */}
        {requiresOfflineVerification && (
        <div className="border-t border-border bg-surface">
          <div className="flex items-center gap-2 px-4 py-2 bg-surface-dim border-b border-border">
            <CloudOff className="w-3.5 h-3.5 text-[#C85C5C] flex-shrink-0" />
            <p className="text-[10px] font-bold text-[#C85C5C] leading-tight">
              Mode Offline Aktif — Verifikasi pembayaran diperlukan.
            </p>
          </div>

          {/* Verification Option Toggles */}
          <div className="flex border-b border-border bg-surface-dim">
            <button
              type="button"
              onClick={() => setOfflineVerificationMode('sender')}
              className={`flex-1 min-h-[48px] py-2 text-[10px] font-bold uppercase tracking-wider text-center border-b-2 transition-all cursor-pointer ${
                offlineVerificationMode === 'sender'
                  ? 'border-[#C5A880] text-ink bg-surface'
                  : 'border-transparent text-ink-muted hover:bg-surface/40'
              }`}
            >
              Opsi A: Nama Pengirim
            </button>
            <button
              type="button"
              onClick={() => setOfflineVerificationMode('photo')}
              className={`flex-1 min-h-[48px] py-2 text-[10px] font-bold uppercase tracking-wider text-center border-b-2 transition-all cursor-pointer ${
                offlineVerificationMode === 'photo'
                  ? 'border-[#C5A880] text-ink bg-surface'
                  : 'border-transparent text-ink-muted hover:bg-surface/40'
              }`}
            >
              Opsi B: Bukti Transfer
            </button>
          </div>

          <div className="p-4">
            {offlineVerificationMode === 'sender' ? (
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-ink">
                  Nama Pengirim Rekening
                </label>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  className={`w-full min-h-[48px] bg-surface-dim border rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-[#0089CB] transition-all text-ink ${
                    senderName.trim().length === 0 ? 'border-[#C85C5C]/50' : 'border-border'
                  }`}
                  placeholder="Contoh: BCA Dian / Atas Nama Budi..."
                />
                {senderName.trim().length === 0 && (
                  <p className="text-[10px] text-[#C85C5C] font-semibold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> Wajib diisi untuk verifikasi offline.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div
                  onClick={triggerFileSelect}
                  className="border-2 border-dashed border-border rounded-xl p-4 text-center cursor-pointer hover:bg-surface-dim/50 transition-all flex flex-col items-center justify-center gap-1.5 h-24"
                >
                  {isCompressing ? (
                    <div className="space-y-1 text-center animate-pulse">
                      <span className="text-[10px] font-bold text-ink">OPTIMIZING IMAGE...</span>
                    </div>
                  ) : compressedImageMeta ? (
                    <div className="flex items-center gap-2 text-left w-full">
                      <div className="w-10 h-10 rounded border border-border bg-surface-dim flex-shrink-0 overflow-hidden">
                        <img src={compressedImageMeta.base64} alt="Compressed preview" className="object-cover w-full h-full" referrerPolicy="no-referrer" />
                      </div>
                      <div className="flex-1 min-w-0 text-[10px]">
                        <span className="font-bold text-ink truncate block">receipt_800x600.jpg</span>
                        <div className="flex gap-2 text-[9px] text-ink-muted mt-0.5">
                          <span className="line-through">{(compressedImageMeta.originalSizeKB / 1024).toFixed(1)}MB</span>
                          <span className="text-[#4F8A6B] font-bold">{compressedImageMeta.sizeKB}KB</span>
                        </div>
                      </div>
                      <div className="bg-surface-dim text-[#4F8A6B] border border-border px-2 py-0.5 rounded text-[8px] font-bold">
                        &lt;150KB
                      </div>
                    </div>
                  ) : (
                    <>
                      <Camera className="w-5 h-5 text-brand-text" />
                      <span className="text-xs font-semibold text-ink">Ambil / Unggah Foto Struk</span>
                      <span className="text-[9px] text-ink-muted">Max 800x600px, Auto-kompresi</span>
                    </>
                  )}
                </div>

                {!compressedImageMeta && !isCompressing && (
                  <p className="text-[10px] text-[#C85C5C] font-semibold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> Foto bukti transfer wajib diunggah.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
        )}

        {/* Cash Offline Notice */}
        {!isOnline && paymentMethod === 'Cash' && (
          <div className="border-t border-border px-4 py-2.5 bg-success-soft flex items-center gap-2">
            <CheckCircle className="w-3.5 h-3.5 text-success-ink flex-shrink-0" />
            <p className="text-[10px] font-semibold text-success-ink">
              Tunai (Cash) offline tidak membutuhkan verifikasi. Transaksi disimpan ke antrean lokal.
            </p>
          </div>
        )}
      </div>

      {/* Pricing Summary */}
      <div className="p-4 bg-surface-dim border-t border-border space-y-2 text-xs font-semibold flex-shrink-0">
        <div className="flex justify-between items-center gap-2">
          <span className="text-ink-muted font-normal truncate">Subtotal</span>
          <span className="font-bold font-mono text-ink-body whitespace-nowrap text-right flex-shrink-0">
            Rp {subtotal.toLocaleString('id-ID')}
          </span>
        </div>
        {discountAmount > 0 && activeDiscount && (
          <div className="flex justify-between items-center text-green-600 gap-2">
            <span className="font-normal truncate">
              Diskon ({activeDiscount.nama})
            </span>
            <span className="font-bold font-mono whitespace-nowrap text-right flex-shrink-0">
              - Rp {discountAmount.toLocaleString('id-ID')}
            </span>
          </div>
        )}
        <div className="pt-2.5 border-t border-border flex justify-between items-center gap-2">
          <span className="text-sm font-extrabold text-ink-accent truncate">Grand Total</span>
          <span className="text-sm font-extrabold text-ink-accent font-mono whitespace-nowrap text-right flex-shrink-0">
            Rp {grandTotal.toLocaleString('id-ID')}
          </span>
        </div>
      </div>

      {/* Payment Selection */}
      <div className="flex-shrink-0">
        <PaymentSelector
          paymentMethod={paymentMethod}
          setPaymentMethod={setPaymentMethod}
        />
      </div>

      {/* Checkout Execution Button */}
      <div className="p-4 pt-3 bg-surface flex-shrink-0">
        <button
          onClick={handleCheckout}
          disabled={isCheckoutDisabled}
          id="checkout-btn"
          className={`w-full min-h-[48px] py-3.5 rounded-full font-bold uppercase tracking-wider text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
            isCheckoutDisabled
              ? 'bg-surface-hover text-ink-muted border border-border cursor-not-allowed opacity-60 shadow-none'
              : 'bg-[#0089CB] text-white hover:bg-[#006396] shadow-[0_4px_20px_rgba(15,23,42,0.14)] hover:shadow-[0_6px_28px_rgba(15,23,42,0.14)] hover:-translate-y-0.5 active:translate-y-0'
          }`}
        >
          <FileText className="w-4 h-4 flex-shrink-0" />
          Checkout &amp; Print Struk
        </button>
        {hasPendingClose ? (
          <p className="text-center text-[10px] text-[#C85C5C] font-bold uppercase tracking-wide mt-2 flex items-center justify-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 text-[#C85C5C]" />
            Shift closed pending offline flush.
          </p>
        ) : isCheckoutDisabled && cart.length > 0 ? (
          <p className="text-center text-[10px] text-[#C85C5C] font-bold uppercase tracking-wide mt-2">
            Isi verifikasi pembayaran offline.
          </p>
        ) : null}
      </div>

    </aside>
  );
}
