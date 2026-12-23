import React, { useState, useMemo } from 'react';
import { 
  Plus, 
  Search, 
  Trash2, 
  Edit, 
  X, 
  Info, 
  AlertCircle,
  Scissors,
  Bookmark,
  Sparkles,
  Wifi
} from 'lucide-react';
import { Treatment } from '../types';

interface ServiceCatalogViewProps {
  treatments: Treatment[];
  onAddTreatment: (treatment: Treatment) => Promise<void> | void;
  onDeleteTreatment: (id: string) => void;
  userRole?: string;
}

export default function ServiceCatalogView({ treatments, onAddTreatment, onDeleteTreatment, userRole }: ServiceCatalogViewProps) {
  const [activeCategory, setActiveCategory] = useState('Semua');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Form states
  const [formData, setFormData] = useState<{
    nama_layanan: string;
    kategori: string;
    harga_jual: number | '';
    duration: number;
    description: string;
  }>({
    nama_layanan: '',
    kategori: 'Hair Care',
    harga_jual: '',
    duration: 60,
    description: ''
  });

  // Categories list
  const categories = ['Semua', 'Hair Care', 'Reflexology', 'Body Massage'];

  // Handle inputs
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'harga_jual' || name === 'duration' 
        ? (value === '' ? '' : Number(value)) 
        : value
    }));
  };

  // Check validation error
  const isPriceInvalid = formData.harga_jual === '' || Number(formData.harga_jual) <= 0;
  const showPriceError = formData.harga_jual !== '' && Number(formData.harga_jual) <= 0;

  // Search & Filter Memo
  const filteredTreatments = useMemo(() => {
    return treatments.filter(t => {
      const matchesSearch = t.nama_layanan.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            t.kategori.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory = activeCategory === 'Semua' || t.kategori === activeCategory;
      return matchesSearch && matchesCategory;
    });
  }, [treatments, activeCategory, searchTerm]);

  // Form Submit handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPriceInvalid) return;

    const newTreatment: Treatment = {
      id: crypto.randomUUID(),
      nama_layanan: formData.nama_layanan || 'Signature Treatment',
      kategori: formData.kategori,
      harga_jual: Number(formData.harga_jual),
      description: formData.description || 'Premium treatment service.',
      availableOffline: true,
      icon: formData.kategori === 'Hair Care' ? 'content_cut' : formData.kategori === 'Reflexology' ? 'spa' : 'face'
    };

    try {
      setIsSaving(true);
      setSubmitError(null);
      await onAddTreatment(newTreatment);
      setIsDrawerOpen(false);
      
      setFormData({
        nama_layanan: '',
        kategori: 'Hair Care',
        harga_jual: '',
        duration: 60,
        description: ''
      });
    } catch (err: any) {
      console.error("Gagal menyimpan layanan ke Supabase:", err);
      setSubmitError(err.message || 'Gagal menyimpan layanan ke server cloud.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenDrawer = () => {
    setSubmitError(null);
    setIsSaving(false);
    setFormData({
      nama_layanan: '',
      kategori: 'Hair Care',
      harga_jual: '',
      duration: 60,
      description: ''
    });
    setIsDrawerOpen(true);
  };

  return (
    <div className="space-y-6 font-sans" id="service-catalog-view">
      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-surface rounded-2xl p-5 shadow-premium-sm border border-border">
        <div>
          <h2 className="text-lg font-bold text-ink tracking-tight">Service Catalog</h2>
          <p className="text-[11px] text-ink-muted font-medium mt-0.5">Manage treatment details, categories, durations, and price policies.</p>
        </div>

        {userRole !== 'Terapis' ? (
          <button 
            onClick={handleOpenDrawer}
            className="flex items-center gap-1.5 px-4 min-h-[48px] bg-[#0089CB] text-white hover:bg-[#0C3B54] hover:shadow-premium-md transition-all font-bold rounded-xl shadow-premium-sm text-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add New Service
          </button>
        ) : (
          <div className="text-[10px] bg-surface-hover text-ink-muted border border-border px-3 py-2 rounded-xl font-bold opacity-60 self-end">
            Catalog locked (Terapis Mode)
          </div>
        )}
      </div>

      {/* Nav Tabs & Search bar */}
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 border-b border-border">
        <div className="flex gap-4 md:gap-6 -mb-[1px] overflow-x-auto w-full md:w-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`font-bold text-xs min-h-[48px] flex items-center px-2 whitespace-nowrap transition-all border-b-2 cursor-pointer ${
                activeCategory === cat ? 'text-brand-text border-[#0089CB]' 
                  : 'text-ink-muted border-transparent hover:text-brand-text'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64 pb-2.5 md:pb-0">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-text w-3.5 h-3.5" />
          <input 
            type="text"
            placeholder="Cari layanan..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full min-h-[48px] bg-surface border border-border rounded-xl py-2 pl-9 pr-4 text-xs font-semibold focus:outline-none focus:border-[#0089CB] text-ink placeholder:text-ink-muted/50"
          />
        </div>
      </div>

      {/* Grid of Treatment Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
        {filteredTreatments.map((treatment) => (
          <div 
            key={treatment.id} 
            className="bg-surface border border-border rounded-2xl p-6 shadow-premium-sm hover:shadow-premium-md hover:scale-[1.01] transition-all duration-300 relative overflow-hidden group flex flex-col justify-between"
          >
            <div>
              <div className="flex justify-between items-start mb-4">
                <span className={`px-2.5 py-1 rounded-md text-[9px] font-bold tracking-wider uppercase border ${
                  treatment.kategori === 'Hair Care' 
                    ? 'bg-brand-soft text-ink-accent border-border-brand-soft' 
                    : treatment.kategori === 'Reflexology' 
                    ? 'bg-surface-dim text-ink-body border-border' 
                    : 'bg-success-soft text-success-ink border-success-border'
                }`}>
                  {treatment.kategori}
                </span>

                {userRole !== 'Terapis' && (
                  <div className="flex gap-1 lg:opacity-0 lg:group-hover:opacity-100 opacity-100 transition-opacity">
                    <button 
                      onClick={() => onDeleteTreatment(treatment.id)}
                      className="min-w-[48px] min-h-[48px] flex items-center justify-center text-rose-500 hover:text-white rounded-xl hover:bg-rose-500 cursor-pointer transition-colors"
                      title="Delete Treatment"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <h3 className="text-sm font-bold text-ink mb-2">{treatment.nama_layanan}</h3>
              <p className="text-xs text-ink-muted mb-4 leading-relaxed font-semibold">{treatment.description}</p>
            </div>

            <div className="flex items-center justify-between border-t border-border/60 pt-4.5 mt-4">
              <span className="text-xs font-bold text-ink-accent font-mono bg-brand-soft px-2.5 py-1 rounded-md border border-border-brand-soft">
                Rp {treatment.harga_jual.toLocaleString('id-ID')}
              </span>
              <div className="flex items-center gap-1.5 text-success-ink font-bold" title="Offline Available">
                <Wifi className="w-3.5 h-3.5" />
                <span className="text-[9px] uppercase tracking-wider">Offline Ok</span>
              </div>
            </div>
          </div>
        ))}

        {filteredTreatments.length === 0 && (
          <div className="col-span-full py-16 text-center text-xs text-ink-muted font-semibold">
            Tidak ada katalog layanan yang ditemukan untuk kategori "{activeCategory}".
          </div>
        )}
      </div>

      {/* Drawer Overlay Modal */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div 
            className="absolute inset-0 bg-stone-900/20 backdrop-blur-xs transition-opacity" 
            onClick={() => setIsDrawerOpen(false)}
          />

          {/* Form Panel */}
          <div className="relative w-full max-w-[460px] h-full bg-surface shadow-premium-lg flex flex-col border-l border-border rounded-l-3xl overflow-hidden anim-slide-in">
            {/* Header */}
            <div className="flex justify-between items-center px-8 py-6 border-b border-border bg-surface-dim/20">
              <h2 className="text-base font-bold text-ink flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-brand-text" />
                Tambah Layanan Baru
              </h2>
              <button 
                onClick={() => setIsDrawerOpen(false)}
                className="text-ink-muted hover:text-ink transition-colors min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full hover:bg-surface-dim cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="flex-grow flex flex-col justify-between overflow-hidden">
              <div className="flex-1 overflow-y-auto px-8 py-6 space-y-5 text-xs">
                {submitError && (
                  <div className="bg-danger-soft border border-danger-border p-3.5 rounded-xl text-danger-ink font-bold flex flex-col gap-1 mt-1">
                    <span className="flex items-center gap-1.5 text-danger-ink text-[10px] uppercase tracking-widest font-bold">
                      <AlertCircle className="w-4 h-4 text-danger-ink" />
                      Gagal Menyimpan!
                    </span>
                    <p className="text-[11px] font-bold leading-relaxed">{submitError}</p>
                  </div>
                )}

                {/* Field: Service Name */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-ink uppercase tracking-wider">Nama Layanan *</label>
                  <input 
                    type="text"
                    required
                    name="nama_layanan"
                    value={formData.nama_layanan}
                    onChange={handleInputChange}
                    placeholder="Contoh: Signature Hair Spa"
                    className="w-full bg-surface-dim border border-border rounded-xl px-4 py-3 font-semibold text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB] shadow-premium-sm transition-all"
                  />
                </div>

                {/* Field: Category */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-ink uppercase tracking-wider">Kategori *</label>
                  <select 
                    name="kategori"
                    value={formData.kategori}
                    onChange={handleInputChange}
                    className="w-full bg-surface-dim border border-border rounded-xl px-4 py-3 font-semibold text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB] shadow-premium-sm transition-all cursor-pointer"
                  >
                    <option value="Hair Care">Hair Care</option>
                    <option value="Reflexology">Reflexology</option>
                    <option value="Body Massage">Body Massage</option>
                  </select>
                </div>

                {/* Field: Price */}
                <div className="space-y-1.5 relative">
                  <label className={`block text-[10px] font-bold uppercase tracking-wider ${showPriceError ? 'text-danger-ink' : 'text-ink'}`}>
                    Harga Jual (IDR) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-text font-bold text-xs">Rp</span>
                    <input 
                      type="number"
                      name="harga_jual"
                      required
                      placeholder="0"
                      value={formData.harga_jual}
                      onChange={handleInputChange}
                      className={`w-full rounded-xl pl-10 pr-10 py-3 text-xs font-semibold focus:outline-none transition-all ${
                        showPriceError 
                          ? 'bg-danger-soft border-2 border-red-500 text-danger-ink focus:ring-2 focus:ring-red-200' 
                          : 'bg-surface-dim focus:bg-surface border border-border text-ink focus:border-[#0089CB]'
                      }`}
                    />
                    {showPriceError && (
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-danger-ink">
                        <AlertCircle className="w-4 h-4" />
                      </span>
                    )}
                  </div>
                  {showPriceError && (
                    <p className="text-xs text-danger-ink bg-danger-soft border border-danger-border p-3 rounded-xl mt-1.5 font-bold flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-danger-ink flex-shrink-0" />
                      Harga mustahil: Nilai minus atau nol dilarang oleh aturan Supabase Catalog.
                    </p>
                  )}
                </div>

                {/* Field: Duration */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-ink">Durasi Pengerjaan (Menit)</label>
                  <input 
                    type="number"
                    name="duration"
                    value={formData.duration}
                    onChange={handleInputChange}
                    placeholder="60"
                    className="w-full bg-surface-dim border border-border rounded-xl px-4 py-3 text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB] shadow-premium-sm transition-all"
                  />
                </div>

                {/* Field: Description */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-ink">Deskripsi Layanan</label>
                  <textarea 
                    name="description"
                    rows={3}
                    value={formData.description}
                    onChange={handleInputChange}
                    placeholder="Masukkan deskripsi teknik kerja..."
                    className="w-full bg-surface-dim border border-border rounded-xl px-4 py-3 text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB] resize-none transition-all shadow-premium-sm"
                  />
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="px-8 py-6 border-t border-border flex justify-end gap-3.5 bg-surface-dim/20">
                <button 
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  className="px-5 min-h-[48px] rounded-xl font-bold uppercase tracking-wider text-xs text-ink-muted border border-border hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button 
                  type="submit"
                  disabled={isPriceInvalid || isSaving}
                  className={`px-5 min-h-[48px] rounded-xl font-bold uppercase tracking-wider text-xs text-white transition-all cursor-pointer ${
                    isPriceInvalid || isSaving
                      ? 'bg-surface-hover text-ink-muted border border-border cursor-not-allowed opacity-60 shadow-none' 
                      : 'bg-[#0089CB] hover:bg-[#0C3B54] shadow-premium-sm hover:shadow-premium-md'
                  }`}
                >
                  {isSaving ? 'Menyimpan...' : 'Simpan Layanan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
