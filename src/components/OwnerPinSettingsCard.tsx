import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, Lock, ShieldCheck } from 'lucide-react';
import { isValidOwnerPin, sanitizeOwnerPinInput } from '../utils/transactionHistory';
import { formatWibTime } from '../utils/walkinQueue';

interface OwnerPinSettingsCardProps {
  isOnline: boolean;
}

export default function OwnerPinSettingsCard({ isOnline }: OwnerPinSettingsCardProps) {
  const [isConfigured, setIsConfigured] = useState<boolean | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    (async () => {
      try {
        const { supabase } = await import('../lib/supabaseClient');
        const { data, error } = await supabase.rpc('get_owner_void_pin_status');
        if (!active || error || !data) return;
        setIsConfigured(Boolean(data.is_configured));
        setUpdatedAt(data.updated_at || null);
      } catch {
        // Abaikan jika gagal memuat status awal
      }
    })();
    return () => {
      active = false;
    };
  }, [isOnline]);

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!isOnline) {
      setErrorMsg('Pengaturan PIN Owner memerlukan koneksi internet.');
      return;
    }
    if (!isValidOwnerPin(pin)) {
      setErrorMsg('PIN Owner harus terdiri dari 4 sampai 6 digit angka.');
      return;
    }
    if (pin !== confirmPin) {
      setErrorMsg('Konfirmasi PIN tidak cocok.');
      return;
    }

    setIsSaving(true);
    try {
      const { supabase } = await import('../lib/supabaseClient');
      const { data, error } = await supabase.rpc('set_owner_void_pin', { p_pin: pin });
      if (error) throw error;

      setIsConfigured(true);
      setUpdatedAt(data?.updated_at || new Date().toISOString());
      setPin('');
      setConfirmPin('');
      setSuccessMsg('PIN Owner untuk otorisasi Void berhasil disimpan.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan PIN Owner.');
    } finally {
      setIsSaving(false);
    }
  };

  const formattedUpdatedAt = updatedAt
    ? `${new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(new Date(updatedAt))} · ${formatWibTime(updatedAt) || ''} WIB`
    : null;

  return (
    <div className="bg-surface border border-border rounded-xl p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-ink flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-brand-text" />
            Keamanan Void — PIN Owner
          </h3>
          <p className="text-xs text-ink-muted mt-0.5">
            PIN 4–6 digit ini wajib dimasukkan setiap kali membatalkan (Void) transaksi di POS maupun Riwayat Hari Ini.
          </p>
        </div>
        {isConfigured !== null && (
          <span
            className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full border ${
              isConfigured
                ? 'bg-success-soft text-success-ink border-success-border'
                : 'bg-warning-soft text-warning-ink border-warning-border'
            }`}
          >
            {isConfigured ? 'PIN Aktif' : 'Belum Diatur'}
          </span>
        )}
      </div>

      {formattedUpdatedAt && (
        <p className="text-[11px] font-mono text-ink-muted">
          Terakhir diperbarui: {formattedUpdatedAt}
        </p>
      )}

      {errorMsg && (
        <div className="bg-danger-soft border border-danger-border rounded-xl p-3 text-xs font-semibold text-danger-ink flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="bg-success-soft border border-success-border rounded-xl p-3 text-xs font-semibold text-success-ink flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSavePin} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
            {isConfigured ? 'PIN Baru (4–6 Digit)' : 'PIN Owner (4–6 Digit)'}
          </label>
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            autoComplete="new-password"
            value={pin}
            onChange={(e) => setPin(sanitizeOwnerPinInput(e.target.value))}
            placeholder="••••"
            className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs text-ink font-mono tracking-[0.25em] font-bold focus:outline-none focus:border-[#0089CB]"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
            Konfirmasi PIN
          </label>
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            autoComplete="new-password"
            value={confirmPin}
            onChange={(e) => setConfirmPin(sanitizeOwnerPinInput(e.target.value))}
            placeholder="••••"
            className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs text-ink font-mono tracking-[0.25em] font-bold focus:outline-none focus:border-[#0089CB]"
          />
        </div>

        <button
          type="submit"
          disabled={!isOnline || isSaving || !isValidOwnerPin(pin) || pin !== confirmPin}
          className="min-h-[48px] px-4 rounded-xl bg-[#0089CB] hover:bg-[#0C3B54] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Lock className="w-3.5 h-3.5" />
          {isSaving ? 'Menyimpan...' : isConfigured ? 'Ubah PIN Owner' : 'Simpan PIN Owner'}
        </button>
      </form>
    </div>
  );
}
