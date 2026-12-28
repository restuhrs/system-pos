import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Armchair,
  Calendar,
  CheckCircle,
  Clock,
  CreditCard,
  Plus,
  Scissors,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { Appointment, Customer, Therapist, Treatment, WalkinQueueEntry } from '../types';
import {
  filterDailyWalkinEntries,
  formatDurationBetween,
  formatElapsedMinutes,
  formatQueueCode,
  formatWibTime,
  getEstimatedFinishIso,
  getNextQueueNumber,
  getTodayJakartaDateKey,
  selectChairStates,
  selectWalkinSummary,
} from '../utils/walkinQueue';

interface WalkinQueueViewProps {
  entries: WalkinQueueEntry[];
  appointments?: Appointment[];
  therapists: Therapist[];
  treatments: Treatment[];
  customers: Customer[];
  onAddWalkin: (entry: WalkinQueueEntry) => Promise<void> | void;
  onAssignToChair: (entry: WalkinQueueEntry, therapistId: string) => Promise<void> | void;
  onCompleteWalkin: (entry: WalkinQueueEntry) => Promise<void> | void;
  onCancelWalkin: (entry: WalkinQueueEntry) => Promise<void> | void;
  onSettleWalkin: (entry: WalkinQueueEntry) => Promise<void> | void;
  onSettleAppointment?: (app: Appointment) => Promise<void> | void;
  userRole?: string;
}

export default function WalkinQueueView({
  entries,
  appointments = [],
  therapists,
  treatments,
  customers,
  onAddWalkin,
  onAssignToChair,
  onCompleteWalkin,
  onCancelWalkin,
  onSettleWalkin,
  onSettleAppointment,
  userRole,
}: WalkinQueueViewProps) {
  const isReadOnly = userRole === 'Terapis';
  const todayKey = getTodayJakartaDateKey();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [listTab, setListTab] = useState<'waiting' | 'history'>('waiting');
  const [selectedChairByEntry, setSelectedChairByEntry] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    customerId: '',
    customerName: '',
    serviceId: '',
    preferredTherapistId: '',
    notes: '',
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const activeTreatments = useMemo(
    () => treatments.filter((t) => t.is_active !== false),
    [treatments]
  );

  const treatmentMap = useMemo(
    () => new Map(treatments.map((t) => [t.id, t])),
    [treatments]
  );

  const therapistMap = useMemo(
    () => new Map(therapists.map((t) => [t.id, t])),
    [therapists]
  );

  const todayEntries = useMemo(
    () => filterDailyWalkinEntries(entries, todayKey),
    [entries, todayKey]
  );

  const chairStates = useMemo(
    () => selectChairStates(therapists, todayEntries, todayKey, { appointments, treatmentMap, nowMs }),
    [therapists, todayEntries, todayKey, appointments, treatmentMap, nowMs]
  );

  const summary = useMemo(
    () => selectWalkinSummary(chairStates, todayEntries),
    [chairStates, todayEntries]
  );

  const availableChairs = useMemo(
    () => chairStates.filter((c) => c.status === 'Available'),
    [chairStates]
  );

  const { waitingEntries, historyEntries } = useMemo(() => {
    const waiting: WalkinQueueEntry[] = [];
    const history: WalkinQueueEntry[] = [];
    for (const entry of todayEntries) {
      if (entry.status === 'Waiting') waiting.push(entry);
      else if (entry.status === 'Done' || entry.status === 'Cancelled') history.push(entry);
    }
    history.sort((a, b) => (b.completed_at || b.created_at).localeCompare(a.completed_at || a.created_at));
    return { waitingEntries: waiting, historyEntries: history };
  }, [todayEntries]);

  const nextQueueNumber = useMemo(
    () => getNextQueueNumber(entries, todayKey),
    [entries, todayKey]
  );

  const todayDisplayLabel = useMemo(() => {
    const d = new Date(`${todayKey}T12:00:00+07:00`);
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
  }, [todayKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;

    const trimmedName = form.customerName.trim();
    if (!trimmedName) {
      setFormError('Nama tamu wajib diisi.');
      return;
    }

    setFormError('');
    const newEntry: WalkinQueueEntry = {
      id: crypto.randomUUID(),
      queue_date: todayKey,
      queue_number: nextQueueNumber,
      customer_id: form.customerId || null,
      customer_name: trimmedName,
      service_id: form.serviceId || null,
      preferred_therapist_id: form.preferredTherapistId || null,
      assigned_therapist_id: null,
      status: 'Waiting',
      notes: form.notes.trim() || null,
      started_at: null,
      completed_at: null,
      created_at: new Date().toISOString(),
    };

    await onAddWalkin(newEntry);
    setForm({
      customerId: '',
      customerName: '',
      serviceId: '',
      preferredTherapistId: '',
      notes: '',
    });
  };

  const resolveChairChoice = (entry: WalkinQueueEntry): string => {
    const manual = selectedChairByEntry[entry.id];
    if (manual && availableChairs.some((c) => c.therapist.id === manual)) {
      return manual;
    }
    if (
      entry.preferred_therapist_id &&
      availableChairs.some((c) => c.therapist.id === entry.preferred_therapist_id)
    ) {
      return entry.preferred_therapist_id;
    }
    return availableChairs[0]?.therapist.id || '';
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header & KPI Ringkas */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-surface p-5 rounded-2xl border border-border shadow-premium-sm">
        <div>
          <h2 className="text-base font-extrabold text-ink flex items-center gap-2">
            <Armchair className="w-5 h-5 text-brand-text" />
            Papan Antrean Walk-in &amp; Status Kursi
          </h2>
          <p className="text-xs text-ink-muted font-medium mt-0.5">
            {todayDisplayLabel} · Nomor antrean otomatis reset setiap hari (WIB)
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="bg-warning-soft border border-warning-border rounded-xl px-3.5 py-2 text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-warning-ink block">Menunggu</span>
            <span className="text-lg font-extrabold text-ink font-mono">{summary.waitingCount}</span>
          </div>
          <div className="bg-brand-soft border border-border-brand-soft rounded-xl px-3.5 py-2 text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-accent block">Di Kursi</span>
            <span className="text-lg font-extrabold text-ink font-mono">{summary.inChairCount}</span>
          </div>
          <div className="bg-success-soft border border-success-border rounded-xl px-3.5 py-2 text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-success-ink block">Kursi Kosong</span>
            <span className="text-lg font-extrabold text-ink font-mono">
              {summary.availableChairs}/{summary.totalChairs}
            </span>
          </div>
          <div className="bg-surface-dim border border-border rounded-xl px-3.5 py-2 text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">Selesai</span>
            <span className="text-lg font-extrabold text-ink font-mono">{summary.doneCount}</span>
          </div>
        </div>
      </div>

      {/* Bagian 1: Status Kursi Kapster */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
            <Scissors className="w-4 h-4 text-brand-text" />
            Status Kursi Kapster ({summary.totalChairs})
          </h3>
        </div>

        {chairStates.length === 0 ? (
          <div className="bg-surface border border-border rounded-2xl p-8 text-center space-y-2">
            <Users className="w-8 h-8 text-brand-text mx-auto opacity-80" />
            <p className="text-sm font-bold text-ink">Belum ada kapster aktif</p>
            <p className="text-xs text-ink-muted">
              Tambahkan kapster aktif di menu Manajemen Pengguna untuk mengaktifkan status kursi.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {chairStates.map((chair) => {
              const occupied = chair.status === 'Occupied' && chair.currentEntry;
              const booked = chair.status === 'Booked' && chair.currentAppointment;
              const currentService = occupied?.service_id
                ? treatmentMap.get(occupied.service_id)
                : undefined;
              const startTimeLabel = occupied
                ? formatWibTime(occupied.started_at || occupied.created_at)
                : null;
              const estFinishLabel =
                occupied && currentService?.duration
                  ? formatWibTime(
                      getEstimatedFinishIso(
                        occupied.started_at || occupied.created_at,
                        currentService.duration
                      )
                    )
                  : null;

              const statusBadge = occupied
                ? { label: 'Melayani', cls: 'bg-brand-soft text-ink-accent border-border-brand-soft' }
                : booked
                  ? { label: 'Booking', cls: 'bg-warning-soft text-warning-ink border-warning-border' }
                  : { label: 'Kosong', cls: 'bg-success-soft text-success-ink border-success-border' };

              return (
                <div
                  key={chair.therapist.id}
                  className={`bg-surface rounded-2xl border p-4 flex flex-col justify-between gap-3.5 shadow-premium-sm transition-all ${
                    occupied
                      ? 'border-[#0089CB] ring-1 ring-[#0089CB]/20'
                      : booked
                        ? 'border-warning-border ring-1 ring-warning-border/40'
                        : 'border-border'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted font-mono">
                        Kursi {chair.chairNumber}
                      </span>
                      <h4 className="text-sm font-extrabold text-ink leading-tight mt-0.5">
                        {chair.therapist.nama}
                      </h4>
                    </div>
                    <span
                      className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full border shrink-0 ${statusBadge.cls}`}
                    >
                      {statusBadge.label}
                    </span>
                  </div>

                  {occupied ? (
                    <div className="space-y-3">
                      <div className="bg-surface-dim rounded-xl p-3 border border-border/60 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-ink truncate">
                            <span className="font-mono text-brand-text mr-1.5">
                              {formatQueueCode(occupied.queue_number)}
                            </span>
                            {occupied.customer_name}
                          </span>
                          <span className="text-[10px] font-mono font-bold text-ink-muted flex items-center gap-1 shrink-0">
                            <Clock className="w-3 h-3" />
                            {formatElapsedMinutes(occupied.started_at || occupied.created_at, nowMs)}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-ink-body truncate">
                          {currentService
                            ? `${currentService.nama_layanan}${currentService.duration ? ` (${currentService.duration} mnt)` : ''}`
                            : 'Layanan belum dipilih'}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono font-bold text-ink-muted">
                          {startTimeLabel && <span>Mulai {startTimeLabel}</span>}
                          {estFinishLabel ? (
                            <span className="text-brand-text">· Est. selesai {estFinishLabel}</span>
                          ) : (
                            <span>· Est. selesai: layanan belum dipilih</span>
                          )}
                        </div>
                        {occupied.notes && (
                          <p className="text-[10px] text-ink-muted italic truncate">"{occupied.notes}"</p>
                        )}
                      </div>

                      {chair.nextAppointment && (
                        <div className="flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1.5 rounded-lg bg-warning-soft/70 text-warning-ink border border-warning-border">
                          <Calendar className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            Booking berikut {chair.nextAppointment.appointment.startTime} · {chair.nextAppointment.appointment.patientName}
                          </span>
                        </div>
                      )}

                      {!isReadOnly && (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => onSettleWalkin(occupied)}
                            className="flex-1 min-h-[48px] px-3 rounded-xl bg-[#0089CB] hover:bg-[#0C3B54] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <CreditCard className="w-4 h-4 shrink-0" />
                            Bayar di POS
                          </button>
                          <button
                            type="button"
                            onClick={() => onCompleteWalkin(occupied)}
                            title="Tandai selesai tanpa pindah ke POS"
                            className="min-h-[48px] px-3 rounded-xl bg-success-soft hover:opacity-90 text-success-ink border border-success-border font-bold text-xs flex items-center justify-center gap-1 cursor-pointer transition-opacity"
                          >
                            <CheckCircle className="w-4 h-4 shrink-0" />
                            Selesai
                          </button>
                          <button
                            type="button"
                            onClick={() => onCancelWalkin(occupied)}
                            title="Batalkan antrean ini"
                            aria-label="Batalkan antrean di kursi"
                            className="min-h-[48px] min-w-[48px] rounded-xl bg-surface hover:bg-danger-soft text-danger-ink border border-danger-border flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  ) : booked ? (
                    <div className="space-y-3">
                      <div className="bg-warning-soft/50 rounded-xl p-3 border border-warning-border space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-ink truncate">
                            {booked.patientName}
                          </span>
                          <span className="text-[10px] font-mono font-bold text-warning-ink shrink-0">
                            {booked.startTime} – {booked.endTime}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-ink-body truncate">
                          {booked.label}
                        </p>
                        <p className="text-[10px] font-bold text-warning-ink flex items-center gap-1">
                          <Calendar className="w-3 h-3 shrink-0" />
                          Kursi dipakai jadwal Janji Temu ({booked.status || 'Scheduled'})
                        </p>
                      </div>

                      {!isReadOnly && onSettleAppointment && (
                        <button
                          type="button"
                          onClick={() => onSettleAppointment(booked)}
                          className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0089CB] hover:bg-[#0C3B54] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <CreditCard className="w-4 h-4" />
                          Selesaikan &amp; Bayar Booking di POS
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="bg-surface-dim/50 rounded-xl p-3 border border-dashed border-border text-xs text-ink-muted font-medium">
                        {chair.nextWaitingEntry ? (
                          <span>
                            Berikutnya:{' '}
                            <strong className="text-ink font-bold">
                              {formatQueueCode(chair.nextWaitingEntry.queue_number)}{' '}
                              {chair.nextWaitingEntry.customer_name}
                            </strong>
                          </span>
                        ) : (
                          <span>Siap menerima tamu walk-in</span>
                        )}
                      </div>

                      {chair.nextAppointment && (
                        <div
                          className={`flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1.5 rounded-lg border ${
                            chair.nextAppointment.conflictsWithNextWalkin ||
                            chair.nextAppointment.startsInMinutes <= 45
                              ? 'bg-warning-soft text-warning-ink border-warning-border'
                              : 'bg-surface-dim text-ink-muted border-border'
                          }`}
                        >
                          {chair.nextAppointment.conflictsWithNextWalkin ? (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Calendar className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span className="truncate">
                            Booking berikut {chair.nextAppointment.appointment.startTime} (
                            {chair.nextAppointment.startsInMinutes} mnt lagi ·{' '}
                            {chair.nextAppointment.appointment.patientName})
                          </span>
                        </div>
                      )}

                      {!isReadOnly && chair.nextWaitingEntry && (
                        <button
                          type="button"
                          onClick={() => onAssignToChair(chair.nextWaitingEntry!, chair.therapist.id)}
                          className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0089CB] hover:bg-[#0C3B54] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Armchair className="w-4 h-4" />
                          Panggil {formatQueueCode(chair.nextWaitingEntry.queue_number)} ke Kursi
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bagian 2: Form Tambah Walk-in Cepat + Daftar Antrean */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {!isReadOnly && (
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-4 bg-surface border border-border rounded-2xl p-5 shadow-premium-sm space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-extrabold text-ink flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-brand-text" />
                Daftar Tamu Walk-in
              </h3>
              <span className="text-xs font-mono font-extrabold px-2.5 py-1 rounded-lg bg-brand-soft text-ink-accent border border-border-brand-soft">
                {formatQueueCode(nextQueueNumber)}
              </span>
            </div>

            {formError && (
              <div className="bg-danger-soft border border-danger-border text-danger-ink text-xs font-bold p-3 rounded-xl">
                {formError}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Nama Tamu *
              </label>
              <input
                type="text"
                value={form.customerName}
                onChange={(e) => {
                  setForm((p) => ({ ...p, customerName: e.target.value, customerId: '' }));
                  if (formError) setFormError('');
                }}
                placeholder="Contoh: Budi / Pak Andi"
                className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB]"
              />
            </div>

            {customers.length > 0 && (
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Atau Pilih Member Terdaftar (Opsional)
                </label>
                <select
                  value={form.customerId}
                  onChange={(e) => {
                    const id = e.target.value;
                    const cust = customers.find((c) => c.id === id);
                    setForm((p) => ({
                      ...p,
                      customerId: id,
                      customerName: cust ? cust.name : p.customerName,
                    }));
                    if (formError) setFormError('');
                  }}
                  className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB]"
                >
                  <option value="">-- Tamu Walk-in Baru --</option>
                  {customers
                    .filter((c) => c.id !== '00000000-0000-0000-0000-000000000000')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.phone ? `(${c.phone})` : ''}
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Layanan (Opsional)
              </label>
              <select
                value={form.serviceId}
                onChange={(e) => setForm((p) => ({ ...p, serviceId: e.target.value }))}
                className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB]"
              >
                <option value="">-- Pilih nanti di POS --</option>
                {activeTreatments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nama_layanan} — Rp {t.harga_jual.toLocaleString('id-ID')}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Preferensi Kapster
              </label>
              <select
                value={form.preferredTherapistId}
                onChange={(e) => setForm((p) => ({ ...p, preferredTherapistId: e.target.value }))}
                className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB]"
              >
                <option value="">Kapster Siapa Saja (Tercepat)</option>
                {chairStates.map((c) => (
                  <option key={c.therapist.id} value={c.therapist.id}>
                    Kursi {c.chairNumber} — {c.therapist.nama} (
                    {c.status === 'Available' ? 'Kosong' : c.status === 'Booked' ? 'Booking' : 'Melayani'})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Catatan Singkat (Opsional)
              </label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Misal: Low fade, tipis samping"
                className="w-full min-h-[48px] px-3.5 bg-surface-dim border border-border rounded-xl text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB]"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-[#0089CB] hover:bg-[#0C3B54] text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-premium-sm"
            >
              <Plus className="w-4 h-4" />
              Tambah ke Antrean {formatQueueCode(nextQueueNumber)}
            </button>
          </form>
        )}

        <div className={`${isReadOnly ? 'lg:col-span-12' : 'lg:col-span-8'} bg-surface border border-border rounded-2xl p-5 shadow-premium-sm space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex gap-1.5 bg-surface-dim p-1 rounded-xl border border-border">
              <button
                type="button"
                onClick={() => setListTab('waiting')}
                className={`px-4 min-h-[48px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  listTab === 'waiting'
                    ? 'bg-surface text-ink-accent shadow-sm border border-border/50'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Antrean Menunggu ({waitingEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setListTab('history')}
                className={`px-4 min-h-[48px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  listTab === 'history'
                    ? 'bg-surface text-ink-accent shadow-sm border border-border/50'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Selesai / Batal ({historyEntries.length})
              </button>
            </div>
          </div>

          {listTab === 'waiting' ? (
            waitingEntries.length === 0 ? (
              <div className="py-12 text-center space-y-1.5">
                <p className="text-sm font-bold text-ink">Antrean sedang kosong</p>
                <p className="text-xs text-ink-muted">
                  Tamu walk-in yang didaftarkan akan muncul berurutan di sini.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {waitingEntries.map((entry) => {
                  const service = entry.service_id ? treatmentMap.get(entry.service_id) : undefined;
                  const preferredBarber = entry.preferred_therapist_id
                    ? therapistMap.get(entry.preferred_therapist_id)
                    : undefined;
                  const chosenChairId = resolveChairChoice(entry);
                  const createdTimeLabel = formatWibTime(entry.created_at);

                  return (
                    <div
                      key={entry.id}
                      className="p-4 rounded-xl border border-border bg-surface-dim/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="min-w-[48px] min-h-[48px] rounded-xl bg-brand-soft text-ink-accent border border-border-brand-soft font-mono font-extrabold text-sm flex items-center justify-center shrink-0">
                          {formatQueueCode(entry.queue_number)}
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-ink truncate">
                              {entry.customer_name}
                            </span>
                            <span className="text-[10px] font-mono font-bold text-ink-muted flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {createdTimeLabel ? `Daftar ${createdTimeLabel} · ` : ''}
                              Tunggu {formatElapsedMinutes(entry.created_at, nowMs)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-body font-semibold">
                            <span>
                              {service
                                ? `${service.nama_layanan}${service.duration ? ` (${service.duration} mnt)` : ''}`
                                : 'Layanan belum dipilih'}
                            </span>
                            <span>·</span>
                            <span className="text-ink-muted">
                              {preferredBarber ? `Req: ${preferredBarber.nama}` : 'Kapster siapa saja'}
                            </span>
                          </div>
                          {entry.notes && (
                            <p className="text-[11px] text-ink-muted italic">"{entry.notes}"</p>
                          )}
                        </div>
                      </div>

                      {!isReadOnly && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {availableChairs.length > 0 ? (
                            <>
                              <select
                                value={chosenChairId}
                                onChange={(e) =>
                                  setSelectedChairByEntry((prev) => ({
                                    ...prev,
                                    [entry.id]: e.target.value,
                                  }))
                                }
                                aria-label={`Pilih kursi untuk ${entry.customer_name}`}
                                className="min-h-[48px] px-3 bg-surface border border-border rounded-xl text-xs font-semibold text-ink focus:outline-none focus:border-[#0089CB]"
                              >
                                {availableChairs.map((c) => (
                                  <option key={c.therapist.id} value={c.therapist.id}>
                                    Kursi {c.chairNumber} · {c.therapist.nama}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={!chosenChairId}
                                onClick={() => onAssignToChair(entry, chosenChairId)}
                                className="min-h-[48px] px-3.5 rounded-xl bg-[#0089CB] hover:bg-[#0C3B54] text-white font-bold text-xs cursor-pointer transition-colors"
                              >
                                Masuk Kursi
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] font-bold text-warning-ink bg-warning-soft border border-warning-border px-3 py-2 rounded-xl">
                              Semua kursi terisi
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => onCancelWalkin(entry)}
                            aria-label={`Batalkan antrean ${entry.customer_name}`}
                            className="min-h-[48px] min-w-[48px] rounded-xl bg-surface hover:bg-danger-soft text-danger-ink border border-danger-border flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : historyEntries.length === 0 ? (
            <div className="py-12 text-center text-xs text-ink-muted font-medium">
              Belum ada antrean selesai atau dibatalkan hari ini.
            </div>
          ) : (
            <div className="space-y-2.5">
              {historyEntries.map((entry) => {
                const service = entry.service_id ? treatmentMap.get(entry.service_id) : undefined;
                const barber = entry.assigned_therapist_id
                  ? therapistMap.get(entry.assigned_therapist_id)
                  : undefined;
                const isDone = entry.status === 'Done';
                const startLabel = formatWibTime(entry.started_at || entry.created_at);
                const endLabel = formatWibTime(entry.completed_at);
                const totalDuration = formatDurationBetween(
                  entry.started_at || entry.created_at,
                  entry.completed_at
                );

                return (
                  <div
                    key={entry.id}
                    className={`p-3.5 rounded-xl border border-border flex items-center justify-between gap-3 ${
                      isDone ? 'bg-surface-dim/30' : 'bg-surface-dim/20 opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs font-mono font-extrabold text-ink-muted">
                        {formatQueueCode(entry.queue_number)}
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className={`text-xs font-bold text-ink truncate ${!isDone ? 'line-through' : ''}`}>
                          {entry.customer_name}
                        </p>
                        <p className="text-[11px] text-ink-muted truncate">
                          {service ? service.nama_layanan : 'Layanan belum dipilih'}
                          {barber ? ` · ${barber.nama}` : ''}
                        </p>
                        {(startLabel || endLabel) && (
                          <p className="text-[10px] font-mono font-bold text-ink-muted">
                            {isDone
                              ? `${startLabel || '--:--'} – ${endLabel || '--:--'}${totalDuration ? ` (${totalDuration})` : ''}`
                              : `Daftar ${formatWibTime(entry.created_at) || '--:--'}${endLabel ? ` · Batal ${endLabel}` : ''}`}
                          </p>
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full border shrink-0 ${
                        isDone
                          ? 'bg-success-soft text-success-ink border-success-border'
                          : 'bg-danger-soft text-danger-ink border-danger-border'
                      }`}
                    >
                      {isDone ? 'Selesai' : 'Batal'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
