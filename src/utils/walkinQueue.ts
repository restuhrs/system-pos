import { Appointment, CartItem, Therapist, Treatment, WalkinQueueEntry } from '../types';

export interface UpcomingChairAppointment {
  appointment: Appointment;
  startMs: number;
  startsInMinutes: number;
  conflictsWithNextWalkin: boolean;
}

export type BookingSlotStatus = 'available' | 'past' | 'booked' | 'walkin';

export interface BookingSlotEvaluation {
  timeSlot: string;
  status: BookingSlotStatus;
  reason: string;
}

export interface BarberChairState {
  chairNumber: number;
  therapist: Therapist;
  status: 'Available' | 'Occupied' | 'Booked';
  currentEntry: WalkinQueueEntry | null;
  currentAppointment: Appointment | null;
  nextWaitingEntry: WalkinQueueEntry | null;
  nextAppointment: UpcomingChairAppointment | null;
}

export interface WalkinQueueSummary {
  waitingCount: number;
  inChairCount: number;
  doneCount: number;
  cancelledCount: number;
  availableChairs: number;
  totalChairs: number;
}

export interface SelectChairStatesOptions {
  appointments?: Appointment[];
  treatments?: Treatment[];
  treatmentMap?: Map<string, Treatment>;
  nowMs?: number;
}

const JAKARTA_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const JAKARTA_TIME_FMT = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function formatMinutesLabel(diffMins: number): string {
  const safeMins = Math.max(0, Math.floor(diffMins));
  if (safeMins < 1) return '< 1 mnt';
  if (safeMins < 60) return `${safeMins} mnt`;
  const hours = Math.floor(safeMins / 60);
  const mins = safeMins % 60;
  return mins > 0 ? `${hours}j ${mins}m` : `${hours}j`;
}

export function getTodayJakartaDateKey(date: Date = new Date()): string {
  return JAKARTA_DATE_FMT.format(date);
}

export function formatWibTime(isoTimestamp?: string | null): string | null {
  if (!isoTimestamp) return null;
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return null;
  return JAKARTA_TIME_FMT.format(date).replace(/\./g, ':');
}

export function getEstimatedFinishIso(
  startedAt?: string | null,
  durationMinutes?: number | null
): string | null {
  if (!startedAt || !durationMinutes || durationMinutes <= 0) return null;
  const startMs = new Date(startedAt).getTime();
  if (!Number.isFinite(startMs)) return null;
  return new Date(startMs + durationMinutes * 60000).toISOString();
}

export function formatDurationBetween(
  startIso?: string | null,
  endIso?: string | null
): string | null {
  if (!startIso || !endIso) return null;
  const startMs = new Date(startIso).getTime();
  const endMs = new Date(endIso).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return null;
  return formatMinutesLabel((endMs - startMs) / 60000);
}

export function formatQueueCode(queueNumber: number): string {
  const safe = Math.max(1, Math.floor(Number(queueNumber) || 1));
  return `#${String(safe).padStart(2, '0')}`;
}

export interface SelectedServicesSummary {
  services: Treatment[];
  label: string;
  totalDuration: number | null;
  totalPrice: number;
}

export function resolveServiceIds(
  primaryId?: string | null,
  serviceIds?: string[] | null
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  if (Array.isArray(serviceIds)) {
    for (const id of serviceIds) {
      if (id && !seen.has(id)) {
        seen.add(id);
        result.push(id);
      }
    }
  }
  if (primaryId && !seen.has(primaryId)) {
    result.unshift(primaryId);
  }
  return result;
}

export function summarizeSelectedServices(
  serviceIds: string[],
  treatmentMap: Map<string, Treatment>
): SelectedServicesSummary {
  const services: Treatment[] = [];
  let totalDuration = 0;
  let hasDuration = false;
  let totalPrice = 0;

  for (const id of serviceIds) {
    const svc = treatmentMap.get(id);
    if (!svc) continue;
    services.push(svc);
    totalPrice += Number(svc.harga_jual) || 0;
    if (svc.duration && svc.duration > 0) {
      totalDuration += svc.duration;
      hasDuration = true;
    }
  }

  return {
    services,
    label: services.length > 0 ? services.map((s) => s.nama_layanan).join(' + ') : 'Layanan belum dipilih',
    totalDuration: services.length > 0 && hasDuration ? totalDuration : null,
    totalPrice,
  };
}

export function getNextQueueNumber(entries: WalkinQueueEntry[], queueDate: string): number {
  let maxNum = 0;
  for (const entry of entries) {
    if (entry.queue_date === queueDate && entry.queue_number > maxNum) {
      maxNum = entry.queue_number;
    }
  }
  return maxNum + 1;
}

export function filterDailyWalkinEntries(
  entries: WalkinQueueEntry[],
  queueDate: string
): WalkinQueueEntry[] {
  return entries
    .filter((entry) => entry.queue_date === queueDate)
    .sort((a, b) => a.queue_number - b.queue_number || a.created_at.localeCompare(b.created_at));
}

function resolveAppointmentWindow(
  app: Appointment,
  treatmentMap: Map<string, Treatment>,
  fallbackDateKey: string
): { dateKey: string; startMs: number; endMs: number } | null {
  let startMs: number;
  let dateKey: string;

  if (app.appointment_ts) {
    const d = new Date(app.appointment_ts);
    if (Number.isNaN(d.getTime())) return null;
    startMs = d.getTime();
    dateKey = getTodayJakartaDateKey(d);
  } else if (app.startTime) {
    const d = new Date(`${fallbackDateKey}T${app.startTime}:00+07:00`);
    if (Number.isNaN(d.getTime())) return null;
    startMs = d.getTime();
    dateKey = fallbackDateKey;
  } else {
    return null;
  }

  const selectedIds = resolveServiceIds(app.service_id, app.service_ids);
  const summarized = summarizeSelectedServices(selectedIds, treatmentMap);
  let durationMins = summarized.totalDuration || 0;
  if (durationMins <= 0 && app.startTime && app.endTime) {
    const [sh, sm] = app.startTime.split(':').map(Number);
    const [eh, em] = app.endTime.split(':').map(Number);
    const diff = eh * 60 + em - (sh * 60 + sm);
    if (diff > 0) durationMins = diff;
  }
  if (durationMins <= 0) durationMins = 60;

  return {
    dateKey,
    startMs,
    endMs: startMs + durationMins * 60000,
  };
}

export function selectChairStates(
  therapists: Therapist[],
  entries: WalkinQueueEntry[],
  queueDate: string,
  options: SelectChairStatesOptions = {}
): BarberChairState[] {
  const { appointments = [], treatments = [], treatmentMap: providedMap, nowMs = Date.now() } = options;
  const activeBarbers = therapists.filter((t) => t.is_active);
  const todayEntries = filterDailyWalkinEntries(entries, queueDate);
  const treatmentMap = providedMap ?? new Map(treatments.map((t) => [t.id, t]));

  const inChairByBarber = new Map<string, WalkinQueueEntry>();
  const waitingList: WalkinQueueEntry[] = [];

  for (const entry of todayEntries) {
    if (entry.status === 'In Chair' && entry.assigned_therapist_id) {
      if (!inChairByBarber.has(entry.assigned_therapist_id)) {
        inChairByBarber.set(entry.assigned_therapist_id, entry);
      }
    } else if (entry.status === 'Waiting') {
      waitingList.push(entry);
    }
  }

  const activeBookingByBarber = new Map<string, Appointment>();
  const upcomingBookingByBarber = new Map<string, { appointment: Appointment; startMs: number }>();

  for (const app of appointments) {
    if (!app.therapist_id || app.status === 'Done' || app.status === 'Cancelled') continue;
    const win = resolveAppointmentWindow(app, treatmentMap, queueDate);
    if (!win || win.dateKey !== queueDate) continue;

    const isOngoingBooking =
      app.status === 'In Progress' ||
      (win.startMs <= nowMs && nowMs < win.endMs);

    if (isOngoingBooking) {
      if (!activeBookingByBarber.has(app.therapist_id)) {
        activeBookingByBarber.set(app.therapist_id, app);
      }
      continue;
    }

    if (win.startMs > nowMs) {
      const existing = upcomingBookingByBarber.get(app.therapist_id);
      if (!existing || win.startMs < existing.startMs) {
        upcomingBookingByBarber.set(app.therapist_id, { appointment: app, startMs: win.startMs });
      }
    }
  }

  return activeBarbers.map((therapist, index) => {
    const currentEntry = inChairByBarber.get(therapist.id) ?? null;
    const currentAppointment = currentEntry
      ? null
      : (activeBookingByBarber.get(therapist.id) ?? null);
    const status: BarberChairState['status'] = currentEntry
      ? 'Occupied'
      : currentAppointment
        ? 'Booked'
        : 'Available';

    const upcoming = upcomingBookingByBarber.get(therapist.id);
    const fitsBeforeUpcoming = (entry: WalkinQueueEntry): boolean => {
      if (!upcoming) return true;
      const entryIds = resolveServiceIds(entry.service_id, entry.service_ids);
      const entryDur = summarizeSelectedServices(entryIds, treatmentMap).totalDuration;
      if (!entryDur) return true;
      return nowMs + entryDur * 60000 <= upcoming.startMs;
    };

    const nextWaitingEntry =
      status === 'Available'
        ? (waitingList.find((w) => w.preferred_therapist_id === therapist.id && fitsBeforeUpcoming(w)) ??
           waitingList.find((w) => !w.preferred_therapist_id && fitsBeforeUpcoming(w)) ??
           waitingList.find((w) => w.preferred_therapist_id === therapist.id) ??
           waitingList.find((w) => !w.preferred_therapist_id) ??
           null)
        : null;

    let nextAppointment: UpcomingChairAppointment | null = null;
    if (upcoming) {
      const startsInMinutes = Math.max(0, Math.ceil((upcoming.startMs - nowMs) / 60000));
      const nextIds = nextWaitingEntry
        ? resolveServiceIds(nextWaitingEntry.service_id, nextWaitingEntry.service_ids)
        : [];
      const nextServiceDuration = summarizeSelectedServices(nextIds, treatmentMap).totalDuration;
      const conflictsWithNextWalkin = Boolean(
        nextServiceDuration && nowMs + nextServiceDuration * 60000 > upcoming.startMs
      );
      nextAppointment = {
        appointment: upcoming.appointment,
        startMs: upcoming.startMs,
        startsInMinutes,
        conflictsWithNextWalkin,
      };
    }

    return {
      chairNumber: index + 1,
      therapist,
      status,
      currentEntry,
      currentAppointment,
      nextWaitingEntry,
      nextAppointment,
    };
  });
}

export function selectWalkinSummary(
  chairStates: BarberChairState[],
  todayEntries: WalkinQueueEntry[]
): WalkinQueueSummary {
  let waitingCount = 0;
  let inChairCount = 0;
  let doneCount = 0;
  let cancelledCount = 0;

  for (const entry of todayEntries) {
    if (entry.status === 'Waiting') waitingCount += 1;
    else if (entry.status === 'In Chair') inChairCount += 1;
    else if (entry.status === 'Done') doneCount += 1;
    else if (entry.status === 'Cancelled') cancelledCount += 1;
  }

  const availableChairs = chairStates.filter((c) => c.status === 'Available').length;
  return {
    waitingCount,
    inChairCount,
    doneCount,
    cancelledCount,
    availableChairs,
    totalChairs: chairStates.length,
  };
}

export function formatElapsedMinutes(isoTimestamp?: string | null, nowMs: number = Date.now()): string {
  if (!isoTimestamp) return 'Baru saja';
  const startMs = new Date(isoTimestamp).getTime();
  if (!Number.isFinite(startMs)) return 'Baru saja';
  return formatMinutesLabel((nowMs - startMs) / 60000);
}

export function findActiveWalkinConflict(params: {
  walkinEntries: WalkinQueueEntry[];
  treatments: Treatment[];
  therapistId: string;
  dateKey: string;
  targetStartMins: number;
  targetEndMins: number;
  nowMs?: number;
}): { entry: WalkinQueueEntry; estimatedEndLabel: string | null } | null {
  const {
    walkinEntries,
    treatments,
    therapistId,
    dateKey,
    targetStartMins,
    targetEndMins,
    nowMs = Date.now(),
  } = params;

  const todayKey = getTodayJakartaDateKey(new Date(nowMs));
  if (dateKey !== todayKey) return null;

  const activeEntry = walkinEntries.find(
    (w) =>
      w.queue_date === dateKey &&
      w.status === 'In Chair' &&
      w.assigned_therapist_id === therapistId
  );
  if (!activeEntry) return null;

  const startIso = activeEntry.started_at || activeEntry.created_at;
  const startTimeStr = formatWibTime(startIso);
  if (!startTimeStr) return null;
  const [sh, sm] = startTimeStr.split(':').map(Number);
  const walkinStartMins = sh * 60 + sm;

  const treatmentMap = new Map(treatments.map((t) => [t.id, t]));
  const activeServiceIds = resolveServiceIds(activeEntry.service_id, activeEntry.service_ids);
  const serviceDuration = summarizeSelectedServices(activeServiceIds, treatmentMap).totalDuration;

  const nowTimeStr = formatWibTime(new Date(nowMs).toISOString()) || startTimeStr;
  const [nh, nm] = nowTimeStr.split(':').map(Number);
  const nowMins = nh * 60 + nm;

  // Jika layanan sudah dipilih pakai estimasi selesai; jika belum dipilih, blokir slot yang beririsan dengan waktu sedang berlangsung
  const walkinEndMins = serviceDuration
    ? Math.max(nowMins + 1, walkinStartMins + serviceDuration)
    : nowMins + 1;

  if (targetStartMins < walkinEndMins && walkinStartMins < targetEndMins) {
    const estEndIso = getEstimatedFinishIso(startIso, serviceDuration);
    return {
      entry: activeEntry,
      estimatedEndLabel: formatWibTime(estEndIso),
    };
  }

  return null;
}

export function checkWalkinChairConflict(params: {
  chair: BarberChairState;
  entry: WalkinQueueEntry;
  treatmentMap: Map<string, Treatment>;
  nowMs?: number;
}): string | null {
  const { chair, entry, treatmentMap, nowMs = Date.now() } = params;
  if (chair.status === 'Occupied' && chair.currentEntry) {
    return `Kursi sedang melayani ${formatQueueCode(chair.currentEntry.queue_number)}.`;
  }
  if (chair.status === 'Booked' && chair.currentAppointment) {
    return `Kursi terpakai Booking ${chair.currentAppointment.startTime}–${chair.currentAppointment.endTime}.`;
  }
  if (chair.nextAppointment) {
    const entryIds = resolveServiceIds(entry.service_id, entry.service_ids);
    const totalDuration = summarizeSelectedServices(entryIds, treatmentMap).totalDuration;
    if (totalDuration && nowMs + totalDuration * 60000 > chair.nextAppointment.startMs) {
      return `Durasi layanan (${totalDuration} mnt) bentrok dengan Booking ${chair.nextAppointment.appointment.startTime}.`;
    }
  }
  return null;
}

export function evaluateBookingSlot(params: {
  timeSlot: string;
  dateKey: string;
  therapistId: string;
  therapistName?: string;
  durationMins: number;
  appointments: Array<{
    dateKey: string;
    therapistId: string;
    timeSlot: string;
    duration: number;
    status: string;
    treatmentName: string;
    customerName: string;
  }>;
  walkinEntries: WalkinQueueEntry[];
  treatments: Treatment[];
  nowMs?: number;
}): BookingSlotEvaluation {
  const {
    timeSlot,
    dateKey,
    therapistId,
    therapistName,
    durationMins,
    appointments,
    walkinEntries,
    treatments,
    nowMs = Date.now(),
  } = params;

  const todayKey = getTodayJakartaDateKey(new Date(nowMs));
  const [sh, sm] = timeSlot.split(':').map(Number);
  const targetStart = sh * 60 + sm;
  const targetEnd = targetStart + Math.max(1, durationMins || 60);

  if (!dateKey || dateKey < todayKey) {
    return {
      timeSlot,
      status: 'past',
      reason: 'Tanggal sudah lewat.',
    };
  }

  if (dateKey === todayKey) {
    const nowTimeStr = formatWibTime(new Date(nowMs).toISOString());
    if (nowTimeStr) {
      const [nh, nm] = nowTimeStr.split(':').map(Number);
      if (targetStart < nh * 60 + nm) {
        return {
          timeSlot,
          status: 'past',
          reason: `Jam ${timeSlot} WIB sudah terlewati.`,
        };
      }
    }
  }

  if (!therapistId) {
    return { timeSlot, status: 'available', reason: '' };
  }

  const displayBarber = therapistName || therapistId;

  for (const app of appointments) {
    if (app.status === 'Cancelled') continue;
    if (app.dateKey === dateKey && app.therapistId === therapistId) {
      const [ah, am] = app.timeSlot.split(':').map(Number);
      const appStart = ah * 60 + am;
      const appEnd = appStart + app.duration;
      if (targetStart < appEnd && targetEnd > appStart) {
        return {
          timeSlot,
          status: 'booked',
          reason: `Kapster ${displayBarber} sudah memiliki agenda "${app.treatmentName}" untuk ${app.customerName} pada jam ${app.timeSlot} (${app.duration} menit).`,
        };
      }
    }
  }

  const walkinConflict = findActiveWalkinConflict({
    walkinEntries,
    treatments,
    therapistId,
    dateKey,
    targetStartMins: targetStart,
    targetEndMins: targetEnd,
    nowMs,
  });
  if (walkinConflict) {
    const estText = walkinConflict.estimatedEndLabel
      ? ` (est. selesai ${walkinConflict.estimatedEndLabel})`
      : ' (layanan belum dipilih)';
    return {
      timeSlot,
      status: 'walkin',
      reason: `Kapster ${displayBarber} sedang melayani walk-in ${formatQueueCode(walkinConflict.entry.queue_number)} (${walkinConflict.entry.customer_name})${estText}.`,
    };
  }

  return { timeSlot, status: 'available', reason: '' };
}

export interface PosBarberScheduleNotice {
  barberId: string;
  severity: 'conflict' | 'warning';
  message: string;
}

export interface PosCartScheduleEvaluation {
  hasConflict: boolean;
  notices: PosBarberScheduleNotice[];
}

export function getPosBarberOptionConflict(params: {
  chair?: BarberChairState;
  durationMins: number;
  activeAppointmentId?: string;
  activeWalkinId?: string;
  nowMs?: number;
}): string | null {
  const { chair, durationMins, activeAppointmentId, activeWalkinId, nowMs = Date.now() } = params;
  if (!chair) return null;

  // Pembayaran booking bayar-di-depan sudah divalidasi slotnya di Janji Temu
  if (activeAppointmentId) {
    return null;
  }

  const isSettlingOwnWalkin =
    chair.status === 'Occupied' && Boolean(activeWalkinId && chair.currentEntry?.id === activeWalkinId);
  if (isSettlingOwnWalkin) {
    return null;
  }

  if (chair.status === 'Occupied' && chair.currentEntry) {
    return `Walk-in ${formatQueueCode(chair.currentEntry.queue_number)}`;
  }
  if (chair.status === 'Booked' && chair.currentAppointment) {
    return `Booking ${chair.currentAppointment.startTime}–${chair.currentAppointment.endTime}`;
  }
  if (chair.nextAppointment && durationMins > 0) {
    if (nowMs + durationMins * 60000 > chair.nextAppointment.startMs) {
      return `Bentrok Booking ${chair.nextAppointment.appointment.startTime}`;
    }
  }
  return null;
}

export function evaluatePosCartSchedule(params: {
  cart: CartItem[];
  chairStates: BarberChairState[];
  treatmentMap?: Map<string, Treatment>;
  activeAppointmentId?: string;
  activeWalkinId?: string;
  nowMs?: number;
}): PosCartScheduleEvaluation {
  const {
    cart,
    chairStates,
    treatmentMap,
    activeAppointmentId,
    activeWalkinId,
    nowMs = Date.now(),
  } = params;

  // Pembayaran booking bayar-di-depan tidak bentrok dengan kondisi kursi saat ini
  if (activeAppointmentId) {
    return { hasConflict: false, notices: [] };
  }

  const chairByBarber = new Map(chairStates.map((c) => [c.therapist.id, c]));
  const durationByBarber = new Map<string, number>();

  for (const item of cart) {
    if (!item.therapist_id) continue;
    const itemDur = Math.max(1, item.treatment.duration || 60) * Math.max(1, item.quantity || 1);
    durationByBarber.set(item.therapist_id, (durationByBarber.get(item.therapist_id) || 0) + itemDur);
  }

  const notices: PosBarberScheduleNotice[] = [];
  let hasConflict = false;

  for (const [barberId, totalDur] of durationByBarber.entries()) {
    const chair = chairByBarber.get(barberId);
    if (!chair) continue;

    const isSettlingOwnWalkin =
      chair.status === 'Occupied' && Boolean(activeWalkinId && chair.currentEntry?.id === activeWalkinId);
    if (isSettlingOwnWalkin) continue;

    if (chair.status === 'Occupied' && chair.currentEntry) {
      hasConflict = true;
      const occSummary = treatmentMap
        ? summarizeSelectedServices(
            resolveServiceIds(chair.currentEntry.service_id, chair.currentEntry.service_ids),
            treatmentMap
          )
        : null;
      const estEnd = occSummary?.totalDuration
        ? formatWibTime(
            getEstimatedFinishIso(
              chair.currentEntry.started_at || chair.currentEntry.created_at,
              occSummary.totalDuration
            )
          )
        : null;
      notices.push({
        barberId,
        severity: 'conflict',
        message: `${chair.therapist.nama} sedang melayani Walk-in ${formatQueueCode(chair.currentEntry.queue_number)}${estEnd ? ` (Est. ${estEnd})` : ''}.`,
      });
    } else if (chair.status === 'Booked' && chair.currentAppointment) {
      hasConflict = true;
      notices.push({
        barberId,
        severity: 'conflict',
        message: `${chair.therapist.nama} sedang melayani Booking ${chair.currentAppointment.startTime}–${chair.currentAppointment.endTime}.`,
      });
    } else if (chair.nextAppointment) {
      if (nowMs + totalDur * 60000 > chair.nextAppointment.startMs) {
        hasConflict = true;
        notices.push({
          barberId,
          severity: 'conflict',
          message: `Durasi layanan (${totalDur} mnt) untuk ${chair.therapist.nama} bentrok dengan Booking ${chair.nextAppointment.appointment.startTime} (${chair.nextAppointment.startsInMinutes} mnt lagi).`,
        });
      } else if (chair.nextAppointment.startsInMinutes <= 45) {
        notices.push({
          barberId,
          severity: 'warning',
          message: `${chair.therapist.nama} ada Booking pukul ${chair.nextAppointment.appointment.startTime} (${chair.nextAppointment.startsInMinutes} mnt lagi).`,
        });
      }
    }
  }

  return { hasConflict, notices };
}
