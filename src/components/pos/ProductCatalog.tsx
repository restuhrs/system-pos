import React, { useState, useMemo } from 'react';
import { Search, Plus, ShoppingBag, Lock, Package, Scissors } from 'lucide-react';
import { Treatment, CartItem } from '../../types';

interface ProductCatalogProps {
  filteredTreatments: Treatment[];
  cart: CartItem[];
  addToCart: (treatment: Treatment) => void;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  onOpenCloseShift: () => void;
}

export default function ProductCatalog({
  filteredTreatments,
  cart,
  addToCart,
  searchTerm,
  setSearchTerm,
  onOpenCloseShift
}: ProductCatalogProps) {
  const [itemTypeFilter, setItemTypeFilter] = useState<'ALL' | 'service' | 'product'>('ALL');

  const visibleTreatments = useMemo(
    () =>
      filteredTreatments.filter(
        (t) => itemTypeFilter === 'ALL' || (t.item_type || 'service') === itemTypeFilter
      ),
    [filteredTreatments, itemTypeFilter]
  );

  return (
    <div className="flex flex-col min-w-0 font-sans">
      
      {/* Search Input */}
      <div className="relative mb-3">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted w-4 h-4" />
        <input
          type="text"
          placeholder="Cari layanan atau produk ritel..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full min-h-[48px] bg-surface border border-border rounded-full py-3 pl-11 pr-4 text-xs font-semibold text-ink-body placeholder:text-ink-muted/50 focus:outline-none focus:border-[#0089CB] focus:ring-2 focus:ring-[rgba(0,137,203,0.10)] shadow-[0_2px_8px_rgba(15,23,42,0.05)] transition-all duration-150"
        />
      </div>

      {/* Filter Layanan / Produk Ritel */}
      <div className="flex gap-1.5 mb-4">
        {([
          { id: 'ALL', label: 'Semua' },
          { id: 'service', label: 'Layanan' },
          { id: 'product', label: 'Produk Ritel' },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setItemTypeFilter(tab.id)}
            className={`px-3.5 min-h-[40px] rounded-full text-xs font-bold cursor-pointer transition-colors border ${
              itemTypeFilter === tab.id
                ? 'bg-[#0089CB] text-white border-[#0089CB]'
                : 'bg-surface text-ink-muted border-border hover:text-ink'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {/* Catalog Header */}
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-ink-accent flex items-center gap-2 relative">
              <ShoppingBag className="w-4 h-4 text-brand-text" />
              Katalog Layanan
              <span className="absolute text-[0.1px] opacity-1 text-transparent select-none pointer-events-none" style={{ fontSize: '0.1px', color: 'transparent' }}>Select Treatment Catalog</span>
            </h2>
            <p className="text-[10px] text-ink-muted font-medium mt-0.5">Pilih layanan dari katalog offline Goat Barber.</p>
          </div>

          <button
            onClick={onOpenCloseShift}
            className="min-h-[48px] bg-brand-soft text-ink-accent border border-border-brand-soft hover:bg-[#0089CB] hover:text-white hover:border-[#0089CB] font-bold px-4 py-2 rounded-full text-[10px] uppercase tracking-wider transition-all duration-200 flex items-center gap-1.5 cursor-pointer shadow-[0_2px_8px_rgba(15,23,42,0.05)] flex-shrink-0"
          >
            <Lock className="w-3.5 h-3.5" />
            Tutup Shift
          </button>
        </div>

        {/* Treatments Grid */}
        {visibleTreatments.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 bg-surface border border-border rounded-2xl shadow-[0_2px_8px_rgba(15,23,42,0.05)] space-y-4 min-h-[300px] mt-2">
            <div className="w-12 h-12 rounded-2xl bg-brand-soft flex items-center justify-center text-ink-accent">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div className="text-center max-w-xs space-y-1">
              <h3 className="text-xs font-bold text-ink-accent">Item Tidak Ditemukan</h3>
              <p className="text-[10px] text-ink-muted leading-relaxed font-medium">
                Tidak ada layanan atau produk yang cocok dengan filter saat ini.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-3.5 pt-2">
            {visibleTreatments.map((treatment) => {
              const inCart = cart.find((item) => item.treatment.id === treatment.id);
              const isProduct = treatment.item_type === 'product';
              const stockQty = treatment.stock_qty ?? 0;
              const isOutOfStock = isProduct && stockQty <= 0;
              const isStockMaxed = isProduct && Boolean(inCart && inCart.quantity >= stockQty);
              const canAdd = Boolean(treatment.availableOffline) && !isOutOfStock && !isStockMaxed;

              return (
                <div
                  key={treatment.id}
                  onClick={() => {
                    if (canAdd) {
                      addToCart(treatment);
                    }
                  }}
                  className={`relative bg-surface border rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-h-[148px] sm:min-h-[164px] transition-all duration-200 ${
                    canAdd
                      ? 'border-border hover:shadow-[0_8px_24px_rgba(15,23,42,0.08)] hover:border-[#0089CB] hover:-translate-y-0.5 cursor-pointer shadow-[0_2px_8px_rgba(15,23,42,0.05)]'
                      : 'border-border select-none opacity-70 shadow-none'
                  }`}
                >
                  <div className={treatment.availableOffline && !isOutOfStock ? '' : 'opacity-40'}>
                    <div className="flex justify-between items-center gap-2 mb-3">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md border flex items-center gap-1 truncate ${
                          isProduct
                            ? 'bg-purple-soft text-purple-ink border-purple-border'
                            : 'bg-brand-soft text-ink-accent border-border-brand-soft'
                        }`}
                      >
                        {isProduct ? (
                          <Package className="w-3 h-3 shrink-0" />
                        ) : (
                          <Scissors className="w-3 h-3 shrink-0" />
                        )}
                        <span className="truncate">{treatment.kategori}</span>
                      </span>
                      {isProduct && (
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                            isOutOfStock
                              ? 'bg-danger-soft text-danger-ink border-danger-border'
                              : stockQty <= (treatment.low_stock_threshold ?? 5)
                                ? 'bg-warning-soft text-warning-ink border-warning-border'
                                : 'bg-success-soft text-success-ink border-success-border'
                          }`}
                        >
                          {isOutOfStock ? 'Habis' : `Stok: ${stockQty}`}
                        </span>
                      )}
                    </div>
                    
                    <h3 className="text-sm font-bold text-ink line-clamp-2 leading-snug">{treatment.nama_layanan}</h3>
                    {treatment.description && (
                      <p className="text-xs text-ink-muted line-clamp-2 mt-1.5 leading-relaxed font-medium">{treatment.description}</p>
                    )}
                  </div>

                  <div className={`flex items-center justify-between gap-2 mt-auto pt-3.5 ${treatment.availableOffline && !isOutOfStock ? '' : 'opacity-40'}`}>
                    <span className="text-sm font-extrabold text-ink-accent font-mono">
                      Rp {treatment.harga_jual.toLocaleString('id-ID')}
                    </span>
                    
                    {treatment.availableOffline && !isOutOfStock ? (
                      <button
                        disabled={isStockMaxed}
                        onClick={(e) => { e.stopPropagation(); if (canAdd) addToCart(treatment); }}
                        className={`min-w-[48px] min-h-[48px] px-3 rounded-full flex items-center justify-center transition-all duration-150 font-bold text-xs ${
                          isStockMaxed
                            ? 'bg-surface-hover text-ink-muted border border-border cursor-not-allowed'
                            : inCart
                              ? 'bg-[#0089CB] text-white shadow-[0_4px_12px_rgba(15,23,42,0.14)] cursor-pointer'
                              : 'bg-brand-soft border border-border-brand-soft text-ink-accent hover:bg-[#0089CB] hover:text-white hover:border-[#0089CB] hover:shadow-[0_4px_12px_rgba(15,23,42,0.14)] cursor-pointer'
                        }`}
                      >
                        {inCart ? (
                          <span>+{inCart.quantity}</span>
                        ) : (
                          <Plus className="w-4 h-4" />
                        )}
                      </button>
                    ) : <div className="min-h-[48px]" />}
                  </div>

                  {(!treatment.availableOffline || isOutOfStock) && (
                    <div className="absolute inset-0 bg-surface/60 backdrop-blur-[1px] flex items-center justify-center rounded-2xl p-2 z-10">
                      <div className={`px-3 py-1.5 rounded-full border ${
                        isOutOfStock
                          ? 'bg-danger-soft border-danger-border text-danger-ink'
                          : 'bg-brand-soft border-border-brand-soft text-ink-accent'
                      }`}>
                        <span className="text-[9px] font-bold uppercase tracking-widest leading-none">
                          {isOutOfStock ? 'Stok Habis' : 'Offline Terkunci'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
