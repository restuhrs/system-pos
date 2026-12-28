import React, { useState, useMemo } from 'react';
import { 
  ChevronLeft, 
  ChevronRight, 
  Calendar, 
  AlertTriangle, 
  Users, 
  Plus,
  X,
  CheckCircle,
  CreditCard
} from 'lucide-react';
import { Appointment, Customer, Treatment, Therapist, WalkinQueueEntry } from '../types';
import {
  BookingSlotEvaluation,
  evaluateBookingSlot,
  formatWibTime,
  resolveServiceIds,
  summarizeSelectedServices,
} from '../utils/walkinQueue';

interface AppointmentsViewProps {
  appointments: Appointment[];
  walkinEntries?: WalkinQueueEntry[];
  onAddAppointment?: (app: Appointment) => void;
  onSettleAppointment?: (app: Appointment) => void;
  onCompleteAppointment?: (app: Appointment) => void;
  onCancelAppointment?: (appId: string) => void;
  customers?: Customer[];
  treatments?: Treatment[];
  /** Therapist list sourced from `therapists` DB table — NOT users table */
  therapistList?: Therapist[];
  userRole?: string;
}

interface RenderedAppointment {
  id: string;
  customerName: string;
  therapistId: string;
  therapistName: string;
  treatmentName: string;
  timeSlot: string;
  duration: number;
  top: number;
  height: number;
  isConflict: boolean;
  isDashed?: boolean;
  category: string;
}

// Default seed therapists for offline/demo mode (replaced by DB data in production)
const DEFAULT_THERAPISTS: Therapist[] = [];

// Pastel colors function for categorizing services
const getPastelColor = (category: string) => {
  const cat = category ? category.toLowerCase() : '';
  if (cat.includes('hair')) {
    return {
      bg: 'bg-brand-soft',
      border: 'border-border-brand-soft',
      borderLeft: 'border-l-[#0089CB]',
      text: 'text-ink-accent',
      badge: 'bg-brand-soft text-ink-accent border-border-brand-soft'
    };
  } else if (cat.includes('massage') || cat.includes('reflexology') || cat.includes('spa') || cat.includes('treatment')) {
    return {
      bg: 'bg-success-soft',
      border: 'border-success-border',
      borderLeft: 'border-l-emerald-500',
      text: 'text-success-ink',
      badge: 'bg-success-soft text-success-ink border-success-border'
    };
  } else if (cat.includes('face') || cat.includes('facial') || cat.includes('care')) {
    return {
      bg: 'bg-purple-soft',
      border: 'border-purple-border',
      borderLeft: 'border-l-purple-500',
      text: 'text-purple-ink',
      badge: 'bg-purple-soft text-purple-ink border-purple-border'
    };
  } else {
    return {
      bg: 'bg-surface-dim',
      border: 'border-border',
      borderLeft: 'border-l-[#0089CB]',
      text: 'text-ink-accent',
      badge: 'bg-brand-soft text-ink-accent border-border-brand-soft'
    };
  }
};

const SLOT_HEIGHT_PX = 96;

function getJakartaDateKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const base = new Date(`${dateKey}T12:00:00+07:00`);
  base.setDate(base.getDate() + deltaDays);
  return getJakartaDateKey(base);
}

function getMondayDateKey(dateKey: string): string {
  const base = new Date(`${dateKey}T12:00:00+07:00`);
  const day = base.getDay();
  const offsetToMonday = (day + 6) % 7;
  return shiftDateKey(dateKey, -offsetToMonday);
}

function formatDynamicDateLabel(dateKey: string, todayKey: string): string {
  const dateObj = new Date(`${dateKey}T12:00:00+07:00`);
  const formatted = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(dateObj);

  if (dateKey === todayKey) return `Hari ini, ${formatted}`;
  if (dateKey === shiftDateKey(todayKey, -1)) return `Kemarin, ${formatted}`;
  if (dateKey === shiftDateKey(todayKey, 1)) return `Besok, ${formatted}`;

  const weekday = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short'
  }).format(dateObj);
  return `${weekday}, ${formatted}`;
}

function formatWeekRangeLabel(startKey: string, endKey: string): string {
  const startDate = new Date(`${startKey}T12:00:00+07:00`);
  const endDate = new Date(`${endKey}T12:00:00+07:00`);
  const sameYear = startKey.slice(0, 4) === endKey.slice(0, 4);
  const startStr = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' })
  }).format(startDate);
  const endStr = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(endDate);
  return `${startStr} – ${endStr}`;
}

function formatShortDayHeader(dateKey: string): { weekday: string; dayMonth: string } {
  const d = new Date(`${dateKey}T12:00:00+07:00`);
  return {
    weekday: new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long' }).format(d),
    dayMonth: new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short' }).format(d)
  };
}

function getAppointmentStatusBadge(
  status: string,
  isPaid?: boolean
): { label: string; badgeClass: string; isCancelled: boolean } | null {
  if (status === 'Done') {
    return { label: 'Selesai', badgeClass: 'bg-success-soft text-success-ink border-success-border', isCancelled: false };
  }
  if (status === 'Cancelled') {
    return { label: 'Batal', badgeClass: 'bg-danger-soft text-danger-ink border-danger-border', isCancelled: true };
  }
  if (isPaid) {
    return { label: 'Lunas', badgeClass: 'bg-success-soft text-success-ink border-success-border', isCancelled: false };
  }
  return { label: 'Belum Bayar', badgeClass: 'bg-warning-soft text-warning-ink border-warning-border', isCancelled: false };
}

export default function AppointmentsView({ 
  appointments, 
  walkinEntries = [],
  onAddAppointment, 
  onSettleAppointment,
  onCompleteAppointment,
  onCancelAppointment,
  customers = [], 
  treatments = [],
  therapistList,
  userRole
}: AppointmentsViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const todayDateKey = getJakartaDateKey(new Date(nowMs));
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => getJakartaDateKey());
  const [viewMode, setViewMode] = useState<'Hari' | 'Minggu'>('Hari');
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedAppIdForAction, setSelectedAppIdForAction] = useState<string | null>(null);

  React.useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const weekStartKey = useMemo(() => getMondayDateKey(selectedDateKey), [selectedDateKey]);
  const weekDateKeys = useMemo(
    () => Array.from({ length: 7 }, (_, i) => shiftDateKey(weekStartKey, i)),
    [weekStartKey]
  );
  const weekEndKey = weekDateKeys[6];

  const isSelectedDayPast = selectedDateKey < todayDateKey;
  const isNewBookingDisabled = viewMode === 'Hari' ? isSelectedDayPast : weekEndKey < todayDateKey;

  const selectedDateLabel = useMemo(
    () =>
      viewMode === 'Minggu'
        ? formatWeekRangeLabel(weekStartKey, weekEndKey)
        : formatDynamicDateLabel(selectedDateKey, todayDateKey),
    [viewMode, weekStartKey, weekEndKey, selectedDateKey, todayDateKey]
  );

  const handleShiftDate = (direction: -1 | 1) => {
    const step = viewMode === 'Minggu' ? 7 : 1;
    setSelectedDateKey((prev) => shiftDateKey(prev, direction * step));
  };

  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 1024 : false);
  const [selectedTherapistId, setSelectedTherapistId] = useState<string>('ALL');

  React.useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Resolve active therapist list: prefer prop from DB, fall back to defaults
  const activeTherapists = useMemo(() => {
    const list = therapistList && therapistList.length > 0 ? therapistList : DEFAULT_THERAPISTS;
    return list.filter(t => t.is_active);
  }, [therapistList]);

  const [formData, setFormData] = useState({
    customerId: '',
    customerName: '',
    therapistId: '',
    therapistName: '',
    dateKey: todayDateKey,
    timeSlot: '11:00',
    treatmentIds: [] as string[],
    notes: ''
  });

  const toggleBookingTreatment = (treatmentId: string) => {
    setFormData((prev) => ({
      ...prev,
      treatmentIds: prev.treatmentIds.includes(treatmentId)
        ? prev.treatmentIds.filter((id) => id !== treatmentId)
        : [...prev.treatmentIds, treatmentId],
    }));
  };

  const openBookingDrawer = (opts?: { dateKey?: string; timeSlot?: string; therapistId?: string }) => {
    const targetDate = opts?.dateKey ?? (selectedDateKey >= todayDateKey ? selectedDateKey : todayDateKey);
    if (targetDate < todayDateKey) return;
    const fallbackTherapist = activeTherapists[0];
    const requestedTherapistId = opts?.therapistId || formData.therapistId || fallbackTherapist?.id || '';
    const chosenTherapist = activeTherapists.find((t) => t.id === requestedTherapistId);
    const targetTherapistId = chosenTherapist ? chosenTherapist.id : requestedTherapistId;
    const targetTherapistName = chosenTherapist ? chosenTherapist.nama : formData.therapistName;

    let nextTimeSlot = opts?.timeSlot ?? '';
    if (!opts?.timeSlot) {
      const firstOpen = hours.find(
        (h) =>
          evaluateBookingSlot({
            timeSlot: h,
            dateKey: targetDate,
            therapistId: targetTherapistId,
            therapistName: targetTherapistName,
            durationMins: selectedBookingSummary.totalDuration || 60,
            appointments: allNormalizedAppointments,
            walkinEntries,
            treatments: activeTreatments,
            nowMs,
          }).status === 'available'
      );
      nextTimeSlot = firstOpen ?? '';
    }

    setFormData((prev) => ({
      ...prev,
      dateKey: targetDate,
      timeSlot: nextTimeSlot,
      therapistId: targetTherapistId,
      therapistName: targetTherapistName
    }));
    setIsDrawerOpen(true);
  };

  // Clean treatments without mock fallbacks
  const activeTreatments = useMemo(() => {
    return (treatments || []).filter((t) => t.is_active !== false);
  }, [treatments]);

  const treatmentMap = useMemo(
    () => new Map((treatments || []).map((t) => [t.id, t])),
    [treatments]
  );

  const selectedBookingSummary = useMemo(
    () => summarizeSelectedServices(formData.treatmentIds, treatmentMap),
    [formData.treatmentIds, treatmentMap]
  );

  // Specialty lookup — derived from treatment categories per therapist
  const getTherapistDisplayName = (t: Therapist) => `${t.nama}`;

  const hours = [
    '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'
  ];

  const allNormalizedAppointments = useMemo(() => {
    return appointments.map((app, index) => {
      const dateKey = app.appointment_ts
        ? getJakartaDateKey(new Date(app.appointment_ts))
        : todayDateKey;
      const hourIndex = hours.indexOf(app.startTime);
      const calculatedTop = hourIndex !== -1 ? hourIndex * SLOT_HEIGHT_PX + 6 : index * 88 + 6;
      
      const selectedIds = resolveServiceIds(app.service_id, app.service_ids);
      const servicesSummary = summarizeSelectedServices(selectedIds, treatmentMap);
      let durationInMins = servicesSummary.totalDuration || 0;
      if (durationInMins <= 0 && app.startTime && app.endTime) {
        const [sh, sm] = app.startTime.split(':').map(Number);
        const [eh, em] = app.endTime.split(':').map(Number);
        const diff = (eh * 60 + em) - (sh * 60 + sm);
        if (diff > 0) durationInMins = diff;
      }
      if (durationInMins <= 0) durationInMins = 60;

      const primaryTreatment = treatmentMap.get(selectedIds[0] || app.service_id);
      const category = primaryTreatment?.kategori || '';
      const displayLabel = servicesSummary.services.length > 0 ? servicesSummary.label : app.label;
      const proportionalHeight = Math.round((durationInMins / 60) * SLOT_HEIGHT_PX) - 12;

      return {
        id: app.id || `custom-${index}`,
        dateKey,
        customerName: app.patientName,
        therapistId: app.therapist_id,
        therapistName: app.therapistName,
        treatmentName: displayLabel,
        timeSlot: app.startTime,
        status: app.status || 'Scheduled',
        isPaid: Boolean(app.is_paid),
        duration: durationInMins,
        top: calculatedTop,
        height: Math.max(82, proportionalHeight),
        isConflict: app.isConflict || false,
        isDashed: app.dashed || false,
        category
      };
    });
  }, [appointments, treatments, todayDateKey]);

  const dynamicAppointments = useMemo(() => {
    if (viewMode === 'Minggu') {
      return allNormalizedAppointments
        .filter((app) => app.dateKey >= weekStartKey && app.dateKey <= weekEndKey)
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.timeSlot.localeCompare(b.timeSlot));
    }
    return allNormalizedAppointments.filter((app) => app.dateKey === selectedDateKey);
  }, [allNormalizedAppointments, viewMode, weekStartKey, weekEndKey, selectedDateKey]);

  const isBookingDatePast = !formData.dateKey || formData.dateKey < todayDateKey;

  const selectedTherapistNameForForm = useMemo(
    () =>
      activeTherapists.find((t) => t.id === formData.therapistId)?.nama ??
      formData.therapistName ??
      formData.therapistId,
    [activeTherapists, formData.therapistId, formData.therapistName]
  );

  const slotEvaluations = useMemo<BookingSlotEvaluation[]>(
    () =>
      hours.map((hour) =>
        evaluateBookingSlot({
          timeSlot: hour,
          dateKey: formData.dateKey,
          therapistId: formData.therapistId,
          therapistName: selectedTherapistNameForForm,
          durationMins: selectedBookingSummary.totalDuration || 60,
          appointments: allNormalizedAppointments,
          walkinEntries,
          treatments: activeTreatments,
          nowMs,
        })
      ),
    [
      formData.dateKey,
      formData.therapistId,
      selectedTherapistNameForForm,
      selectedBookingSummary.totalDuration,
      allNormalizedAppointments,
      walkinEntries,
      activeTreatments,
      nowMs,
    ]
  );

  const slotEvaluationMap = useMemo(
    () => new Map(slotEvaluations.map((s) => [s.timeSlot, s])),
    [slotEvaluations]
  );

  const conflictDetection = useMemo(() => {
    if (!formData.timeSlot || !formData.dateKey) {
      return { isConflict: false, reason: '' };
    }
    const evaluated = slotEvaluationMap.get(formData.timeSlot);
    if (evaluated && evaluated.status !== 'available') {
      return { isConflict: true, reason: evaluated.reason };
    }
    return { isConflict: false, reason: '' };
  }, [formData.timeSlot, formData.dateKey, slotEvaluationMap]);

  const nowWibMins = useMemo(() => {
    const str = formatWibTime(new Date(nowMs).toISOString());
    if (!str) return 0;
    const [h, m] = str.split(':').map(Number);
    return h * 60 + m;
  }, [nowMs]);

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isBookingDatePast || conflictDetection.isConflict) return;
    if (!formData.customerName && !formData.customerId) return;
    if (!formData.timeSlot || formData.treatmentIds.length === 0) return;

    let clientName = formData.customerName;
    if (formData.customerId) {
      const found = customers.find(c => c.id === formData.customerId);
      if (found) clientName = found.name;
    }

    const treatmentName = selectedBookingSummary.services.length > 0
      ? selectedBookingSummary.label
      : 'Layanan Barber';
    const duration = selectedBookingSummary.totalDuration || 60;
    const serviceId = formData.treatmentIds[0];
    const customerId = formData.customerId || '00000000-0000-0000-0000-000000000000';

    const [h, m] = formData.timeSlot.split(':').map(Number);
    const totalMinutes = h * 60 + m + duration;
    const endH = Math.floor(totalMinutes / 60);
    const endM = totalMinutes % 60;
    const endStr = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;

    const newApp: Appointment = {
      id: crypto.randomUUID(),
      customer_id: customerId,
      therapist_id: formData.therapistId,
      therapistName: formData.therapistName,
      service_id: serviceId,
      service_ids: [...formData.treatmentIds],
      patientName: clientName || 'Walk-In Guest',
      startTime: formData.timeSlot,
      endTime: endStr,
      label: treatmentName,
      status: 'Scheduled',
      is_paid: false,
      notes: formData.notes,
      appointment_ts: `${formData.dateKey}T${formData.timeSlot}:00+07:00`
    };

    if (onAddAppointment) {
      onAddAppointment(newApp);
    }

    setIsDrawerOpen(false);
    const defaultTherapist = activeTherapists[1] ?? activeTherapists[0];
    setFormData({
      customerId: '',
      customerName: '',
      therapistId: defaultTherapist?.id ?? '',
      therapistName: defaultTherapist?.nama ?? '',
      dateKey: selectedDateKey >= todayDateKey ? selectedDateKey : todayDateKey,
      timeSlot: '13:00',
      treatmentIds: [],
      notes: ''
    });
  };

  return (
    <div className="space-y-6 font-sans" id="appointments-view">
      {/* Controls Bar & Header */}
      <div className="bg-surface rounded-2xl p-5 shadow-premium-sm border border-border space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-ink tracking-tight">Jadwal Kapster</h2>
            <p className="text-[11px] text-ink-muted font-medium mt-0.5">Atur jadwal layanan pelanggan per kapster dan cegah bentrok waktu.</p>
          </div>

          <button 
            type="button"
            disabled={isNewBookingDisabled}
            title={isNewBookingDisabled ? 'Tidak dapat membuat jadwal pada tanggal yang sudah lewat' : 'Buat jadwal booking baru'}
            onClick={() => openBookingDrawer()}
            className={`w-full sm:w-auto justify-center whitespace-nowrap shrink-0 transition-all font-bold px-4 min-h-[48px] rounded-xl flex items-center gap-1.5 text-xs ${
              isNewBookingDisabled
                ? 'bg-surface-hover text-ink-muted border border-border cursor-not-allowed opacity-60'
                : 'bg-[#0089CB] text-white hover:bg-[#0C3B54] hover:shadow-premium-md shadow-premium-sm cursor-pointer'
            }`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            New Booking
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-3 border-t border-border/60">
          <div className="flex items-center justify-between gap-1 bg-surface-dim px-1.5 py-1 rounded-xl border border-border w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={() => handleShiftDate(-1)}
              aria-label="Tanggal sebelumnya"
              className="min-w-[48px] min-h-[48px] flex items-center justify-center hover:bg-surface rounded-lg transition-colors cursor-pointer text-brand-text shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDateKey(todayDateKey)}
              title="Kembali ke hari ini"
              className="font-bold text-xs text-ink px-2 font-mono min-h-[48px] hover:text-brand-text transition-colors cursor-pointer whitespace-nowrap flex-1 text-center"
            >
              {selectedDateLabel}
            </button>
            <button
              type="button"
              onClick={() => handleShiftDate(1)}
              aria-label="Tanggal berikutnya"
              className="min-w-[48px] min-h-[48px] flex items-center justify-center hover:bg-surface rounded-lg transition-colors cursor-pointer text-brand-text shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex gap-1 bg-surface-dim p-1 rounded-xl border border-border w-full sm:w-auto shrink-0">
            <button 
              onClick={() => setViewMode('Hari')}
              className={`flex-1 sm:flex-none px-3.5 min-h-[48px] text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                viewMode === 'Hari' 
                  ? 'bg-surface shadow-premium-sm text-brand-text border border-border/50 font-bold' 
                  : 'text-ink-body hover:text-brand-text'
              }`}
            >
              Lanes Hari
            </button>
            <button 
              onClick={() => setViewMode('Minggu')}
              className={`flex-1 sm:flex-none px-3.5 min-h-[48px] text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                viewMode === 'Minggu' 
                  ? 'bg-surface shadow-premium-sm text-brand-text border border-border/50 font-bold' 
                  : 'text-ink-body hover:text-brand-text'
              }`}
            >
              Agenda Minggu
            </button>
          </div>
        </div>
      </div>

      {activeTherapists.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-surface border border-border rounded-2xl shadow-premium-sm space-y-4 min-h-[450px]">
          <div className="w-16 h-16 rounded-full bg-surface-dim border border-border flex items-center justify-center animate-pulse">
            <Users className="w-6 h-6 text-brand-text" />
          </div>
          <div className="text-center max-w-sm space-y-1.5">
            <h3 className="text-sm font-bold text-ink">Kapster Tidak Ditemukan</h3>
            <p className="text-xs text-ink-muted leading-relaxed font-medium">
              Tidak ada kapster aktif yang terdaftar di database. Tambahkan kapster terlebih dahulu di menu Manajemen Staf.
            </p>
          </div>
        </div>
      ) : viewMode === 'Minggu' ? (
        <div className="space-y-4">
          <div className="flex overflow-x-auto gap-2 p-3 bg-surface border border-border rounded-2xl shadow-sm no-scrollbar scroll-smooth">
            <button 
              type="button"
              onClick={() => setSelectedTherapistId('ALL')}
              className={`px-4 min-h-[48px] text-xs font-bold rounded-xl transition-all flex-shrink-0 cursor-pointer ${
                selectedTherapistId === 'ALL' 
                  ? 'bg-[#0089CB] text-white shadow-sm' 
                  : 'bg-surface-dim text-ink border border-border/50'
              }`}
            >
              Semua Kapster
            </button>
            {activeTherapists.map(t => (
              <button 
                type="button"
                key={t.id}
                onClick={() => setSelectedTherapistId(t.id)}
                className={`px-4 min-h-[48px] text-xs font-bold rounded-xl transition-all flex-shrink-0 cursor-pointer ${
                  selectedTherapistId === t.id 
                    ? 'bg-[#0089CB] text-white shadow-sm' 
                    : 'bg-surface-dim text-ink border border-border/50'
                }`}
              >
                {t.nama}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-3">
            {weekDateKeys.map((dayKey) => {
              const { weekday, dayMonth } = formatShortDayHeader(dayKey);
              const isToday = dayKey === todayDateKey;
              const isPast = dayKey < todayDateKey;
              const dayApps = dynamicAppointments.filter(
                (app) =>
                  app.dateKey === dayKey &&
                  (selectedTherapistId === 'ALL' || app.therapistId === selectedTherapistId)
              );

              return (
                <div
                  key={dayKey}
                  className={`bg-surface border rounded-2xl p-3.5 flex flex-col gap-3 min-h-[240px] ${
                    isToday ? 'border-[#0089CB] ring-1 ring-[#0089CB]/30' : 'border-border'
                  } ${isPast ? 'opacity-80' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2 border-b border-border pb-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDateKey(dayKey);
                        setViewMode('Hari');
                      }}
                      className="text-left cursor-pointer group"
                      title="Buka tampilan harian tanggal ini"
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block group-hover:text-brand-text">
                        {weekday}
                      </span>
                      <span className="text-xs font-extrabold text-ink font-mono block mt-0.5 group-hover:text-brand-text">
                        {dayMonth}
                      </span>
                    </button>
                    {isToday ? (
                      <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-md bg-brand-soft text-ink-accent border border-border-brand-soft">
                        Hari Ini
                      </span>
                    ) : isPast ? (
                      <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-md bg-surface-dim text-ink-muted border border-border">
                        Lewat
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold font-mono text-ink-muted">
                        {dayApps.length}
                      </span>
                    )}
                  </div>

                  <div className="flex-1 space-y-2">
                    {dayApps.length > 0 ? (
                      dayApps.map((app) => {
                        const catStyle = getPastelColor(app.category);
                        const statusBadge = getAppointmentStatusBadge(app.status, app.isPaid);
                        return (
                          <div
                            key={app.id}
                            onClick={() => setSelectedAppIdForAction(app.id)}
                            className={`p-2.5 rounded-xl border border-l-[3px] ${catStyle.border} ${catStyle.borderLeft} ${catStyle.bg} cursor-pointer hover:shadow-sm transition-all space-y-1 ${statusBadge?.isCancelled ? 'opacity-60' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className={`text-[10px] font-bold font-mono ${catStyle.text}`}>{app.timeSlot}</span>
                              {statusBadge ? (
                                <span className={`text-[8px] font-bold uppercase px-1.5 py-0.5 rounded border ${statusBadge.badgeClass}`}>
                                  {statusBadge.label}
                                </span>
                              ) : (
                                <span className="text-[9px] font-bold text-ink-muted truncate">{app.therapistName}</span>
                              )}
                            </div>
                            <p className={`text-xs font-bold text-ink leading-snug line-clamp-2 ${statusBadge?.isCancelled ? 'line-through' : ''}`}>{app.treatmentName}</p>
                            <p className="text-[10px] font-semibold text-ink-body truncate flex items-center gap-1">
                              <Users className="w-3 h-3 shrink-0 text-brand-text" />
                              <span className="truncate">{app.customerName}</span>
                            </p>
                          </div>
                        );
                      })
                    ) : (
                      <div className="h-full min-h-[80px] flex items-center justify-center text-[10px] text-ink-muted font-medium text-center px-2">
                        Belum ada jadwal
                      </div>
                    )}
                  </div>

                  {!isPast && (
                    <button
                      type="button"
                      onClick={() =>
                        openBookingDrawer({
                          dateKey: dayKey,
                          therapistId: selectedTherapistId !== 'ALL' ? selectedTherapistId : (activeTherapists[0]?.id || '')
                        })
                      }
                      className="w-full min-h-[48px] border border-dashed border-border hover:border-[#0089CB] rounded-xl flex items-center justify-center gap-1 text-[11px] font-bold text-ink-muted hover:text-brand-text transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Booking
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : isMobile ? (
        <div className="space-y-4">
          {/* 1. Swiper Terapis Horizontal */}
          <div className="flex overflow-x-auto gap-2 p-3 bg-surface border border-border rounded-2xl shadow-sm no-scrollbar scroll-smooth">
            <button 
              type="button"
              onClick={() => setSelectedTherapistId('ALL')}
              className={`px-4 min-h-[48px] text-xs font-bold rounded-xl transition-all flex-shrink-0 cursor-pointer ${
                selectedTherapistId === 'ALL' 
                  ? 'bg-[#0089CB] text-white shadow-sm' 
                  : 'bg-surface-dim text-ink border border-border/50'
              }`}
            >
              Semua Kapster
            </button>
            {activeTherapists.map(t => (
              <button 
                type="button"
                key={t.id}
                onClick={() => setSelectedTherapistId(t.id)}
                className={`px-4 min-h-[48px] text-xs font-bold rounded-xl transition-all flex-shrink-0 cursor-pointer ${
                  selectedTherapistId === t.id 
                    ? 'bg-[#0089CB] text-white shadow-sm' 
                    : 'bg-surface-dim text-ink border border-border/50'
                }`}
              >
                {t.nama}
              </button>
            ))}
          </div>

          {/* 2. Timeline Jam Kerja Vertikal */}
          <div className="bg-surface border border-border rounded-2xl shadow-md p-4 space-y-3 max-h-[600px] overflow-y-auto">
            {hours.map((hour) => {
              const matchedApps = dynamicAppointments.filter(app => {
                const matchesTime = app.timeSlot === hour;
                const matchesTherapist = selectedTherapistId === 'ALL' || app.therapistId === selectedTherapistId;
                return matchesTime && matchesTherapist;
              });

              return (
                <div key={hour} className="flex gap-4 items-start py-2.5 border-b border-border last:border-0">
                  <span className="w-12 text-xs font-mono font-bold text-ink pt-1">{hour}</span>
                  <div className="flex-1 space-y-2">
                    {matchedApps.map(app => {
                      const catStyle = getPastelColor(app.category);
                      const statusBadge = getAppointmentStatusBadge(app.status, app.isPaid);
                      return (
                        <div 
                          key={app.id}
                          onClick={() => setSelectedAppIdForAction(app.id)}
                          className={`p-3.5 rounded-xl border-l-[3px] border ${catStyle.border} ${catStyle.borderLeft} ${catStyle.bg} cursor-pointer hover:shadow-sm ${statusBadge?.isCancelled ? 'opacity-60' : ''}`}
                        >
                          <div className="flex justify-between items-center gap-2">
                            <span className={`text-xs font-bold text-ink ${statusBadge?.isCancelled ? 'line-through' : ''}`}>{app.treatmentName}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {statusBadge && (
                                <span className={`text-[8px] font-bold uppercase px-1.5 py-0.5 rounded border ${statusBadge.badgeClass}`}>
                                  {statusBadge.label}
                                </span>
                              )}
                              <span className="text-[9px] font-bold text-ink-muted font-mono uppercase">{app.therapistName}</span>
                            </div>
                          </div>
                          <p className="text-[11px] font-bold text-ink-muted mt-1 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#0089CB]"></span>
                            {app.customerName}
                          </p>
                        </div>
                      );
                    })}
                    {!matchedApps.some((app) => app.status !== 'Cancelled') && (() => {
                      const [hh, mm] = hour.split(':').map(Number);
                      const isHourPast = isSelectedDayPast || (selectedDateKey === todayDateKey && hh * 60 + mm < nowWibMins);
                      if (isHourPast) {
                        return matchedApps.length === 0 ? (
                          <div className="w-full min-h-[48px] py-2.5 border border-dashed border-border/60 rounded-xl flex items-center justify-center text-xs font-medium text-ink-muted opacity-60">
                            {isSelectedDayPast ? 'Tanggal sudah lewat' : `Jam ${hour} sudah lewat`}
                          </div>
                        ) : null;
                      }
                      return (
                        <button 
                          type="button"
                          onClick={() =>
                            openBookingDrawer({
                              dateKey: selectedDateKey,
                              timeSlot: hour,
                              therapistId: selectedTherapistId !== 'ALL' ? selectedTherapistId : (activeTherapists[0]?.id || '')
                            })
                          }
                          className="w-full min-h-[48px] py-2.5 border border-dashed border-border hover:border-[#0089CB] rounded-xl flex items-center justify-center text-xs font-semibold text-ink-muted hover:text-brand-text transition-all cursor-pointer"
                        >
                          + Tambah Slot {hour}
                        </button>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-2xl shadow-premium-md overflow-x-auto">
          <div className="min-w-[680px]">
            {/* Matrix Header (X-Axis Resources) */}
            <div className="grid border-b border-border bg-surface-dim/20"
              style={{ gridTemplateColumns: `80px repeat(${activeTherapists.length}, minmax(150px, 1fr))` }}>
              <div className="p-4 text-right text-[10px] font-bold text-ink-muted border-r border-border/50 flex items-end justify-end font-mono">
                WIB +07
              </div>
              {activeTherapists.map((therapist) => (
                <div key={therapist.id} className="p-4 text-center border-r border-border/40 last:border-r-0">
                  <span className="text-xs font-bold text-ink block leading-tight">{getTherapistDisplayName(therapist)}</span>
                  <span className="inline-block text-[9px] font-bold text-brand-text mt-1.5 uppercase tracking-wider bg-surface-dim px-2 py-0.5 rounded-md border border-border/40">
                    Kapster Aktif
                  </span>
                </div>
              ))}
            </div>

            <div
              className="grid relative bg-surface"
              style={{
                gridTemplateColumns: `80px repeat(${activeTherapists.length}, minmax(150px, 1fr))`,
                minHeight: `${hours.length * SLOT_HEIGHT_PX}px`
              }}
            >
            <div className="absolute inset-0 pointer-events-none flex flex-col z-0">
              {hours.map((_, i) => (
                <div key={i} className="border-b border-border/20 w-full last:border-b-0" style={{ height: `${SLOT_HEIGHT_PX}px` }} />
              ))}
            </div>

            <div className="relative z-10 border-r border-border/50 bg-surface-dim/5">
              {hours.map((hour) => (
                <div
                  key={hour}
                  className="pr-3 pt-2 text-right text-ink/75 font-bold text-xs font-mono"
                  style={{ height: `${SLOT_HEIGHT_PX}px` }}
                >
                  {hour}
                </div>
              ))}
            </div>

            {activeTherapists.map((therapist, laneIndex) => {
              const isLastLane = laneIndex === activeTherapists.length - 1;
              const laneApps = dynamicAppointments.filter(app => app.therapistId === therapist.id);
              const activeSlots = new Set(
                laneApps.filter(app => app.status !== 'Cancelled').map(app => app.timeSlot)
              );
              const visibleLaneApps = laneApps
                .filter(app => app.status !== 'Cancelled' || !activeSlots.has(app.timeSlot))
                .sort((a, b) => (a.status === 'Cancelled' ? 0 : 1) - (b.status === 'Cancelled' ? 0 : 1));

              return (
                <div key={therapist.id} className={`relative z-10 ${isLastLane ? '' : 'border-r border-border/30'} p-2 min-h-full`}>
                  {visibleLaneApps.map(app => {
                      const catStyle = getPastelColor(app.category);
                      const statusBadge = getAppointmentStatusBadge(app.status, app.isPaid);
                      return (
                        <div 
                          key={app.id}
                          onClick={() => {
                            if (app.isConflict) {
                              setActiveTooltip(activeTooltip === app.id ? null : app.id);
                            } else {
                              setSelectedAppIdForAction(app.id);
                            }
                          }}
                          style={{ top: `${app.top}px`, minHeight: `${app.height}px` }}
                          className={`absolute left-[8px] right-[8px] px-3 py-2 rounded-xl shadow-premium-sm flex flex-col justify-between gap-1 cursor-pointer transition-all hover:shadow-premium-md hover:scale-[1.01] ${
                            app.isConflict 
                              ? 'bg-danger-soft border-2 border-rose-500 z-30 ring-4 ring-rose-500/20' 
                              : app.isDashed
                              ? 'bg-background/80 border border-dashed border-[#0089CB] opacity-75'
                              : `${catStyle.bg} border ${catStyle.border} border-l-[3px] ${catStyle.borderLeft} ${statusBadge?.isCancelled ? 'z-0 opacity-60' : 'z-20'}`
                          }`}
                        >
                          {app.isConflict && activeTooltip === app.id && (
                            <div className="absolute -top-[64px] left-1/2 -translate-x-1/2 w-[250px] bg-rose-600 text-white rounded-xl shadow-premium-lg p-3 flex items-start gap-2 z-50 animate-pulse pointer-events-none text-left">
                              <AlertTriangle className="w-4 h-4 text-white flex-shrink-0 mt-0.5" />
                              <span className="text-[10px] font-bold leading-snug">Overlap terdeteksi: Kapster {therapist.nama} sudah memiliki jadwal pada jam ini!</span>
                              <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-rose-600 rotate-45"></div>
                            </div>
                          )}
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className={`text-[10px] font-bold block leading-tight uppercase tracking-wider font-mono ${
                                app.isConflict ? 'text-danger-ink' : catStyle.text
                              }`}>
                                {app.timeSlot} {app.isConflict && '[BENTROK]'}
                              </span>
                              {statusBadge && (
                                <span className={`text-[8px] font-bold uppercase px-1.5 py-0.5 rounded border shrink-0 ${statusBadge.badgeClass}`}>
                                  {statusBadge.label}
                                </span>
                              )}
                            </div>
                            <span className={`text-xs font-bold text-ink truncate block leading-snug ${statusBadge?.isCancelled ? 'line-through' : ''}`}>{app.treatmentName}</span>
                          </div>
                          <span className="text-[11px] font-semibold text-ink-body flex items-center gap-1.5 leading-snug min-w-0">
                            <Users className={`w-3.5 h-3.5 shrink-0 ${app.isConflict ? 'text-danger-ink' : 'text-brand-text'}`} />
                            <span className="truncate">{app.customerName}</span>
                          </span>
                        </div>
                      );
                    })}
                </div>
              );
            })}
          </div>
          </div>
        </div>
      )}

      {/* Side Drawer Booking Registration */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div 
            className="absolute inset-0 bg-stone-900/20 backdrop-blur-xs transition-opacity" 
            onClick={() => setIsDrawerOpen(false)}
          />

          <div className="relative w-full md:max-w-[460px] h-full bg-surface shadow-premium-lg flex flex-col border-l border-border z-10 rounded-t-3xl md:rounded-t-none md:rounded-l-3xl overflow-hidden">
            {/* Header */}
            <div className="px-8 py-6 border-b border-border flex justify-between items-center bg-surface-dim/20">
              <h3 className="text-base font-bold text-ink flex items-center gap-2">
                <Calendar className="w-5 h-5 text-brand-text" />
                Reservasi Booking Kapster
              </h3>
              <button 
                onClick={() => setIsDrawerOpen(false)}
                className="text-ink-muted hover:text-ink min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full hover:bg-surface-dim transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleBookingSubmit} className="flex-grow flex flex-col justify-between overflow-hidden">
              <div className="px-8 py-6 overflow-y-auto space-y-5 flex-1 text-xs">
                {/* Check user role */}
                {userRole === 'Terapis' && (
                  <div className="bg-warning-soft border border-warning-border p-3.5 rounded-xl text-warning-ink font-bold mb-2 leading-relaxed">
                    Review Mode: Anda login sebagai Terapis. Database Row Level Security (RLS) hanya mengizinkan pengamatan matrix; Tombol Submit dikunci.
                  </div>
                )}

                {isBookingDatePast && (
                  <div className="bg-danger-soft border border-danger-border p-3.5 rounded-xl text-danger-ink font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Tidak dapat membuat jadwal pada tanggal yang sudah lewat.</span>
                  </div>
                )}

                {conflictDetection.isConflict && (
                  <div className="bg-danger-soft border border-danger-border p-4 rounded-xl text-danger-ink font-bold flex flex-col gap-1.5">
                    <span className="flex items-center gap-1.5 text-danger-ink text-[10px] uppercase tracking-widest font-bold">
                      <AlertTriangle className="w-4 h-4 text-danger-ink" />
                      Tabrakan Overlap Terdeteksi!
                    </span>
                    <p className="text-xs font-semibold leading-relaxed">{conflictDetection.reason}</p>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase text-ink tracking-wider">Tanggal Booking *</label>
                  <input
                    type="date"
                    required
                    min={todayDateKey}
                    value={formData.dateKey}
                    onChange={(e) => setFormData((prev) => ({ ...prev, dateKey: e.target.value }))}
                    className="w-full min-h-[48px] px-4 py-3 bg-surface-dim border border-border rounded-xl text-xs font-mono font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB] shadow-premium-sm transition-all"
                  />
                </div>

                {/* Customer Picker */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase text-ink tracking-wider">Nama Pelanggan / Nomor HP *</label>
                  {customers && customers.length > 0 ? (
                    <select 
                      value={formData.customerId}
                      onChange={(e) => setFormData(prev => ({ ...prev, customerId: e.target.value, customerName: '' }))}
                      className="w-full px-4 py-3 bg-surface-dim border border-border rounded-xl text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB] shadow-premium-sm transition-all"
                    >
                      <option value="">-- Pilih dari Database Pelanggan --</option>
                      {customers.map(c => (
                        <option key={c.id} value={c.id}>{c.name} ({c.phone} - {c.tier})</option>
                      ))}
                    </select>
                  ) : (
                    <input 
                      type="text"
                      placeholder="Masukkan nama pelanggan baru..."
                      value={formData.customerName}
                      onChange={(e) => setFormData(prev => ({ ...prev, customerName: e.target.value, customerId: '' }))}
                      className="w-full px-4 py-3 bg-surface-dim border border-border rounded-xl text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB] shadow-premium-sm transition-all"
                    />
                  )}
                  {formData.customerId === '' && (
                    <div className="pt-1.5">
                      <input 
                        type="text"
                        placeholder="Atau, ketik manual Walk-In Guest..."
                        value={formData.customerName}
                        onChange={(e) => setFormData(prev => ({ ...prev, customerName: e.target.value, customerId: '' }))}
                        className="w-full px-4 py-2.5 bg-surface-dim border border-border/70 rounded-xl text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB] transition-all"
                      />
                    </div>
                  )}
                </div>

                {/* Therapist Picker */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase text-ink tracking-wider">Pilih Kapster *</label>
                  <div className="grid grid-cols-3 gap-2">
                    {activeTherapists.map(t => (
                      <button
                        type="button"
                        key={t.id}
                        onClick={() => setFormData(p => ({ ...p, therapistId: t.id, therapistName: t.nama }))}
                        className={`p-3.5 min-h-[48px] border rounded-xl text-center cursor-pointer transition-all flex flex-col items-center justify-center ${
                          formData.therapistId === t.id 
                            ? 'border-[#0089CB] bg-brand-soft text-ink-accent font-bold ring-1 ring-[#0089CB]/40 shadow-premium-sm' 
                            : 'border-border text-ink hover:bg-surface-dim/20 font-semibold'
                        }`}
                      >
                        <span className="block text-xs leading-none">{t.nama}</span>
                        <span className="text-[9px] opacity-75 font-semibold leading-none block mt-1">Kapster</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Treatment / Service Multi-Picker */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-[10px] font-bold uppercase text-ink tracking-wider">
                      Pilih Layanan (Bisa Lebih dari 1) *
                    </label>
                    {formData.treatmentIds.length > 0 && (
                      <span className="text-[10px] font-mono font-bold text-ink-accent bg-brand-soft border border-border-brand-soft px-2 py-0.5 rounded-md">
                        {formData.treatmentIds.length} dipilih · {selectedBookingSummary.totalDuration || 60} mnt · Rp {selectedBookingSummary.totalPrice.toLocaleString('id-ID')}
                      </span>
                    )}
                  </div>
                  <div className="max-h-[190px] overflow-y-auto space-y-1.5 pr-1">
                    {activeTreatments.map((t) => {
                      const isSelected = formData.treatmentIds.includes(t.id);
                      return (
                        <button
                          type="button"
                          key={t.id}
                          onClick={() => toggleBookingTreatment(t.id)}
                          className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                            isSelected
                              ? 'border-[#0089CB] bg-brand-soft text-ink-accent font-bold'
                              : 'border-border bg-surface-dim text-ink hover:bg-surface-hover font-semibold'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 text-[10px] font-bold ${
                                isSelected
                                  ? 'bg-[#0089CB] border-[#0089CB] text-white'
                                  : 'border-border bg-surface'
                              }`}
                            >
                              {isSelected ? '✓' : ''}
                            </span>
                            <span className="text-xs truncate">{t.nama_layanan}</span>
                          </div>
                          <span className="text-[10px] font-mono text-ink-muted shrink-0">
                            Rp {t.harga_jual.toLocaleString('id-ID')} · {t.duration || 60}m
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Time Slot Picker */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-[10px] font-bold uppercase text-ink tracking-wider">Jam Layanan (Mulai) *</label>
                    <span className="text-[10px] text-ink-muted font-medium">
                      Slot lewat / terisi otomatis dikunci
                    </span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[170px] overflow-y-auto pr-1">
                    {slotEvaluations.map((slot) => {
                      const isUnavailable = slot.status !== 'available';
                      const isSelected = formData.timeSlot === slot.timeSlot;
                      const statusTag =
                        slot.status === 'past'
                          ? 'Lewat'
                          : slot.status === 'booked'
                            ? 'Terisi'
                            : slot.status === 'walkin'
                              ? 'Walk-in'
                              : null;

                      return (
                        <button
                          type="button"
                          key={slot.timeSlot}
                          disabled={isUnavailable}
                          title={slot.reason || `Pilih jam ${slot.timeSlot}`}
                          onClick={() => setFormData(p => ({ ...p, timeSlot: slot.timeSlot }))}
                          className={`min-h-[48px] py-2 px-2 text-xs font-bold border rounded-xl transition-all flex flex-col items-center justify-center leading-tight ${
                            isUnavailable
                              ? 'bg-surface-dim/70 border-border text-ink-muted opacity-55 cursor-not-allowed'
                              : isSelected
                                ? 'bg-[#0089CB] border-[#0089CB] text-white shadow-premium-sm cursor-pointer'
                                : 'bg-surface border-border text-ink hover:bg-surface-dim/20 font-semibold cursor-pointer'
                          }`}
                        >
                          <span className={isUnavailable ? 'line-through font-mono' : 'font-mono'}>
                            {slot.timeSlot}
                          </span>
                          {statusTag && (
                            <span className={`text-[9px] font-bold uppercase mt-0.5 ${
                              slot.status === 'booked' || slot.status === 'walkin'
                                ? 'text-danger-ink'
                                : 'text-ink-muted'
                            }`}>
                              {statusTag}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Notes */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase text-ink tracking-wider">Catatan Alergi / Preferensi Khusus</label>
                  <textarea 
                    name="notes"
                    rows={2.5}
                    value={formData.notes}
                    onChange={(e) => setFormData(p => ({ ...p, notes: e.target.value }))}
                    className="w-full px-4 py-3 bg-surface-dim border border-border rounded-xl text-xs text-ink placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#0089CB]/20 focus:border-[#0089CB] resize-none transition-all shadow-premium-sm"
                    placeholder="Contoh: Sensitif dengan shampoo mint, blow lurus saja..."
                  />
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="px-8 py-6 border-t border-border bg-surface-dim/20 flex justify-end gap-3.5">
                <button 
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  className="px-5 min-h-[48px] rounded-xl font-bold uppercase tracking-wider text-xs text-ink-muted border border-border hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button 
                  type="submit"
                  disabled={isBookingDatePast || conflictDetection.isConflict || !formData.timeSlot || (!formData.customerName && !formData.customerId) || formData.treatmentIds.length === 0 || !formData.therapistId}
                  className={`px-5 min-h-[48px] rounded-xl font-bold uppercase tracking-wider text-xs text-white transition-all cursor-pointer ${
                    isBookingDatePast || conflictDetection.isConflict || !formData.timeSlot || (!formData.customerName && !formData.customerId) || formData.treatmentIds.length === 0 || !formData.therapistId
                      ? 'bg-surface-hover text-ink-muted border border-border cursor-not-allowed opacity-60 shadow-none' 
                      : 'bg-[#0089CB] hover:bg-[#0C3B54] shadow-premium-sm hover:shadow-premium-md'
                  }`}
                >
                  Simpan &amp; Bayar di POS
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedAppIdForAction && (() => {
        const app = allNormalizedAppointments.find(a => a.id === selectedAppIdForAction);
        const rawApp = appointments.find(a => a.id === selectedAppIdForAction);
        if (!app) return null;

        const currentStatus = rawApp?.status || 'Scheduled';

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div 
              className="absolute inset-0 bg-stone-900/35 backdrop-blur-xs transition-opacity" 
              onClick={() => setSelectedAppIdForAction(null)}
            />

            <div className="relative bg-surface text-ink max-w-sm w-full rounded-2xl p-6 shadow-premium-lg border border-border z-10 text-xs space-y-4">
              <div className="flex justify-between items-center border-b border-border pb-3.5">
                <h3 className="text-sm font-bold text-ink flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-brand-text" />
                  Detail Jadwal Reservasi
                </h3>
                <button 
                  onClick={() => setSelectedAppIdForAction(null)}
                  className="text-ink-muted hover:text-ink min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full hover:bg-surface-dim transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3.5 pt-1.5">
                <div className="flex justify-between items-center border-b border-border/50 pb-2.5">
                  <span className="font-bold text-ink-muted text-[9px] uppercase tracking-wider">Pelanggan</span>
                  <span className="font-bold text-ink text-xs">{app.customerName}</span>
                </div>
                <div className="flex justify-between items-center border-b border-border/50 pb-2.5">
                  <span className="font-bold text-ink-muted text-[9px] uppercase tracking-wider">Layanan</span>
                  <span className="font-bold text-ink text-xs">{app.treatmentName}</span>
                </div>
                <div className="flex justify-between items-center border-b border-border/50 pb-2.5">
                  <span className="font-bold text-ink-muted text-[9px] uppercase tracking-wider">Kapster Melayani</span>
                  <span className="font-bold text-ink text-xs">{app.therapistName}</span>
                </div>
                <div className="flex justify-between items-center border-b border-border/50 pb-2.5">
                  <span className="font-bold text-ink-muted text-[9px] uppercase tracking-wider">Jam Booking</span>
                  <span className="font-bold text-ink text-xs font-mono">{app.timeSlot} - {app.duration}m</span>
                </div>
                <div className="flex justify-between items-center border-b border-border/50 pb-2.5">
                  <span className="font-bold text-ink-muted text-[9px] uppercase tracking-wider">Status Sekarang</span>
                  <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md uppercase border ${
                    currentStatus === 'Done' ? 'bg-success-soft text-success-ink border-success-border' :
                    currentStatus === 'Cancelled' ? 'bg-danger-soft text-danger-ink border-danger-border' :
                    'bg-brand-soft text-ink-accent border-border-brand-soft'
                  }`}>
                    {currentStatus === 'Done' ? 'Selesai' : currentStatus === 'Cancelled' ? 'Batal' : 'Terjadwal'}
                  </span>
                </div>
                <div className="flex justify-between items-center border-b border-border/50 pb-2.5">
                  <span className="font-bold text-ink-muted text-[9px] uppercase tracking-wider">Pembayaran</span>
                  <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md uppercase border ${
                    rawApp?.is_paid
                      ? 'bg-success-soft text-success-ink border-success-border'
                      : 'bg-warning-soft text-warning-ink border-warning-border'
                  }`}>
                    {rawApp?.is_paid ? 'Lunas (Bayar di Depan)' : 'Belum Bayar'}
                  </span>
                </div>
                {rawApp?.notes && (
                  <div className="bg-surface-dim/30 border border-border/50 rounded-xl p-3 space-y-1">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-ink-muted">Catatan Khusus:</span>
                    <p className="font-semibold text-ink-body text-xs leading-relaxed italic">"{rawApp.notes}"</p>
                  </div>
                )}
              </div>

              {/* Actions Footer */}
              <div className="pt-3 border-t border-border/60 flex flex-col gap-2">
                {currentStatus !== 'Done' && currentStatus !== 'Cancelled' && (
                  rawApp?.is_paid ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (onCompleteAppointment && rawApp) {
                            onCompleteAppointment(rawApp);
                          }
                          setSelectedAppIdForAction(null);
                        }}
                        className="w-full bg-emerald-600 text-white hover:bg-emerald-700 hover:shadow-premium-sm transition-all font-bold min-h-[48px] rounded-xl text-center cursor-pointer text-xs flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle className="w-4 h-4" />
                        Selesai Cukur
                      </button>
                      <p className="text-[10px] text-ink-muted text-center px-2">
                        Refund/batal melalui Void (PIN Owner).
                      </p>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (onSettleAppointment && rawApp) {
                            onSettleAppointment(rawApp);
                          }
                          setSelectedAppIdForAction(null);
                        }}
                        className="w-full bg-[#0089CB] text-white hover:bg-[#0C3B54] hover:shadow-premium-sm transition-all font-bold min-h-[48px] rounded-xl text-center cursor-pointer text-xs flex items-center justify-center gap-1.5"
                      >
                        <CreditCard className="w-4 h-4" />
                        Bayar Booking di POS
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (onCancelAppointment && rawApp) {
                            onCancelAppointment(rawApp.id);
                          }
                          setSelectedAppIdForAction(null);
                        }}
                        className="w-full bg-surface hover:bg-danger-soft text-danger-ink border border-danger-border transition-colors font-bold min-h-[48px] rounded-xl text-center cursor-pointer text-xs"
                      >
                        Batalkan Reservasi
                      </button>
                    </>
                  )
                )}

                <button
                  type="button"
                  onClick={() => setSelectedAppIdForAction(null)}
                  className="w-full bg-surface hover:bg-surface-dim text-ink-muted border border-border transition-colors font-bold min-h-[48px] rounded-xl text-center cursor-pointer text-xs"
                >
                  Kembali
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
