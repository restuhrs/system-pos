import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Armchair,
  Calendar,
  CheckCircle,
  Clock,
  CreditCard,
  Scissors,
  Users,
  XCircle,
} from 'lucide-react';
import { Appointment, Therapist, Treatment, WalkinQueueEntry } from '../types';
import {
  checkWalkinChairConflict,
  filterDailyWalkinEntries,
  formatElapsedMinutes,
  formatQueueCode,
  formatWibTime,
  getEstimatedFinishIso,
  getTodayJakartaDateKey,
  resolveServiceIds,
  selectChairStates,
  selectWalkinSummary,
  summarizeSelectedServices,
} from '../utils/walkinQueue';

interface WalkinQueueViewProps {
  entries: WalkinQueueEntry[];
  appointments?: Appointment[];
  therapists: Therapist[];
  treatments: Treatment[];
  onAssignToChair: (entry: WalkinQueueEntry, therapistId: string) => Promise<void> | void;
  onCancelWalkin: (entry: WalkinQueueEntry) => Promise<void> | void;
  onSettleWalkin: (entry: WalkinQueueEntry) => Promise<void> | void;
  onCompleteWalkin?: (entry: WalkinQueueEntry) => Promise<void> | void;
  onSettleAppointment?: (app: Appointment) => Promise<void> | void;
  onCompleteAppointment?: (app: Appointment) => Promise<void> | void;
  userRole?: string;
}

export default function WalkinQueueView({
  entries,
  appointments = [],
  therapists,
  treatments,
  onAssignToChair,
  onCancelWalkin,
  onSettleWalkin,
  onCompleteWalkin,
  onSettleAppointment,
  onCompleteAppointment,
  userRole,
}: WalkinQueueViewProps) {
  const isReadOnly = userRole === 'Terapis';
  const todayKey = getTodayJakartaDateKey();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedChairByEntry, setSelectedChairByEntry] = useState<Record<string, string>>({});

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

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

  const waitingEntries = useMemo(
    () => todayEntries.filter((entry) => entry.status === 'Waiting'),
    [todayEntries]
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

  const resolveChairChoice = (entry: WalkinQueueEntry): string => {
    const eligibleChairs = availableChairs.filter(
      (c) => !checkWalkinChairConflict({ chair: c, entry, treatmentMap, nowMs })
    );
    const manual = selectedChairByEntry[entry.id];
    if (manual && eligibleChairs.some((c) => c.therapist.id === manual)) {
      return manual;
    }
    if (
      entry.preferred_therapist_id &&
      eligibleChairs.some((c) => c.therapist.id === entry.preferred_therapist_id)
    ) {
      return entry.preferred_therapist_id;
    }
    return eligibleChairs[0]?.therapist.id || '';
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-surface p-5 rounded-2xl border border-border shadow-premium-sm">
        <div>
          <h2 className="text-base font-extrabold text-ink flex items-center gap-2">
            <Armchair className="w-5 h-5 text-brand-text" />
            Papan Kursi &amp; Antrean
          </h2>
          <p className="text-xs text-ink-muted font-medium mt-0.5">
            {todayDisplayLabel}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="bg-warning-soft border border-warning-border rounded-xl px-3.5 py-2 text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-warning-ink block">Menunggu</span>
            <span className="text-lg font-extrabold text-ink font-mono">{summary.waitingCount}</span>
          </div>
          <div className="bg-brand-soft border border-border-brand-soft rounded-xl px-3.5 py-2 text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-accent block">Di Kursi</span>
            <span className="text-lg font-extrabold text-ink font-mono">{summary.inChairCount}</span>
          </div>
          <div className="bg-success-soft border border-success-border rounded-xl px-3.5 py-2 text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-success-ink block">Kosong</span>
            <span className="text-lg font-extrabold text-ink font-mono">
              {summary.availableChairs}/{summary.totalChairs}
            </span>
          </div>
        </div>
      </div>

      {/* Status Kursi Kapster */}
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

              const activeSession = (() => {
                if (occupied) {
                  const serviceIds = resolveServiceIds(occupied.service_id, occupied.service_ids);
                  const servicesSummary = summarizeSelectedServices(serviceIds, treatmentMap);
                  const startIso = occupied.started_at || occupied.created_at;
                  const startLabel = formatWibTime(startIso);
                  const endLabel = servicesSummary.totalDuration
                    ? formatWibTime(getEstimatedFinishIso(startIso, servicesSummary.totalDuration))
                    : null;
                  const queueCode = formatQueueCode(occupied.queue_number);
                  const displayName = occupied.customer_name.includes(queueCode)
                    ? occupied.customer_name
                    : `${queueCode} ${occupied.customer_name}`;

                  return {
                    type: 'walkin' as const,
                    displayName,
                    serviceText:
                      servicesSummary.services.length > 0
                        ? `${servicesSummary.label}${servicesSummary.totalDuration ? ` (${servicesSummary.totalDuration} mnt)` : ''}`
                        : 'Layanan belum dipilih',
                    timeRange: startLabel
                      ? (endLabel ? `${startLabel} – ${endLabel}` : `${startLabel} – --:--`)
                      : '--:--',
                    elapsedLabel: formatElapsedMinutes(startIso, nowMs),
                    notes: occupied.notes || null,
                    isPaid: Boolean(occupied.is_paid),
                    onComplete: onCompleteWalkin ? () => onCompleteWalkin(occupied) : undefined,
                    onPay: () => onSettleWalkin(occupied),
                    onCancel: () => onCancelWalkin(occupied),
                  };
                }

                if (booked) {
                  const serviceIds = resolveServiceIds(booked.service_id, booked.service_ids);
                  const servicesSummary = summarizeSelectedServices(serviceIds, treatmentMap);
                  const startIso =
                    booked.appointment_ts || `${todayKey}T${booked.startTime}:00+07:00`;
                  const durationLabel = servicesSummary.totalDuration
                    ? ` (${servicesSummary.totalDuration} mnt)`
                    : '';
                  const serviceLabel =
                    servicesSummary.services.length > 0 ? servicesSummary.label : booked.label;

                  return {
                    type: 'booking' as const,
                    displayName: booked.patientName,
                    serviceText: `${serviceLabel}${durationLabel}`,
                    timeRange: `${booked.startTime} – ${booked.endTime}`,
                    elapsedLabel: formatElapsedMinutes(startIso, nowMs),
                    notes: booked.notes || null,
                    isPaid: Boolean(booked.is_paid),
                    onComplete: onCompleteAppointment ? () => onCompleteAppointment(booked) : undefined,
                    onPay: onSettleAppointment ? () => onSettleAppointment(booked) : undefined,
                    onCancel: undefined,
                  };
                }

                return null;
              })();

              const statusBadge = activeSession
                ? activeSession.type === 'walkin'
                  ? activeSession.isPaid
                    ? { label: 'Walk-in · Lunas', cls: 'bg-success-soft text-success-ink border-success-border' }
                    : { label: 'Walk-in · Belum Bayar', cls: 'bg-brand-soft text-ink-accent border-border-brand-soft' }
                  : activeSession.isPaid
                    ? { label: 'Booking · Lunas', cls: 'bg-success-soft text-success-ink border-success-border' }
                    : { label: 'Booking · Belum Bayar', cls: 'bg-warning-soft text-warning-ink border-warning-border' }
                : { label: 'Kosong', cls: 'bg-success-soft text-success-ink border-success-border' };

              return (
                <div
                  key={chair.therapist.id}
                  className={`bg-surface rounded-2xl border p-4 flex flex-col justify-between gap-3.5 shadow-premium-sm transition-all ${
                    activeSession
                      ? activeSession.isPaid
                        ? 'border-success-border ring-1 ring-success-border/40'
                        : activeSession.type === 'booking'
                          ? 'border-warning-border ring-1 ring-warning-border/40'
                          : 'border-[#0089CB] ring-1 ring-[#0089CB]/20'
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

                  {activeSession ? (
                    <div className="space-y-3">
                      <div className="bg-surface-dim rounded-xl p-3 border border-border/60 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-ink truncate">
                            {activeSession.displayName}
                          </span>
                          <span className="text-[10px] font-mono font-bold text-ink-accent shrink-0">
                            {activeSession.timeRange}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-ink-body truncate">
                          {activeSession.serviceText}
                        </p>
                        <div className="flex items-center gap-1 text-[10px] font-mono font-bold text-ink-muted">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>Berjalan {activeSession.elapsedLabel}</span>
                        </div>
                        {activeSession.notes && (
                          <p className="text-[10px] text-ink-muted italic truncate">"{activeSession.notes}"</p>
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
                        activeSession.isPaid && activeSession.onComplete ? (
                          <button
                            type="button"
                            onClick={activeSession.onComplete}
                            className="w-full min-h-[48px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <CheckCircle className="w-4 h-4 shrink-0" />
                            Selesai Cukur
                          </button>
                        ) : activeSession.onPay ? (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={activeSession.onPay}
                              className="flex-1 min-h-[48px] px-3 rounded-xl bg-[#0089CB] hover:bg-[#0C3B54] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <CreditCard className="w-4 h-4 shrink-0" />
                              Bayar di POS
                            </button>
                            {activeSession.onCancel && (
                              <button
                                type="button"
                                onClick={activeSession.onCancel}
                                title="Batalkan antrean ini"
                                aria-label="Batalkan antrean di kursi"
                                className="min-h-[48px] min-w-[48px] rounded-xl bg-surface hover:bg-danger-soft text-danger-ink border border-danger-border flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ) : null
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
                          <span>Siap melayani</span>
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
                        chair.nextAppointment?.conflictsWithNextWalkin ? (
                          <div className="w-full min-h-[48px] px-3.5 rounded-xl bg-danger-soft text-danger-ink border border-danger-border font-bold text-xs flex items-center justify-center gap-1.5 text-center">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>Bentrok Booking {chair.nextAppointment.appointment.startTime}</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onAssignToChair(chair.nextWaitingEntry!, chair.therapist.id)}
                            className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0089CB] hover:bg-[#0C3B54] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Armchair className="w-4 h-4" />
                            Panggil {formatQueueCode(chair.nextWaitingEntry.queue_number)} ke Kursi
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Antrean Menunggu */}
      <section className="bg-surface border border-border rounded-2xl p-5 shadow-premium-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <h3 className="text-sm font-extrabold text-ink">
            Antrean Menunggu ({waitingEntries.length})
          </h3>
        </div>

        {waitingEntries.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-bold text-ink">Antrean sedang kosong</p>
          </div>
        ) : (
          <div className="space-y-3">
            {waitingEntries.map((entry) => {
              const entryServices = summarizeSelectedServices(
                resolveServiceIds(entry.service_id, entry.service_ids),
                treatmentMap
              );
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
                        {entry.is_paid && (
                          <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-success-soft text-success-ink border border-success-border">
                            Lunas
                          </span>
                        )}
                        <span className="text-[10px] font-mono font-bold text-ink-muted flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {createdTimeLabel ? `Daftar ${createdTimeLabel} · ` : ''}
                          Tunggu {formatElapsedMinutes(entry.created_at, nowMs)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-body font-semibold">
                        <span>
                          {entryServices.services.length > 0
                            ? `${entryServices.label}${entryServices.totalDuration ? ` (${entryServices.totalDuration} mnt)` : ''}`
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
                        chosenChairId ? (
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
                              {availableChairs.map((c) => {
                                const conflictReason = checkWalkinChairConflict({
                                  chair: c,
                                  entry,
                                  treatmentMap,
                                  nowMs,
                                });
                                return (
                                  <option
                                    key={c.therapist.id}
                                    value={c.therapist.id}
                                    disabled={Boolean(conflictReason)}
                                  >
                                    Kursi {c.chairNumber} · {c.therapist.nama}
                                    {conflictReason
                                      ? ` (Bentrok ${c.nextAppointment?.appointment.startTime || 'Booking'})`
                                      : ''}
                                  </option>
                                );
                              })}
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
                          <span className="text-[11px] font-bold text-danger-ink bg-danger-soft border border-danger-border px-3 py-2 rounded-xl">
                            Bentrok jadwal booking terdekat
                          </span>
                        )
                      ) : (
                        <span className="text-[11px] font-bold text-warning-ink bg-warning-soft border border-warning-border px-3 py-2 rounded-xl">
                          Semua kursi terisi
                        </span>
                      )}
                      {!entry.is_paid && (
                        <button
                          type="button"
                          onClick={() => onCancelWalkin(entry)}
                          aria-label={`Batalkan antrean ${entry.customer_name}`}
                          className="min-h-[48px] min-w-[48px] rounded-xl bg-surface hover:bg-danger-soft text-danger-ink border border-danger-border flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <XCircle className="w-4 h-4" />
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
    </div>
  );
}
