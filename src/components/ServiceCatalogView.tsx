import React, { useState, useMemo } from 'react';
import {
  Search,
  Trash2,
  Edit,
  X,
  AlertCircle,
  AlertTriangle,
  Scissors,
  Package,
  Clock,
} from 'lucide-react';
import { Treatment } from '../types';

interface ServiceCatalogViewProps {
  treatments: Treatment[];
  onAddTreatment: (treatment: Treatment) => Promise<void> | void;
  onUpdateTreatment?: (treatment: Treatment) => Promise<void> | void;
  onDeleteTreatment: (id: string) => void;
  userRole?: string;
}

const SERVICE_CATEGORIES = [
  'Hair Cutting',
  'Hair Care',
  'Hair Treatment',
  'Shaving & Beard',
  'Styling',
];

const PRODUCT_CATEGORIES = [
  'Pomade & Clay',
  'Hair Tonic & Serum',
  'Beard Care',
  'Produk Ritel',
];

type TypeFilter = 'ALL' | 'service' | 'product';

export default function ServiceCatalogView({
  treatments,
  onAddTreatment,
  onUpdateTreatment,
  onDeleteTreatment,
  userRole,
}: ServiceCatalogViewProps) {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Treatment | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [formData, setFormData] = useState<{
    item_type: 'service' | 'product';
    nama_layanan: string;
    kategori: string;
    harga_jual: number | '';
    duration: number | '';
    stock_qty: number | '';
    low_stock_threshold: number | '';
    description: string;
  }>({
    item_type: 'service',
    nama_layanan: '',
    kategori: 'Hair Cutting',
    harga_jual: '',
    duration: 45,
    stock_qty: 10,
    low_stock_threshold: 5,
    description: '',
  });

  const lowStockProducts = useMemo(
    () =>
      treatments.filter(
        (t) =>
          t.item_type === 'product' &&
          (t.stock_qty ?? 0) <= (t.low_stock_threshold ?? 5)
      ),
    [treatments]
  );

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    const isNumeric =
      name === 'harga_jual' ||
      name === 'duration' ||
      name === 'stock_qty' ||
      name === 'low_stock_threshold';
    setFormData((prev) => ({
      ...prev,
      [name]: isNumeric ? (value === '' ? '' : Number(value)) : value,
    }));
  };

  const handleSwitchType = (nextType: 'service' | 'product') => {
    const defaultCat = nextType === 'product' ? PRODUCT_CATEGORIES[0] : SERVICE_CATEGORIES[0];
    setFormData((prev) => ({
      ...prev,
      item_type: nextType,
      kategori:
        nextType === 'product'
          ? PRODUCT_CATEGORIES.includes(prev.kategori)
            ? prev.kategori
            : defaultCat
          : SERVICE_CATEGORIES.includes(prev.kategori)
            ? prev.kategori
            : defaultCat,
    }));
  };

  const isPriceInvalid = formData.harga_jual === '' || Number(formData.harga_jual) <= 0;
  const showPriceError = formData.harga_jual !== '' && Number(formData.harga_jual) <= 0;
  const isStockInvalid =
    formData.item_type === 'product' &&
    (formData.stock_qty === '' || Number(formData.stock_qty) < 0);

  const filteredTreatments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return treatments.filter((t) => {
      const itemType = t.item_type || 'service';
      if (typeFilter !== 'ALL' && itemType !== typeFilter) return false;
      if (!q) return true;
      return (
        t.nama_layanan.toLowerCase().includes(q) ||
        t.kategori.toLowerCase().includes(q)
      );
    });
  }, [treatments, typeFilter, searchTerm]);

  const handleOpenAdd = (initialType: 'service' | 'product' = 'service') => {
    setEditingItem(null);
    setSubmitError(null);
    setIsSaving(false);
    setFormData({
      item_type: initialType,
      nama_layanan: '',
      kategori: initialType === 'product' ? PRODUCT_CATEGORIES[0] : SERVICE_CATEGORIES[0],
      harga_jual: '',
      duration: 45,
      stock_qty: 10,
      low_stock_threshold: 5,
      description: '',
    });
    setIsDrawerOpen(true);
  };

  const handleOpenEdit = (item: Treatment) => {
    const itemType = item.item_type === 'product' ? 'product' : 'service';
    setEditingItem(item);
    setSubmitError(null);
    setIsSaving(false);
    setFormData({
      item_type: itemType,
      nama_layanan: item.nama_layanan,
      kategori: item.kategori,
      harga_jual: item.harga_jual,
      duration: item.duration || 45,
      stock_qty: item.stock_qty ?? 0,
      low_stock_threshold: item.low_stock_threshold ?? 5,
      description: item.description || '',
    });
    setIsDrawerOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPriceInvalid || isStockInvalid) return;

    const isProduct = formData.item_type === 'product';
    const payload: Treatment = {
      id: editingItem ? editingItem.id : crypto.randomUUID(),
      nama_layanan: formData.nama_layanan.trim(),
      kategori: formData.kategori,
      item_type: formData.item_type,
      harga_jual: Number(formData.harga_jual),
      duration: isProduct ? 5 : Math.max(1, Number(formData.duration) || 45),
      stock_qty: isProduct ? Math.max(0, Math.floor(Number(formData.stock_qty) || 0)) : null,
      low_stock_threshold: Math.max(0, Math.floor(Number(formData.low_stock_threshold) || 5)),
      description: formData.description.trim() || null,
      availableOffline: true,
      is_active: true,
    };

    try {
      setIsSaving(true);
      setSubmitError(null);
      if (editingItem && onUpdateTreatment) {
        await onUpdateTreatment(payload);
      } else {
        await onAddTreatment(payload);
      }
      setIsDrawerOpen(false);
      setEditingItem(null);
    } catch (err: any) {
      setSubmitError(err?.message || 'Gagal menyimpan data ke server.');
    } finally {
      setIsSaving(false);
    }
  };

  const categoryOptions = useMemo(() => {
    const base = formData.item_type === 'product' ? PRODUCT_CATEGORIES : SERVICE_CATEGORIES;
    if (formData.kategori && !base.includes(formData.kategori)) {
      return [formData.kategori, ...base];
    }
    return base;
  }, [formData.item_type, formData.kategori]);

  return (
    <div className="space-y-6 font-sans" id="service-catalog-view">
      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-surface rounded-2xl p-5 shadow-premium-sm border border-border">
        <div>
          <h2 className="text-lg font-bold text-ink tracking-tight">Katalog Layanan &amp; Produk</h2>
          <p className="text-[11px] text-ink-muted font-medium mt-0.5">
            Kelola layanan barber, produk ritel (pomade/haircare), harga, dan stok barang.
          </p>
        </div>

        {userRole !== 'Terapis' ? (
          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => handleOpenAdd('product')}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 min-h-[48px] bg-brand-soft text-ink-accent border border-border-brand-soft hover:bg-[#0089CB] hover:text-white transition-all font-bold rounded-xl text-xs cursor-pointer"
            >
              <Package className="w-4 h-4" />
              Produk Ritel
            </button>
            <button
              type="button"
              onClick={() => handleOpenAdd('service')}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 min-h-[48px] bg-[#0089CB] text-white hover:bg-[#0C3B54] hover:shadow-premium-md transition-all font-bold rounded-xl shadow-premium-sm text-xs cursor-pointer"
            >
              <Scissors className="w-4 h-4" />
              Layanan Baru
            </button>
          </div>
        ) : (
          <div className="text-[10px] bg-surface-hover text-ink-muted border border-border px-3 py-2 rounded-xl font-bold opacity-60 self-end">
            Mode Lihat Saja
          </div>
        )}
      </div>

      {/* Peringatan Stok Menipis / Habis */}
      {lowStockProducts.length > 0 && (
        <div className="bg-warning-soft border border-warning-border rounded-2xl p-4 flex items-start gap-3 text-xs text-warning-ink">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1 min-w-0">
            <p className="font-bold">
              {lowStockProducts.length} produk ritel stok menipis / habis:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {lowStockProducts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => userRole !== 'Terapis' && handleOpenEdit(item)}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-surface/80 border border-warning-border text-ink hover:border-[#0089CB] cursor-pointer"
                >
                  {item.nama_layanan}:{' '}
                  <span className={(item.stock_qty ?? 0) === 0 ? 'text-danger-ink' : 'text-warning-ink'}>
                    {item.stock_qty ?? 0} pcs
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Filter & Pencarian */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div className="flex gap-1 bg-surface-dim p-1 rounded-xl border border-border">
          {([
            { id: 'ALL', label: 'Semua' },
            { id: 'service', label: 'Layanan' },
            { id: 'product', label: 'Produk Ritel' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`flex-1 sm:flex-none px-4 min-h-[44px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                typeFilter === tab.id
                  ? 'bg-surface text-ink-accent shadow-sm border border-border/50'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-text w-3.5 h-3.5" />
          <input
            type="text"
            placeholder="Cari layanan atau produk..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full min-h-[48px] bg-surface border border-border rounded-xl py-2 pl-9 pr-4 text-xs font-semibold focus:outline-none focus:border-[#0089CB] text-ink placeholder:text-ink-muted/50"
          />
        </div>
      </div>

      {/* Grid of Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {filteredTreatments.map((treatment) => {
          const isProduct = treatment.item_type === 'product';
          const stockQty = treatment.stock_qty ?? 0;
          const threshold = treatment.low_stock_threshold ?? 5;
          const isOut = isProduct && stockQty <= 0;
          const isLow = isProduct && stockQty > 0 && stockQty <= threshold;

          return (
            <div
              key={treatment.id}
              className={`bg-surface border rounded-2xl p-5 shadow-premium-sm hover:shadow-premium-md transition-all relative overflow-hidden group flex flex-col justify-between ${
                isOut ? 'border-danger-border' : isLow ? 'border-warning-border' : 'border-border'
              }`}
            >
              <div>
                <div className="flex justify-between items-start gap-2 mb-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2.5 py-1 rounded-md text-[9px] font-bold tracking-wider uppercase border flex items-center gap-1 ${
                        isProduct
                          ? 'bg-purple-soft text-purple-ink border-purple-border'
                          : 'bg-brand-soft text-ink-accent border-border-brand-soft'
                      }`}
                    >
                      {isProduct ? <Package className="w-3 h-3" /> : <Scissors className="w-3 h-3" />}
                      {treatment.kategori}
                    </span>
                  </div>

                  {userRole !== 'Terapis' && (
                    <div className="flex gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(treatment)}
                        className="min-w-[48px] min-h-[48px] flex items-center justify-center text-ink-muted hover:text-ink-accent rounded-xl hover:bg-brand-soft cursor-pointer transition-colors"
                        title="Edit item"
                        aria-label={`Edit ${treatment.nama_layanan}`}
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTreatment(treatment.id)}
                        className="min-w-[48px] min-h-[48px] flex items-center justify-center text-rose-500 hover:text-white rounded-xl hover:bg-rose-500 cursor-pointer transition-colors"
                        title="Hapus item"
                        aria-label={`Hapus ${treatment.nama_layanan}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <h3 className="text-sm font-bold text-ink mb-1.5">{treatment.nama_layanan}</h3>
                {treatment.description && (
                  <p className="text-xs text-ink-muted mb-3 leading-relaxed font-medium line-clamp-2">
                    {treatment.description}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3.5 mt-3">
                <span className="text-xs font-bold text-ink-accent font-mono bg-brand-soft px-2.5 py-1 rounded-md border border-border-brand-soft">
                  Rp {treatment.harga_jual.toLocaleString('id-ID')}
                </span>

                {isProduct ? (
                  <span
                    className={`text-[10px] font-bold font-mono px-2.5 py-1 rounded-md border ${
                      isOut
                        ? 'bg-danger-soft text-danger-ink border-danger-border'
                        : isLow
                          ? 'bg-warning-soft text-warning-ink border-warning-border'
                          : 'bg-success-soft text-success-ink border-success-border'
                    }`}
                  >
                    {isOut ? 'Stok Habis (0)' : isLow ? `Menipis: ${stockQty}` : `Stok: ${stockQty}`}
                  </span>
                ) : (
                  <span className="text-[10px] font-mono font-bold text-ink-muted flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {treatment.duration || 60} mnt
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {filteredTreatments.length === 0 && (
          <div className="col-span-full py-16 text-center text-xs text-ink-muted font-semibold">
            Tidak ada item katalog yang cocok.
          </div>
        )}
      </div>

      {/* Add / Edit Drawer Modal */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="absolute inset-0 bg-stone-900/25 backdrop-blur-xs transition-opacity"
            onClick={() => setIsDrawerOpen(false)}
          />

          <div className="relative w-full max-w-[460px] h-full bg-surface shadow-premium-lg flex flex-col border-l border-border rounded-l-3xl overflow-hidden anim-slide-in">
            <div className="flex justify-between items-center px-6 py-5 border-b border-border bg-surface-dim/20">
              <h2 className="text-base font-bold text-ink flex items-center gap-2">
                {formData.item_type === 'product' ? (
                  <Package className="w-5 h-5 text-brand-text" />
                ) : (
                  <Scissors className="w-5 h-5 text-brand-text" />
                )}
                {editingItem
                  ? `Edit ${formData.item_type === 'product' ? 'Produk Ritel' : 'Layanan'}`
                  : `Tambah ${formData.item_type === 'product' ? 'Produk Ritel' : 'Layanan Baru'}`}
              </h2>
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                className="text-ink-muted hover:text-ink transition-colors min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full hover:bg-surface-dim cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-grow flex flex-col justify-between overflow-hidden">
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs">
                {submitError && (
                  <div className="bg-danger-soft border border-danger-border p-3.5 rounded-xl text-danger-ink font-bold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                {/* Jenis Item */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-ink uppercase tracking-wider">
                    Jenis Item *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleSwitchType('service')}
                      className={`min-h-[48px] rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        formData.item_type === 'service'
                          ? 'bg-brand-soft border-[#0089CB] text-ink-accent'
                          : 'bg-surface-dim border-border text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Scissors className="w-4 h-4" />
                      Layanan Barber
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchType('product')}
                      className={`min-h-[48px] rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        formData.item_type === 'product'
                          ? 'bg-brand-soft border-[#0089CB] text-ink-accent'
                          : 'bg-surface-dim border-border text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Package className="w-4 h-4" />
                      Produk Ritel
                    </button>
                  </div>
                </div>

                {/* Nama */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-ink uppercase tracking-wider">
                    {formData.item_type === 'product' ? 'Nama Produk *' : 'Nama Layanan *'}
                  </label>
                  <input
                    type="text"
                    required
                    name="nama_layanan"
                    value={formData.nama_layanan}
                    onChange={handleInputChange}
                    placeholder={
                      formData.item_type === 'product'
                        ? 'Contoh: Matte Clay Pomade 100g'
                        : 'Contoh: Gentleman Haircut'
                    }
                    className="w-full min-h-[48px] bg-surface-dim border border-border rounded-xl px-4 py-3 font-semibold text-xs text-ink focus:outline-none focus:border-[#0089CB]"
                  />
                </div>

                {/* Kategori */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-ink uppercase tracking-wider">
                    Kategori *
                  </label>
                  <select
                    name="kategori"
                    value={formData.kategori}
                    onChange={handleInputChange}
                    className="w-full min-h-[48px] bg-surface-dim border border-border rounded-xl px-4 py-3 font-semibold text-xs text-ink focus:outline-none focus:border-[#0089CB] cursor-pointer"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Harga Jual */}
                <div className="space-y-1.5">
                  <label
                    className={`block text-[10px] font-bold uppercase tracking-wider ${
                      showPriceError ? 'text-danger-ink' : 'text-ink'
                    }`}
                  >
                    Harga Jual (IDR) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-text font-bold text-xs">
                      Rp
                    </span>
                    <input
                      type="number"
                      name="harga_jual"
                      required
                      min={1}
                      placeholder="0"
                      value={formData.harga_jual}
                      onChange={handleInputChange}
                      className={`w-full min-h-[48px] rounded-xl pl-10 pr-4 py-3 text-xs font-mono font-semibold focus:outline-none ${
                        showPriceError
                          ? 'bg-danger-soft border-2 border-red-500 text-danger-ink'
                          : 'bg-surface-dim border border-border text-ink focus:border-[#0089CB]'
                      }`}
                    />
                  </div>
                  {showPriceError && (
                    <p className="text-[11px] text-danger-ink font-semibold">
                      Harga jual harus lebih besar dari Rp 0.
                    </p>
                  )}
                </div>

                {/* Durasi (Layanan) atau Stok (Produk Ritel) */}
                {formData.item_type === 'product' ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-ink">
                        Stok Barang (pcs) *
                      </label>
                      <input
                        type="number"
                        name="stock_qty"
                        required
                        min={0}
                        value={formData.stock_qty}
                        onChange={handleInputChange}
                        className="w-full min-h-[48px] bg-surface-dim border border-border rounded-xl px-4 py-3 text-xs font-mono font-semibold text-ink focus:outline-none focus:border-[#0089CB]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-ink">
                        Batas Stok Menipis
                      </label>
                      <input
                        type="number"
                        name="low_stock_threshold"
                        min={0}
                        value={formData.low_stock_threshold}
                        onChange={handleInputChange}
                        className="w-full min-h-[48px] bg-surface-dim border border-border rounded-xl px-4 py-3 text-xs font-mono font-semibold text-ink focus:outline-none focus:border-[#0089CB]"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-ink">
                      Durasi Pengerjaan (Menit)
                    </label>
                    <input
                      type="number"
                      name="duration"
                      min={5}
                      value={formData.duration}
                      onChange={handleInputChange}
                      placeholder="45"
                      className="w-full min-h-[48px] bg-surface-dim border border-border rounded-xl px-4 py-3 text-xs font-mono font-semibold text-ink focus:outline-none focus:border-[#0089CB]"
                    />
                  </div>
                )}

                {/* Deskripsi */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-ink">
                    Deskripsi (Opsional)
                  </label>
                  <textarea
                    name="description"
                    rows={3}
                    value={formData.description}
                    onChange={handleInputChange}
                    placeholder="Keterangan singkat..."
                    className="w-full bg-surface-dim border border-border rounded-xl px-4 py-3 text-xs font-semibold text-ink focus:outline-none focus:border-[#0089CB] resize-none"
                  />
                </div>
              </div>

              <div className="px-6 py-5 border-t border-border flex justify-end gap-3 bg-surface-dim/20">
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  className="px-5 min-h-[48px] rounded-xl font-bold uppercase tracking-wider text-xs text-ink-muted border border-border hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPriceInvalid || isStockInvalid || isSaving}
                  className={`px-5 min-h-[48px] rounded-xl font-bold uppercase tracking-wider text-xs text-white transition-all cursor-pointer ${
                    isPriceInvalid || isStockInvalid || isSaving
                      ? 'bg-surface-hover text-ink-muted border border-border cursor-not-allowed opacity-60'
                      : 'bg-[#0089CB] hover:bg-[#0C3B54] shadow-premium-sm'
                  }`}
                >
                  {isSaving
                    ? 'Menyimpan...'
                    : editingItem
                      ? 'Simpan Perubahan'
                      : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
