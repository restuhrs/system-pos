import { Appointment, Therapist, Treatment, WalkinQueueEntry } from '../types';

export interface UpcomingChairAppointment {
  appointment: Appointment;
  startsInMinutes: number;
  conflictsWithNextWalkin: boolean;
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

  let durationMins = treatmentMap.get(app.service_id)?.duration || 60;
  if (app.startTime && app.endTime) {
    const [sh, sm] = app.startTime.split(':').map(Number);
    const [eh, em] = app.endTime.split(':').map(Number);
    const diff = eh * 60 + em - (sh * 60 + sm);
    if (diff > 0) durationMins = diff;
  }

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

    const nextWaitingEntry =
      status === 'Available'
        ? (waitingList.find((w) => w.preferred_therapist_id === therapist.id) ??
           waitingList.find((w) => !w.preferred_therapist_id) ??
           null)
        : null;

    const upcoming = upcomingBookingByBarber.get(therapist.id);
    let nextAppointment: UpcomingChairAppointment | null = null;
    if (upcoming) {
      const startsInMinutes = Math.max(0, Math.ceil((upcoming.startMs - nowMs) / 60000));
      const nextServiceDuration = nextWaitingEntry?.service_id
        ? treatmentMap.get(nextWaitingEntry.service_id)?.duration
        : undefined;
      const conflictsWithNextWalkin = Boolean(
        nextServiceDuration && nowMs + nextServiceDuration * 60000 > upcoming.startMs
      );
      nextAppointment = {
        appointment: upcoming.appointment,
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

  const serviceDuration = activeEntry.service_id
    ? treatments.find((t) => t.id === activeEntry.service_id)?.duration
    : undefined;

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
