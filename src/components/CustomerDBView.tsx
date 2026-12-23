import React, { useState, useMemo } from 'react';
import { 
  Plus, 
  Search, 
  Filter, 
  ChevronLeft, 
  ChevronRight, 
  X, 
  Phone, 
  Mail, 
  FileText,
  User,
  MoreVertical,
  Check,
  AlertCircle,
  Sparkles,
  TrendingUp,
  Award,
  Coins,
  Trash2
} from 'lucide-react';
import { Customer } from '../types';

interface CustomerDBViewProps {
  customers: Customer[];
  onAddCustomer: (customer: Customer) => void;
  onEditCustomer: (customer: Customer) => void;
  onDeleteCustomer?: (customerId: string) => void;
  userRole?: string;
}

export default function CustomerDBView({ customers, onAddCustomer, onEditCustomer, onDeleteCustomer, userRole }: CustomerDBViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTier, setSelectedTier] = useState('All Tiers');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editCustomerId, setEditCustomerId] = useState<string | null>(null);
  const [activeMenuCustomerId, setActiveMenuCustomerId] = useState<string | null>(null);

  // RBAC logic to determine edit/registration privileges based on allowlist
  const canEditCustomer = userRole === 'Owner/Manager' || userRole === 'Kasir/Front Desk';

  // Form states
  const [formData, setFormData] = useState<{
    name: string;
    phone: string;
    email: string;
    notes: string;
    tier: 'Silver' | 'Gold' | 'Platinum';
  }>({
    name: '',
    phone: '',
    email: '',
    notes: '',
    tier: 'Silver'
  });

  const [formSubmitted, setFormSubmitted] = useState(false);
  const [phoneTouched, setPhoneTouched] = useState(false);

  // Stats calculation
  const stats = useMemo(() => {
    const total = customers.length;
    const platinum = customers.filter(c => c.tier === 'Platinum').length;
    const gold = customers.filter(c => c.tier === 'Gold').length;
    const silver = customers.filter(c => c.tier === 'Silver').length;
    const totalVisits = customers.reduce((sum, c) => sum + (c.totalVisits || 0), 0);
    const avgVisits = total > 0 ? (totalVisits / total).toFixed(1) : '0';
    const totalOmset = customers.reduce((sum, c) => sum + (c.totalOmset || 0), 0);
    
    return { total, platinum, gold, silver, avgVisits, totalOmset };
  }, [customers]);

  // Search & Filter Memo
  const filteredCustomers = useMemo(() => {
    return customers.filter(c => {
      const matchesSearch = 
        c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.phone.includes(searchTerm) ||
        (c.email && c.email.toLowerCase().includes(searchTerm.toLowerCase()));
      
      const matchesTier = selectedTier === 'All Tiers' || c.tier === selectedTier;
      
      return matchesSearch && matchesTier;
    });
  }, [customers, searchTerm, selectedTier]);

  // Check if phone number is already registered under another customer
  const duplicateCustomer = useMemo(() => {
    if (!formData.phone.trim()) return null;
    const cleanPhone = formData.phone.trim().replace(/\D/g, '');
    
    return customers.find(c => {
      if (editCustomerId && c.id === editCustomerId) return false;
      const existingClean = c.phone.replace(/\D/g, '');
      return existingClean === cleanPhone;
    });
  }, [formData.phone, customers, editCustomerId]);

  // Check if name is already registered (case-insensitive)
  const duplicateNameCustomer = useMemo(() => {
    if (!formData.name.trim()) return null;
    return customers.find(c => {
      if (editCustomerId && c.id === editCustomerId) return false;
      return c.name.toLowerCase().trim() === formData.name.toLowerCase().trim();
    });
  }, [formData.name, customers, editCustomerId]);

  // Advanced Regex Phone validation: starts with '08' and is 10-14 digits
  const isPhoneValid = useMemo(() => {
    const cleanPhone = formData.phone.trim().replace(/\D/g, '');
    return /^08\d{8,12}$/.test(cleanPhone);
  }, [formData.phone]);

  const hasValidationError = !!duplicateCustomer || !isPhoneValid;
  const phoneShowError = phoneTouched && !isPhoneValid && formData.phone.trim().length > 0;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (hasValidationError) return;

    if (editCustomerId) {
      const existing = customers.find(c => c.id === editCustomerId);
      if (!existing) {
        console.error('Customer not found');
        return;
      }

      const updatedCustomer: Customer = {
        ...existing,
        id: editCustomerId,
        name: formData.name,
        phone: formData.phone.trim().replace(/\D/g, ''),
        tier: formData.tier,
        email: formData.email || undefined,
        notes: formData.notes || undefined,
        totalVisits: existing.totalVisits
      };
      onEditCustomer(updatedCustomer);
    } else {
      const newCustomer: Customer = {
        id: crypto.randomUUID(),
        name: formData.name,
        phone: formData.phone.trim().replace(/\D/g, ''),
        totalVisits: 0,
        joinDate: new Date().toLocaleDateString('id-ID', { month: 'short', year: 'numeric' }),
        tier: formData.tier,
        email: formData.email || undefined,
        notes: formData.notes || undefined
      };
      onAddCustomer(newCustomer);
    }

    setIsDrawerOpen(false);
    setEditCustomerId(null);
    setPhoneTouched(false);
    
    setFormData({
      name: '',
      phone: '',
      email: '',
      notes: '',
      tier: 'Silver'
    });
  };

  const openNewCustomerDrawer = () => {
    setEditCustomerId(null);
    setPhoneTouched(false);
    setFormData({
      name: '',
      phone: '',
      email: '',
      notes: '',
      tier: 'Silver'
    });
    setIsDrawerOpen(true);
  };

  const openEditCustomerDrawer = (customer: Customer) => {
    setEditCustomerId(customer.id);
    setPhoneTouched(true);
    setFormData({
      name: customer.name,
      phone: customer.phone,
      email: customer.email || '',
      notes: customer.notes || '',
      tier: customer.tier
    });
    setIsDrawerOpen(true);
  };

  // Get dynamic loyalty tier badge classes
  const getTierGradient = (tier: string) => {
    switch (tier) {
      case 'Platinum':
        return 'from-slate-800 to-zinc-900 text-slate-100 border border-slate-700 shadow-premium-sm';
      case 'Gold':
        return 'bg-warning-soft text-warning-ink border border-warning-border shadow-premium-sm';
      case 'Silver':
      default:
        return 'bg-brand-soft text-ink-accent border border-border-brand-soft shadow-premium-sm';
    }
  };

  return (
    <div className="space-y-6 font-sans" id="customer-db-view">
      {/* Utility Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-surface rounded-2xl p-5 shadow-premium-sm border border-border">
        <div>
          <h2 className="text-lg font-bold text-ink tracking-tight">Customer Database &amp; Loyalty</h2>
          <p className="text-[11px] text-ink-muted font-medium mt-0.5">Manage client relationships, track visits, and monitor membership rewards.</p>
        </div>
        <div className="flex gap-3 w-full sm:w-auto justify-end">
          {canEditCustomer ? (
            <button 
              onClick={openNewCustomerDrawer}
              className="bg-[#0089CB] text-white hover:bg-[#0C3B54] hover:shadow-premium-md transition-all font-bold px-4 min-h-[48px] rounded-xl flex items-center gap-1.5 shadow-premium-sm text-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Register New Client
            </button>
          ) : (
            <div className="bg-surface-hover text-ink-muted border border-border px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 select-none opacity-60">
              <Plus className="w-4 h-4 line-through" />
              Registration Restricted (Terapis Mode)
            </div>
          )}
        </div>
      </div>

      {/* Analytics widgets row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Customers */}
        <div className="bg-surface p-5 rounded-2xl border border-border shadow-premium-sm flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-brand-soft flex items-center justify-center text-ink-accent">
            <User className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-ink-muted block uppercase tracking-wider">Total Clients</span>
            <span className="text-lg font-bold text-ink block font-mono">{stats.total}</span>
          </div>
        </div>

        {/* VIP Tier Members */}
        <div className="bg-surface p-5 rounded-2xl border border-border shadow-premium-sm flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-purple-soft flex items-center justify-center text-purple-ink">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-ink-muted block uppercase tracking-wider">VIP Members</span>
            <span className="text-sm font-bold text-ink block">
              {stats.platinum} Platinum • {stats.gold} Gold
            </span>
          </div>
        </div>

        {/* Average visits */}
        <div className="bg-surface p-5 rounded-2xl border border-border shadow-premium-sm flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-success-soft flex items-center justify-center text-success-ink">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-ink-muted block uppercase tracking-wider">Avg Visits</span>
            <span className="text-lg font-bold text-ink block font-mono">{stats.avgVisits}</span>
          </div>
        </div>

        {/* Total Revenue Tracked */}
        <div className="bg-surface p-5 rounded-2xl border border-border shadow-premium-sm flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-warning-soft flex items-center justify-center text-warning-ink">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-ink-muted block uppercase tracking-wider">Cumulative Spend</span>
            <span className="text-xs font-bold text-ink block font-mono truncate max-w-[130px]">
              Rp {stats.totalOmset.toLocaleString('id-ID')}
            </span>
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-surface border border-border rounded-2xl shadow-premium-md overflow-hidden">
        {/* Table Head — Search & Tier Filter */}
        <div className="p-4 border-b border-border bg-surface-dim/20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            {/* Tier filter */}
            <div className="relative flex-shrink-0">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted">
                <Filter className="w-3.5 h-3.5" />
              </span>
              <select 
                value={selectedTier}
                onChange={(e) => setSelectedTier(e.target.value)}
                className="pl-8 pr-8 min-h-[48px] bg-surface border border-border rounded-xl text-xs focus:outline-none focus:border-[#0089CB] appearance-none cursor-pointer text-ink font-bold min-w-[130px]"
              >
                <option>All Tiers</option>
                <option>Platinum</option>
                <option>Gold</option>
                <option>Silver</option>
              </select>
            </div>
            {/* Search */}
            <div className="relative flex-1 max-w-sm min-w-[200px]">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-text">
                <Search className="w-3.5 h-3.5" />
              </span>
              <input 
                type="text"
                placeholder="Cari pelanggan berdasarkan nama, telepon..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full min-h-[48px] bg-surface border border-border rounded-xl py-2 pl-9 pr-4 text-xs font-semibold text-ink focus:outline-none focus:border-[#0089CB] placeholder:text-ink-muted/50"
              />
            </div>
          </div>
          <span className="text-[10px] font-bold text-ink-accent font-mono bg-brand-soft px-3 py-1.5 rounded-xl border border-border-brand-soft flex-shrink-0">
            Total: {filteredCustomers.length} Record Terdaftar
          </span>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-dim/10 border-b border-border text-ink-muted">
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Nama Pelanggan</th>
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Nomor Telepon</th>
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Total Kunjungan</th>
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider">Loyalty Tier</th>
                <th className="py-3.5 px-6 text-[10px] font-bold uppercase tracking-wider text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredCustomers.length > 0 ? (
                filteredCustomers.map((customer) => (
                  <tr key={customer.id} className="hover:bg-surface-dim/10 transition-colors group">
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shadow-premium-sm ${
                          customer.tier === 'Platinum' ? 'bg-[#0D2430] text-white border border-border' :
                          customer.tier === 'Gold' ? 'bg-brand-soft text-ink-accent border border-border-brand-soft' : 
                          'bg-surface-hover text-ink-body border border-border/50'
                        }`}>
                          {customer.name.charAt(0)}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-ink">{customer.name}</p>
                          <p className="text-[10px] text-ink-muted font-semibold mt-0.5">Bergabung {customer.joinDate}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-6 text-xs font-semibold text-ink-muted font-mono">
                      {customer.phone}
                    </td>
                    <td className="py-4 px-6 text-xs font-bold text-ink font-mono">
                      {customer.totalVisits} Kunjungan
                    </td>
                    <td className="py-4 px-6">
                      <span className={`inline-flex items-center text-[9px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-md bg-gradient-to-r ${getTierGradient(customer.tier)}`}>
                        {customer.tier === 'Platinum' && '💎 '}
                        {customer.tier === 'Gold' && '⭐ '}
                        {customer.tier}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-right relative">
                      {canEditCustomer ? (
                        <>
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMenuCustomerId(activeMenuCustomerId === customer.id ? null : customer.id);
                            }}
                            className="text-brand-text hover:text-ink transition-colors min-w-[48px] min-h-[48px] inline-flex items-center justify-center rounded-full hover:bg-surface-dim cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                          
                          {activeMenuCustomerId === customer.id && (
                            <>
                              <div 
                                className="fixed inset-0 z-10 cursor-default" 
                                onClick={() => setActiveMenuCustomerId(null)}
                              />
                              <div className="absolute right-6 mt-1 w-44 bg-surface border border-border rounded-xl shadow-premium-lg py-1 z-20 text-left overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => {
                                    openEditCustomerDrawer(customer);
                                    setActiveMenuCustomerId(null);
                                  }}
                                  className="w-full min-h-[48px] px-4 py-2 text-xs font-bold text-ink hover:bg-brand-soft/30 hover:text-brand-text transition-colors flex items-center gap-2 cursor-pointer border-none text-left"
                                >
                                  Edit Pelanggan
                                </button>
                                {onDeleteCustomer && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveMenuCustomerId(null);
                                      if (window.confirm(`Apakah Anda yakin ingin menghapus pelanggan "${customer.name}"?`)) {
                                        onDeleteCustomer(customer.id);
                                      }
                                    }}
                                    className="w-full min-h-[48px] px-4 py-2 text-xs font-bold text-danger-ink hover:bg-danger-soft transition-colors flex items-center gap-2 cursor-pointer border-none text-left border-t border-border/50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Hapus Pelanggan
                                  </button>
                                )}
                              </div>
                            </>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-ink-muted font-medium select-none italic">Restricted</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-ink-muted font-semibold">
                    Tidak ditemukan hasil yang cocok dengan pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination bar */}
        <div className="px-6 py-3.5 bg-surface-dim/10 border-t border-border flex justify-between items-center text-xs text-ink-muted font-semibold">
          <p>Menampilkan 1-{filteredCustomers.length} dari {customers.length} pelanggan</p>
          <div className="flex gap-2">
            <button className="p-1 rounded-lg text-zinc-300 hover:bg-surface-dim disabled:opacity-30 cursor-pointer" disabled>
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button className="p-1 rounded-lg text-ink-muted hover:bg-surface-dim cursor-pointer">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Side-Drawer Form Overlay */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div 
            className="absolute inset-0 bg-stone-900/20 backdrop-blur-xs transition-opacity" 
            onClick={() => {
              setIsDrawerOpen(false);
              setEditCustomerId(null);
            }}
          />

          {/* Drawer Panel */}
          <div className="relative w-full md:max-w-[460px] h-full bg-surface shadow-premium-lg flex flex-col border-l border-border z-10 rounded-t-3xl md:rounded-t-none md:rounded-l-3xl overflow-hidden">
            {/* Drawer Header */}
            <div className="px-8 py-6 border-b border-border flex justify-between items-center bg-surface-dim/20">
              <h3 className="text-base font-bold text-ink flex items-center gap-2">
                <User className="w-5 h-5 text-brand-text" />
                {editCustomerId ? 'Edit Data Pelanggan' : 'Tambah Pelanggan Baru'}
              </h3>
              <button 
                onClick={() => {
                  setIsDrawerOpen(false);
                  setEditCustomerId(null);
                }}
                className="text-ink-muted hover:text-ink min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full hover:bg-surface-dim transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body / Form */}
            <form onSubmit={handleFormSubmit} className="flex-grow flex flex-col justify-between overflow-hidden">
              <div className="px-8 py-6 overflow-y-auto space-y-5 flex-1 text-xs">
                <p className="text-xs font-semibold text-ink-muted">
                  Isi informasi lengkap pelanggan di bawah ini untuk didaftarkan ke dalam database manajemen.
                </p>

                {/* Field: Nama Pelanggan */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-ink uppercase tracking-wider">Nama Pelanggan *</label>
                  <input 
                    type="text" 
                    name="name"
                    required
                    value={formData.name}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 bg-surface-dim border border-border rounded-xl text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB] shadow-premium-sm transition-all"
                  />
                  {duplicateNameCustomer && (
                    <p className="text-xs text-warning-ink bg-warning-soft border border-warning-border border-l-2 border-l-amber-400 p-3.5 rounded-xl mt-1.5 font-semibold flex items-start gap-1 leading-snug">
                      <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-warning-ink" />
                      Peringatan: Nama "{formData.name}" sudah terdaftar sebagai Member ({duplicateNameCustomer.tier}). Input diperbolehkan, namun disarankan verifikasi ganda nomor HP.
                    </p>
                  )}
                </div>

                {/* Field: Nomor Telepon */}
                <div className="space-y-1.5">
                  <label className={`block text-[10px] font-bold uppercase tracking-wider ${phoneShowError || !!duplicateCustomer ? 'text-danger-ink' : 'text-ink'}`}>
                    Nomor Telepon *
                  </label>
                  <div className="relative">
                    <span className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${phoneShowError || !!duplicateCustomer ? 'text-danger-ink' : 'text-brand-text'}`}>
                      <Phone className="w-3.5 h-3.5" />
                    </span>
                    <input 
                      type="tel" 
                      name="phone"
                      required
                      value={formData.phone}
                      onChange={handleInputChange}
                      onBlur={() => setPhoneTouched(true)}
                      className={`w-full pl-9 pr-9 py-3 text-xs font-semibold rounded-xl focus:outline-none transition-all ${
                        phoneShowError || !!duplicateCustomer
                          ? 'bg-danger-soft border-2 border-red-500 text-danger-ink focus:ring-2 focus:ring-red-200' 
                          : 'bg-surface-dim focus:bg-surface border border-border text-ink focus:border-[#0089CB]'
                      }`}
                    />
                    {(phoneShowError || !!duplicateCustomer) && (
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-danger-ink">
                        <AlertCircle className="w-4 h-4" />
                      </span>
                    )}
                  </div>

                  {phoneShowError && (
                    <p className="text-xs text-danger-ink bg-danger-soft border border-danger-border p-3 rounded-xl mt-1.5 flex items-start gap-1 font-semibold leading-relaxed">
                      <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                      Format HP Salah: Harus diawali "08" dan berisi total 10 sampai 14 digit angka saja.
                    </p>
                  )}

                  {duplicateCustomer && (
                    <p className="text-xs text-danger-ink bg-danger-soft border border-danger-border p-3 rounded-xl mt-1.5 flex items-start gap-1 font-semibold leading-relaxed">
                      <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-danger-ink" />
                      Bentrok Database: Nomor sudah terdaftar atas nama {duplicateCustomer.name} ({duplicateCustomer.tier}).
                    </p>
                  )}
                </div>

                {/* Field: Email Optional */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-ink uppercase tracking-wider">Email (Opsional)</label>
                  <input 
                    type="email" 
                    name="email"
                    placeholder="contoh@email.com"
                    value={formData.email}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 bg-surface-dim border border-border rounded-xl text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB] shadow-premium-sm transition-all placeholder:text-ink-muted/50"
                  />
                </div>

                {/* Field: Loyalty Tier Selection */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-ink uppercase tracking-wider">Loyalty Tier</label>
                  <select 
                    name="tier"
                    value={formData.tier}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 bg-surface-dim border border-border rounded-xl text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB] shadow-premium-sm transition-all"
                  >
                    <option value="Silver">Silver</option>
                    <option value="Gold">Gold</option>
                    <option value="Platinum">Platinum</option>
                  </select>
                </div>

                {/* Field: Catatan Internal */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-ink uppercase tracking-wider">Catatan Internal</label>
                  <textarea 
                    name="notes"
                    rows={3}
                    value={formData.notes}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 bg-surface-dim border border-border rounded-xl text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB] shadow-premium-sm transition-all resize-none placeholder:text-ink-muted/50"
                    placeholder="Masukkan catatan riwayat atau preferensi pelanggan..."
                  />
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="px-8 py-6 border-t border-border bg-surface-dim/20 flex justify-end gap-3.5">
                <button 
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    setEditCustomerId(null);
                  }}
                  className="px-5 min-h-[48px] rounded-xl font-bold uppercase tracking-wider text-xs text-ink-muted border border-border hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button 
                  type="submit"
                  disabled={hasValidationError}
                  className={`px-5 min-h-[48px] rounded-xl font-bold uppercase tracking-wider text-xs text-white transition-all cursor-pointer ${
                    hasValidationError 
                      ? 'bg-surface-hover text-ink-muted border border-border cursor-not-allowed opacity-60 shadow-none' 
                      : 'bg-[#0089CB] hover:bg-[#0C3B54] shadow-premium-sm hover:shadow-premium-md'
                  }`}
                >
                  {editCustomerId ? 'Simpan Perubahan' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
