import React, { useState, useEffect, useMemo, useRef } from 'react';
import { RefreshCw, Banknote, AlertCircle } from 'lucide-react';
import { Appointment, Treatment, CartItem, Customer, Discount, CashShift, OfflineTransaction, Therapist, WalkinQueueEntry, PettyCashExpense } from '../types';
import { safeAddToQueue, saveActiveShift, loadActiveShift, openSecureDB, updateQueuedTransactionCustomer } from '../utils/storageEngine';
import { compressImage } from '../lib/imageCompressor';
import { getFlag } from '../utils/featureFlags';
import { selectShiftSummary, SelectorOnlineTransaction } from '../utils/dashboardSelectors';
import {
  calculateCartSubtotal,
  calculateDiscountAndTotal,
  calculateItemCommission,
  sanitizeCommissionRate,
} from '../utils/posCalculations';
import { buildTransactionHeader, buildTransactionItemRows } from '../utils/transactionPayload';
import { voidTransactionWithOwnerPin } from '../utils/transactionHistory';
import { sanitizeInitialWhatsappPhone } from '../utils/whatsappReceipt';
import {
  evaluatePosCartSchedule,
  formatQueueCode,
  formatWibTime,
  getNextQueueNumber,
  getTodayJakartaDateKey,
  resolveServiceIds,
  selectChairStates,
} from '../utils/walkinQueue';

// Import newly refactored subcomponents
import ProductCatalog from './pos/ProductCatalog';
import CartPanel from './pos/CartPanel';
import CustomerSelector from './pos/CustomerSelector';
import ReceiptModal from './pos/ReceiptModal';
import CloseShiftModal from './CloseShiftModal';

type PaymentMethod = 'Cash' | 'QRIS' | 'Bank Transfer';
type OfflineVerificationMode = 'sender' | 'photo';

interface POSTerminalViewProps {
  treatments: Treatment[];
  onAddTransaction: (
    amount: number,
    updatedCustomersList: Customer[],
    appointmentId?: string,
    appointmentAlreadySynced?: boolean,
    walkinId?: string,
    walkinAlreadySynced?: boolean,
    soldItems?: Array<{ service_id: string; quantity: number }>
  ) => void;
  customers: Customer[];
  isOnline: boolean;
  onRefreshQueues: () => void;
  preFilledCart?: {
    customerId: string;
    customerName?: string;
    treatmentId?: string;
    treatmentIds?: string[];
    appointmentId?: string;
    walkinId?: string;
    therapistId?: string;
  } | null;
  onClearPreFilledCart?: () => void;
  discounts: Discount[];
  currentUser?: {
    id: string;
    email: string;
    nama_lengkap: string;
  };
  isAuthReady: boolean;
  offlineQueue?: any[];
  onlineTransactions?: SelectorOnlineTransaction[];
  pettyCashExpenses?: PettyCashExpense[];
  therapists?: Therapist[];
  appointments?: Appointment[];
  walkinQueue?: WalkinQueueEntry[];
  onAddWalkin?: (entry: WalkinQueueEntry) => Promise<boolean | void> | boolean | void;
  onNavigateToWalkin?: () => void;
  isMobile?: boolean;
}

const MEANINGLESS_INPUTS = ['', '.', '-', 'test', 'xxx', 'asdf', '0', '00', 'n/a'];
function sanitizeCustomerInput(val: string): string | null {
  const trimmed = val.trim().toLowerCase();
  if (MEANINGLESS_INPUTS.includes(trimmed)) return null;
  if (trimmed.length < 2) return null;
  return val.trim();
}

export default function POSTerminalView({
  treatments,
  onAddTransaction,
  customers,
  isOnline,
  onRefreshQueues,
  preFilledCart,
  onClearPreFilledCart,
  discounts,
  currentUser,
  isAuthReady,
  offlineQueue = [],
  onlineTransactions = [],
  pettyCashExpenses = [],
  therapists = [],
  appointments = [],
  walkinQueue = [],
  onAddWalkin,
  onNavigateToWalkin,
  isMobile: _isMobile = false,
}: POSTerminalViewProps) {
  const cleanCashierId = (currentUser?.id && currentUser.id !== 'undefined' && currentUser.id !== 'null' && currentUser.id.trim() !== '')
    ? currentUser.id
    : 'd0000000-0000-0000-0000-000000000001';

  const CHECKOUT_V2_ENABLED = getFlag('CHECKOUT_V2_ENABLED');
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [checkoutCustomerMode, setCheckoutCustomerMode] = useState<'fast' | 'customer'>('fast');
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [customerPhoneInput, setCustomerPhoneInput] = useState('');

  // Checkout V2 Post-Checkout Capture Modal state
  const [isCustomerCaptureOpen, setIsCustomerCaptureOpen] = useState(false);
  const [captureName, setCaptureName] = useState('');
  const [captureWA, setCaptureWA] = useState('');
  const [captureError, setCaptureError] = useState('');
  const [capturedCustomerName, setCapturedCustomerName] = useState('Walk-in Guest');

  // --- Catalog & Cart ---
  const [searchTerm, setSearchTerm] = useState('');

  const readEmergencyCartBackup = (): {
    cart?: CartItem[];
    selectedCustomerId?: string;
    guestNameInput?: string;
    activeAppointmentId?: string;
    activeWalkinId?: string;
  } | null => {
    try {
      const backup = sessionStorage.getItem('fsrms_emergency_cart_backup');
      return backup ? JSON.parse(backup) : null;
    } catch {
      return null;
    }
  };

  const skipBackupRef = useRef(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    if (preFilledCart) return [];
    const parsed = readEmergencyCartBackup();
    return parsed?.cart && parsed.cart.length > 0 ? parsed.cart : [];
  });

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(() => {
    if (preFilledCart) return preFilledCart.customerId;
    const parsed = readEmergencyCartBackup();
    return parsed?.selectedCustomerId || '00000000-0000-0000-0000-000000000000';
  });

  const [guestNameInput, setGuestNameInput] = useState<string>(() => {
    if (preFilledCart) {
      return preFilledCart.customerId === '00000000-0000-0000-0000-000000000000'
        ? preFilledCart.customerName || ''
        : '';
    }
    const parsed = readEmergencyCartBackup();
    return parsed?.guestNameInput || '';
  });

  const [activeAppointmentId, setActiveAppointmentId] = useState<string | undefined>(() => {
    if (preFilledCart) return preFilledCart.appointmentId;
    const parsed = readEmergencyCartBackup();
    return parsed?.activeAppointmentId || undefined;
  });

  const [activeWalkinId, setActiveWalkinId] = useState<string | undefined>(() => {
    if (preFilledCart) return preFilledCart.walkinId;
    const parsed = readEmergencyCartBackup();
    return parsed?.activeWalkinId || undefined;
  });

  useEffect(() => {
    if (skipBackupRef.current) {
      skipBackupRef.current = false;
      sessionStorage.removeItem('fsrms_emergency_cart_backup');
      return;
    }
    if (cart.length > 0) {
      sessionStorage.setItem('fsrms_emergency_cart_backup', JSON.stringify({
        cart,
        selectedCustomerId,
        guestNameInput,
        activeAppointmentId,
        activeWalkinId
      }));
    } else {
      sessionStorage.removeItem('fsrms_emergency_cart_backup');
    }
  }, [cart, selectedCustomerId, guestNameInput, activeAppointmentId, activeWalkinId]);

  // Void Flow States (ID transaksi diturunkan dari lastTransactionMeta)
  const [lastTransactionMeta, setLastTransactionMeta] = useState<{
    id: string;
    paymentMethod: PaymentMethod;
    totalAmount: number;
  } | null>(null);
  const lastTransactionId = lastTransactionMeta?.id ?? null;
  const [voidReason, setVoidReason] = useState('');
  const [voidPin, setVoidPin] = useState('');
  const [voidError, setVoidError] = useState('');
  const [isVoiding, setIsVoiding] = useState(false);
  const [showVoidInput, setShowVoidInput] = useState(false);

  // Pelacakan instan transaksi tunai sesi ini agar expected_cash akurat sebelum refetch selesai
  const [sessionOnlineCashTxs, setSessionOnlineCashTxs] = useState<SelectorOnlineTransaction[]>([]);
  const [sessionVoidedTxIds, setSessionVoidedTxIds] = useState<string[]>([]);

  const resetShiftSessionState = () => {
    setSessionOnlineCashTxs([]);
    setSessionVoidedTxIds([]);
  };

  // --- Shift / Cash Harian ---
  const [activeShift, setActiveShift] = useState<CashShift | null>(null);
  const [isShiftLoading, setIsShiftLoading] = useState(true);

  const [startingCashInput, setStartingCashInput] = useState('');
  const [operatorNameInput, setOperatorNameInput] = useState('');
  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);

  // Restore activeShift from IndexedDB
  useEffect(() => {
    const restoreShiftFromIDB = async () => {
      try {
        const restored = await loadActiveShift();
        if (restored) {
          setActiveShift(restored as CashShift);
        }
      } catch (err) {
        console.error('[ActiveShift] Failed to restore shift:', err);
      } finally {
        setIsShiftLoading(false);
      }
    };
    restoreShiftFromIDB();
  }, []);

  // Auto-fill operator name
  useEffect(() => {
    const name = currentUser?.nama_lengkap;
    if (name) {
      setOperatorNameInput((prev) => prev === '' ? name : prev);
    }
  }, [currentUser]);

  // Sync Shift state
  const fetchCashShifts = async () => {
    if (!isOnline || !activeShift?.id) return;
    try {
      const { supabase } = await import('../lib/supabaseClient');
      const { data, error } = await supabase
        .from('cash_shifts')
        .select('*')
        .eq('id', activeShift.id)
        .maybeSingle();

      if (error) throw error;
      if (data) {
        setActiveShift(data as CashShift);
        await saveActiveShift(data);
      }
    } catch (err) {
      console.error('Failed to verify shift on server:', err);
    }
  };

  useEffect(() => {
    if (!isAuthReady) return;
    fetchCashShifts();
  }, [isAuthReady, activeShift?.id, isOnline]);

  const parsedStartingCash = Number(startingCashInput.trim());
  const isStartingCashValid = startingCashInput.trim() !== '' && Number.isFinite(parsedStartingCash) && parsedStartingCash >= 0;
  const isOperatorNameValid = operatorNameInput.trim().length >= 3;
  const isOpenShiftReady = isStartingCashValid && isOperatorNameValid && !!isAuthReady;

  const effectiveOnlineTransactions = useMemo(() => {
    const voidedSet = new Set(sessionVoidedTxIds);
    const filteredOnline = onlineTransactions.filter((tx) => !voidedSet.has(tx.id));
    const filteredSession = sessionOnlineCashTxs.filter((tx) => !voidedSet.has(tx.id));
    return [...filteredOnline, ...filteredSession];
  }, [onlineTransactions, sessionOnlineCashTxs, sessionVoidedTxIds]);

  // Satu sumber kebenaran hitung kas shift, identik dengan DashboardView
  const currentShiftSummary = useMemo(
    () => selectShiftSummary(activeShift, effectiveOnlineTransactions, offlineQueue, pettyCashExpenses),
    [activeShift, effectiveOnlineTransactions, offlineQueue, pettyCashExpenses]
  );

  const persistExpectedCash = async (nextExpectedCash: number) => {
    if (!activeShift?.id) return;
    const roundedExpected = Math.max(0, Math.round(nextExpectedCash));
    const updatedShift: CashShift = {
      ...activeShift,
      expected_cash: roundedExpected,
    };
    setActiveShift(updatedShift);
    await saveActiveShift(updatedShift);

    if (isOnline) {
      try {
        const { supabase } = await import('../lib/supabaseClient');
        await supabase
          .from('cash_shifts')
          .update({ expected_cash: roundedExpected })
          .eq('id', activeShift.id);
      } catch (err) {
        console.error('Failed to sync shift expected_cash on server:', err);
      }
    }
  };

  const handleOpenShift = async () => {
    if (!isOpenShiftReady) return;
    const shiftId = crypto.randomUUID();
    const operatorName = operatorNameInput.trim();
    const safeStartingCash = Math.max(0, Math.round(parsedStartingCash));

    const newShiftData: CashShift = {
      id: shiftId,
      cashier_id: cleanCashierId,
      operator_name: operatorName,
      starting_cash: safeStartingCash,
      expected_cash: safeStartingCash,
      status: 'Open',
      start_time: new Date().toISOString(),
    };

    resetShiftSessionState();
    setActiveShift(newShiftData);
    await saveActiveShift(newShiftData);

    const payload = {
      id: shiftId,
      cashier_id: cleanCashierId,
      operator_name: operatorName,
      starting_cash: newShiftData.starting_cash,
      expected_cash: newShiftData.expected_cash,
      status: 'Open',
      start_time: newShiftData.start_time
    };

    if (isOnline) {
      try {
        const { supabase } = await import('../lib/supabaseClient');
        const { error } = await supabase.from('cash_shifts').insert(payload);
        if (error) throw error;
      } catch (err: any) {
        console.error('Failed to open shift on server, queuing offline:', err);
        await safeAddToQueue({ type: 'CREATE_CASH_SHIFT', payload });
        onRefreshQueues();
      }
    } else {
      await safeAddToQueue({ type: 'CREATE_CASH_SHIFT', payload });
      onRefreshQueues();
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('shift-updated'));
    }
  };

  const activeBarbers = useMemo(
    () => therapists.filter((t) => t.is_active),
    [therapists]
  );

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const todayKey = getTodayJakartaDateKey(new Date(nowMs));

  const treatmentMap = useMemo(
    () => new Map(treatments.map((t) => [t.id, t])),
    [treatments]
  );

  const chairStates = useMemo(
    () =>
      selectChairStates(therapists, walkinQueue, todayKey, {
        appointments,
        treatmentMap,
        nowMs,
      }),
    [therapists, walkinQueue, todayKey, appointments, treatmentMap, nowMs]
  );

  const linkedScheduleLabel = useMemo(() => {
    if (activeAppointmentId) {
      const app = appointments.find((a) => a.id === activeAppointmentId);
      if (app) return `Booking ${app.startTime}–${app.endTime} · ${app.patientName}`;
    }
    if (activeWalkinId) {
      const entry = walkinQueue.find((w) => w.id === activeWalkinId);
      if (entry) {
        const startStr = formatWibTime(entry.started_at || entry.created_at);
        return `Antrean ${formatQueueCode(entry.queue_number)} · ${entry.customer_name}${startStr ? ` (Mulai ${startStr})` : ''}`;
      }
    }
    return null;
  }, [activeAppointmentId, activeWalkinId, appointments, walkinQueue]);

  // Auto-fill draft transaction from appointment or walk-in queue (mendukung multi-layanan)
  useEffect(() => {
    if (!preFilledCart) return;
    const requestedIds = resolveServiceIds(preFilledCart.treatmentId, preFilledCart.treatmentIds);
    if (requestedIds.length > 0 && treatments.length === 0) return;

    const matchedBarber = preFilledCart.therapistId
      ? therapists.find((t) => t.id === preFilledCart.therapistId)
      : undefined;
    const matchedItems: CartItem[] = requestedIds
      .map((id) => treatmentMap.get(id))
      .filter((t): t is Treatment => Boolean(t))
      .map((treatment) => ({
        treatment,
        quantity: 1,
        therapist_id: matchedBarber?.id || preFilledCart.therapistId || null,
        therapist_name: matchedBarber?.nama || null,
      }));

    if (matchedItems.length > 0) {
      setCart(matchedItems);
    }
    setSelectedCustomerId(preFilledCart.customerId);
    setGuestNameInput(
      preFilledCart.customerId === '00000000-0000-0000-0000-000000000000'
        ? preFilledCart.customerName || ''
        : ''
    );
    setActiveAppointmentId(preFilledCart.appointmentId);
    setActiveWalkinId(preFilledCart.walkinId);
    if (onClearPreFilledCart) {
      onClearPreFilledCart();
    }
  }, [preFilledCart, treatments.length, treatmentMap, therapists]);

  // Payment State
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [offlineVerificationMode, setOfflineVerificationMode] = useState<OfflineVerificationMode>('sender');
  const [senderName, setSenderName] = useState('');

  // Image upload compression
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressedImageMeta, setCompressedImageMeta] = useState<{
    originalSizeKB: number;
    sizeKB: number;
    base64: string;
  } | null>(null);

  const [isCheckoutSuccessOpen, setIsCheckoutSuccessOpen] = useState(false);
  const [shouldRedirectToWalkin, setShouldRedirectToWalkin] = useState(false);

  const fallbackCustomer: Customer = {
    id: '00000000-0000-0000-0000-000000000000',
    name: 'Walk-in Customer/Guest',
    phone: '000000000000',
    totalVisits: 0,
    joinDate: '',
    tier: 'Silver'
  };

  const activeCustomer = useMemo(() => {
    if (CHECKOUT_V2_ENABLED) {
      if (checkoutCustomerMode === 'fast') {
        return {
          id: '00000000-0000-0000-0000-000000000000',
          name: 'Tamu/Guest',
          phone: '',
          totalVisits: 0,
          joinDate: '',
          tier: 'Silver' as const
        };
      } else {
        const sanitizedPhone = sanitizeCustomerInput(customerPhoneInput);
        const matched = sanitizedPhone ? customers.find((c) => c.phone === sanitizedPhone) : null;
        if (matched) return matched;

        const sanitizedName = sanitizeCustomerInput(customerNameInput);
        return {
          id: '00000000-0000-0000-0000-000000000000',
          name: sanitizedName || 'Tamu/Guest',
          phone: sanitizedPhone || '',
          totalVisits: 0,
          joinDate: '',
          tier: 'Silver' as const
        };
      }
    }
    const matchedCustomer = customers.find((c) => c.id === selectedCustomerId) || customers[0] || fallbackCustomer;
    if (
      selectedCustomerId === '00000000-0000-0000-0000-000000000000' &&
      guestNameInput.trim().length > 0
    ) {
      return { ...matchedCustomer, name: guestNameInput.trim() };
    }
    return matchedCustomer;
  }, [CHECKOUT_V2_ENABLED, checkoutCustomerMode, customerPhoneInput, customerNameInput, customers, selectedCustomerId, guestNameInput, fallbackCustomer]);

  const requiresOfflineVerification = !isOnline && paymentMethod !== 'Cash';

  const isOfflineVerificationSatisfied = useMemo(() => {
    if (!requiresOfflineVerification) return true;
    if (offlineVerificationMode === 'sender') return senderName.trim().length > 0;
    if (offlineVerificationMode === 'photo') return compressedImageMeta !== null;
    return false;
  }, [requiresOfflineVerification, offlineVerificationMode, senderName, compressedImageMeta]);

  const hasPendingClose = useMemo(() => {
    return Array.isArray(offlineQueue) && offlineQueue.some(item => item.type === 'CLOSE_CASH_SHIFT');
  }, [offlineQueue]);

  const posScheduleEval = useMemo(
    () =>
      evaluatePosCartSchedule({
        cart,
        chairStates,
        treatmentMap,
        activeAppointmentId,
        activeWalkinId,
        nowMs,
      }),
    [cart, chairStates, treatmentMap, activeAppointmentId, activeWalkinId, nowMs]
  );

  const isCheckoutDisabled =
    cart.length === 0 ||
    !isOfflineVerificationSatisfied ||
    hasPendingClose ||
    posScheduleEval.hasConflict;

  // Cart operations
  const addToCart = (treatment: Treatment) => {
    if (!treatment.availableOffline) return;
    const isProduct = treatment.item_type === 'product';
    const maxStock = isProduct ? Math.max(0, treatment.stock_qty ?? 0) : Infinity;
    if (isProduct && maxStock <= 0) return;

    setCart((prev) => {
      const existing = prev.find((item) => item.treatment.id === treatment.id);
      if (existing) {
        if (existing.quantity >= maxStock) return prev;
        return prev.map((item) =>
          item.treatment.id === treatment.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { treatment, quantity: 1 }];
    });
  };

  const removeFromCart = (treatmentId: string) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.treatment.id === treatmentId);
      const next = existing && existing.quantity > 1
        ? prev.map((item) =>
            item.treatment.id === treatmentId ? { ...item, quantity: item.quantity - 1 } : item
          )
        : prev.filter((item) => item.treatment.id !== treatmentId);
      if (next.length === 0) {
        setActiveAppointmentId(undefined);
        setActiveWalkinId(undefined);
        setGuestNameInput('');
      }
      return next;
    });
  };

  const buildNewWalkinEntry = (isPaid: boolean): WalkinQueueEntry => {
    const serviceIds = Array.from(new Set(cart.map((item) => item.treatment.id)));
    const chosenBarberId = cart.find((item) => item.therapist_id)?.therapist_id || null;
    const chosenChair = chosenBarberId
      ? chairStates.find((c) => c.therapist.id === chosenBarberId)
      : undefined;
    const canSeatImmediately = Boolean(chosenBarberId && chosenChair?.status === 'Available');
    const nextQueueNum = getNextQueueNumber(walkinQueue, todayKey);
    const nowIso = new Date().toISOString();

    const isWalkinGuest = selectedCustomerId === '00000000-0000-0000-0000-000000000000';
    const customerName = isWalkinGuest
      ? guestNameInput.trim() || `Walk-in ${formatQueueCode(nextQueueNum)}`
      : activeCustomer.name;

    return {
      id: crypto.randomUUID(),
      queue_date: todayKey,
      queue_number: nextQueueNum,
      customer_id: isWalkinGuest ? null : selectedCustomerId,
      customer_name: customerName,
      service_id: serviceIds[0] || null,
      service_ids: serviceIds,
      preferred_therapist_id: chosenBarberId,
      assigned_therapist_id: canSeatImmediately ? chosenBarberId : null,
      status: canSeatImmediately ? 'In Chair' : 'Waiting',
      is_paid: isPaid,
      notes: null,
      started_at: canSeatImmediately ? nowIso : null,
      completed_at: null,
      created_at: nowIso,
    };
  };

  const resetCartState = () => {
    skipBackupRef.current = true;
    sessionStorage.removeItem('fsrms_emergency_cart_backup');
    setCart([]);
    setGuestNameInput('');
    setSelectedCustomerId('00000000-0000-0000-0000-000000000000');
    setActiveAppointmentId(undefined);
    setActiveWalkinId(undefined);
    setSenderName('');
    setCompressedImageMeta(null);
  };

  const handleStartWalkinFromPos = async () => {
    if (
      !onAddWalkin ||
      cart.length === 0 ||
      posScheduleEval.hasConflict ||
      hasPendingClose ||
      activeAppointmentId ||
      activeWalkinId
    ) {
      return;
    }

    const newEntry = buildNewWalkinEntry(false);
    resetCartState();
    setIsMobileCartOpen(false);
    await onAddWalkin(newEntry);
    onNavigateToWalkin?.();
  };

  const assignBarberToCartItem = (treatmentId: string, therapistId: string) => {
    const barber = activeBarbers.find((b) => b.id === therapistId);
    setCart((prev) =>
      prev.map((item) =>
        item.treatment.id === treatmentId
          ? {
              ...item,
              therapist_id: barber ? barber.id : null,
              therapist_name: barber ? barber.nama : null,
            }
          : item
      )
    );
  };

  const subtotal = useMemo(() => calculateCartSubtotal(cart), [cart]);

  const activeDiscount = useMemo(() => {
    if (!activeCustomer.discount_id) return null;
    return discounts.find(d => d.id === activeCustomer.discount_id) || null;
  }, [activeCustomer, discounts]);

  const { discountAmount, grandTotal } = useMemo(
    () => calculateDiscountAndTotal(subtotal, activeDiscount),
    [subtotal, activeDiscount]
  );

  const filteredTreatments = useMemo(
    () =>
      treatments.filter(
        (t) =>
          t.nama_layanan.toLowerCase().includes(searchTerm.toLowerCase()) ||
          t.kategori.toLowerCase().includes(searchTerm.toLowerCase())
      ),
    [treatments, searchTerm]
  );

  const triggerFileSelect = () => fileInputRef.current?.click();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsCompressing(true);
    try {
      const result = await compressImage(file);
      setCompressedImageMeta({
        originalSizeKB: result.originalSizeKB,
        sizeKB: result.sizeKB,
        base64: result.base64,
      });
    } catch (err) {
      console.error('Compression failed:', err);
    } finally {
      setIsCompressing(false);
    }
  };

  const handleCheckout = async () => {
    if (posScheduleEval.hasConflict) return;
    const txId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const sessionId = crypto.randomUUID();

    const barberMap = new Map(therapists.map((b) => [b.id, b]));
    const cartItems = cart.map((item) => {
      const barber = item.therapist_id ? barberMap.get(item.therapist_id) : undefined;
      const commissionRate = barber ? sanitizeCommissionRate(barber.commission_rate) : 0;
      const commissionAmount = barber
        ? calculateItemCommission(item.treatment.harga_jual, item.quantity, commissionRate)
        : 0;
      return {
        service_id: item.treatment.id,
        nama_layanan: item.treatment.nama_layanan,
        harga_jual: item.treatment.harga_jual,
        quantity: item.quantity,
        therapist_id: item.therapist_id || null,
        therapist_name: item.therapist_name || barber?.nama || null,
        commission_rate: commissionRate,
        commission_amount: commissionAmount,
      };
    });

    // Walk-in baru yang langsung bayar di depan (saat kapster dipilih) tetap menahan kursi sampai konfirmasi Selesai Cukur
    const hasChosenBarber = cart.some((item) => Boolean(item.therapist_id));
    const isNewPrepaidWalkin = !activeAppointmentId && !activeWalkinId && hasChosenBarber && Boolean(onAddWalkin);
    let createdPrepaidWalkin: WalkinQueueEntry | null = null;
    let prepaidWalkinSyncedDirectly = true;
    if (isNewPrepaidWalkin) {
      createdPrepaidWalkin = buildNewWalkinEntry(true);
      const syncResult = await onAddWalkin!(createdPrepaidWalkin);
      prepaidWalkinSyncedDirectly = syncResult !== false;
      if (selectedCustomerId === '00000000-0000-0000-0000-000000000000' && !guestNameInput.trim()) {
        setGuestNameInput(createdPrepaidWalkin.customer_name);
      }
      setShouldRedirectToWalkin(true);
    } else {
      setShouldRedirectToWalkin(false);
    }

    const finalCustomerId = CHECKOUT_V2_ENABLED ? null : selectedCustomerId;
    const finalCustomerName = CHECKOUT_V2_ENABLED
      ? null
      : (createdPrepaidWalkin?.customer_name || activeCustomer.name);
    const finalCustomerPhone = CHECKOUT_V2_ENABLED
      ? null
      : (sanitizeInitialWhatsappPhone(activeCustomer.phone) || null);

    const tx: OfflineTransaction = {
      id: txId,
      session_id: sessionId,
      customer_id: finalCustomerId,
      customer_name: finalCustomerName,
      customer_phone: finalCustomerPhone,
      processed_by: cleanCashierId,
      operator_name: activeShift?.operator_name || undefined,
      appointment_id: activeAppointmentId,
      walkin_id: activeWalkinId || createdPrepaidWalkin?.id || null,
      discount_id: activeCustomer.discount_id || undefined,
      discount_amount: discountAmount,
      payment_method: paymentMethod,
      offline_sender: requiresOfflineVerification && offlineVerificationMode === 'sender' ? senderName.trim() : undefined,
      offline_media: requiresOfflineVerification && offlineVerificationMode === 'photo' && compressedImageMeta ? compressedImageMeta.base64 : undefined,
      status: 'Done',
      total_amount: grandTotal,
      shift_id: activeShift?.id || null,
      created_at: nowIso,
      cart: cartItems,
      items: cartItems.map(item => ({
        service_id: item.service_id,
        price_at_sale: item.harga_jual,
        quantity: item.quantity,
        therapist_id: item.therapist_id,
        commission_rate: item.commission_rate,
        commission_amount: item.commission_amount,
      }))
    };

    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('fsrms_last_tx_debug', JSON.stringify(tx));
    }

    let updatedCusts = [...customers];
    let syncedOnline = false;
    let appointmentSyncedOnline = false;
    let walkinSyncedOnline = false;

    if (isOnline && prepaidWalkinSyncedDirectly) {
      try {
        const { supabase } = await import('../lib/supabaseClient');
        let txHeader = buildTransactionHeader(tx, { status: 'Draft' });
        let { error: txErr } = await supabase
          .from('transactions')
          .insert(txHeader);

        // Jika gagal FK walkin_id (23503), ulangi tanpa walkin_id agar transaksi & potong stok tetap tersimpan
        if (txErr && txHeader.walkin_id && (txErr.code === '23503' || String(txErr.message).includes('transactions_walkin_id_fkey'))) {
          tx.walkin_id = null;
          txHeader = buildTransactionHeader(tx, { status: 'Draft' });
          const retryRes = await supabase.from('transactions').insert(txHeader);
          txErr = retryRes.error;
        }

        if (txErr) throw txErr;

        const { error: itemsErr } = await supabase
          .from('transaction_items')
          .insert(buildTransactionItemRows(tx.id, tx.items));
        if (itemsErr) throw itemsErr;

        const { error: statusErr } = await supabase
          .from('transactions')
          .update({
            status: 'Done',
            synchronized_at: new Date().toISOString()
          })
          .eq('id', tx.id);
        if (statusErr) throw statusErr;

        syncedOnline = true;

        if (tx.appointment_id) {
          const { data: appData, error: appErr } = await supabase
            .from('appointments')
            .update({ is_paid: true })
            .eq('id', tx.appointment_id)
            .select('id');
          if (!appErr && Array.isArray(appData) && appData.length > 0) {
            appointmentSyncedOnline = true;
          } else {
            console.warn('Direct appointment is_paid update returned 0 rows or error:', appErr);
          }
        }

        if (activeWalkinId) {
          const { data: walkinData, error: walkinErr } = await supabase
            .from('walkin_queue')
            .update({ status: 'Done', is_paid: true, completed_at: new Date().toISOString() })
            .eq('id', activeWalkinId)
            .select('id');
          if (!walkinErr && Array.isArray(walkinData) && walkinData.length > 0) {
            walkinSyncedOnline = true;
          } else {
            console.warn('Direct walkin Done update returned 0 rows or error:', walkinErr);
          }
        }

        if (finalCustomerId) {
          updatedCusts = updatedCusts.map((c) => {
            if (c.id === finalCustomerId) {
              const visits = c.totalVisits + 1;
              const currentOmset = (c.totalOmset || 0) + grandTotal;
              let nextTier: 'Silver' | 'Gold' | 'Platinum' = 'Silver';
              if (currentOmset >= 5000000 && visits >= 25) nextTier = 'Platinum';
              else if (currentOmset >= 2000000 && visits >= 10) nextTier = 'Gold';
              else nextTier = 'Silver';
              return { ...c, totalVisits: visits, totalOmset: currentOmset, tier: nextTier };
            }
            return c;
          });
        }

      } catch (err) {
        console.error('Online checkout failed, queuing offline:', err);
        await safeAddToQueue({ type: 'CREATE_TRANSACTION', payload: tx });
      }
    } else {
      await safeAddToQueue({ type: 'CREATE_TRANSACTION', payload: tx });
    }

    if (paymentMethod === 'Cash' && activeShift) {
      if (syncedOnline) {
        setSessionOnlineCashTxs((prev) => [
          ...prev,
          {
            id: tx.id,
            total_amount: tx.total_amount,
            payment_method: 'Cash',
            shift_id: tx.shift_id,
            created_at: tx.created_at,
          },
        ]);
      }
      await persistExpectedCash(currentShiftSummary.expectedCash + grandTotal);
    }

    // Satu sinyal revalidasi setelah transaksi dan expected_cash tersimpan konsisten
    if (syncedOnline) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('global-sync-complete'));
      }
    } else {
      onRefreshQueues();
    }

    onAddTransaction(
      grandTotal,
      updatedCusts,
      activeAppointmentId,
      appointmentSyncedOnline,
      activeWalkinId,
      walkinSyncedOnline,
      cartItems.map((i) => ({ service_id: i.service_id, quantity: i.quantity }))
    );
    setLastTransactionMeta({
      id: tx.id,
      paymentMethod,
      totalAmount: grandTotal,
    });
    if (CHECKOUT_V2_ENABLED) {
      setCapturedCustomerName('Walk-in Guest');
      setCaptureName('');
      setCaptureWA('');
      setCaptureError('');
      setIsCustomerCaptureOpen(true);
    } else {
      setIsCheckoutSuccessOpen(true);
    }
  };

  const handleSkipCapture = () => {
    setIsCustomerCaptureOpen(false);
    setIsCheckoutSuccessOpen(true);
  };

  const handleSaveCapture = async () => {
    setCaptureError('');
    const sanitizedName = sanitizeCustomerInput(captureName);
    const sanitizedWA = sanitizeCustomerInput(captureWA);
    const nameVal = sanitizedName || '';
    const waVal = sanitizedWA ? sanitizedWA.trim().replace(/\D/g, '') : '';

    if (!nameVal && !waVal) {
      handleSkipCapture();
      return;
    }

    if (sanitizedWA && !/^08\d{8,12}$/.test(waVal)) {
      setCaptureError('Format WhatsApp tidak valid (Gunakan format 08xxxxxxxxxx, 10-14 digit).');
      return;
    }

    try {
      let finalCustId: string | null = null;
      let finalCustName: string = '';
      let finalCustPhone: string | null = null;

      if (waVal) {
        const matched = customers.find((c) => c.phone.replace(/\D/g, '') === waVal);
        if (matched) {
          finalCustId = matched.id;
          finalCustName = matched.name;
          finalCustPhone = matched.phone;
        }
      }

      if (!finalCustId) {
        finalCustId = crypto.randomUUID();
        finalCustPhone = waVal || null;
        finalCustName = nameVal || 'WhatsApp Customer';
        const isPartial = !waVal;

        const newCustomer: Customer = {
          id: finalCustId,
          name: finalCustName,
          phone: finalCustPhone || '',
          totalVisits: 1,
          totalOmset: grandTotal,
          tier: 'Silver' as const,
          customer_type: isPartial ? 'PARTIAL' : 'STANDARD'
        };

        const db = await openSecureDB();
        const cacheTx = db.transaction('LOCAL_CUSTOMER_CACHE', 'readwrite');
        await cacheTx.objectStore('LOCAL_CUSTOMER_CACHE').put(newCustomer);
        await cacheTx.done;

        await safeAddToQueue({ type: 'CREATE_CUSTOMER', payload: newCustomer });
        window.dispatchEvent(new CustomEvent('customer-created'));
      }

      if (lastTransactionId) {
        await updateQueuedTransactionCustomer(lastTransactionId, finalCustId, finalCustName, finalCustPhone);

        if (typeof sessionStorage !== 'undefined') {
          const debugTxStr = sessionStorage.getItem('fsrms_last_tx_debug');
          if (debugTxStr) {
            const debugTx = JSON.parse(debugTxStr);
            if (debugTx.id === lastTransactionId) {
              debugTx.customer_id = finalCustId;
              debugTx.customer_name = finalCustName;
              debugTx.customer_phone = finalCustPhone;
              sessionStorage.setItem('fsrms_last_tx_debug', JSON.stringify(debugTx));
            }
          }
        }

        if (isOnline) {
          const { supabase } = await import('../lib/supabaseClient');
          await supabase
            .from('transactions')
            .update({
              customer_id: finalCustId,
              customer_name: finalCustName,
              customer_phone: finalCustPhone
            })
            .eq('id', lastTransactionId);
        }
      }

      setCapturedCustomerName(finalCustName);
      setIsCustomerCaptureOpen(false);
      setIsCheckoutSuccessOpen(true);

      if (isOnline) {
        window.dispatchEvent(new CustomEvent('global-sync-complete'));
      }
    } catch (err: any) {
      setCaptureError(err.message || 'Terjadi kesalahan saat menyimpan data pelanggan.');
    }
  };

  const handleSaveCashReceived = async (cashReceived: number) => {
    if (!lastTransactionId || !isOnline) return;
    try {
      const { supabase } = await import('../lib/supabaseClient');
      const { error } = await supabase
        .from('transactions')
        .update({ cash_received: Math.max(0, Math.round(cashReceived)) })
        .eq('id', lastTransactionId);
      if (error) {
        console.warn('Failed to save cash_received:', error);
        return;
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('global-sync-complete'));
      }
    } catch (err) {
      console.warn('Error saving cash_received:', err);
    }
  };

  const handleSaveCustomerPhone = async (phone: string) => {
    const cleanPhone = phone.trim();
    if (!lastTransactionId || !isOnline || !cleanPhone) return;
    try {
      const { supabase } = await import('../lib/supabaseClient');
      const { error } = await supabase
        .from('transactions')
        .update({ customer_phone: cleanPhone })
        .eq('id', lastTransactionId);
      if (error) {
        console.warn('Failed to save customer_phone:', error);
        return;
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('global-sync-complete'));
      }
    } catch (err) {
      console.warn('Error saving customer_phone:', err);
    }
  };

  const handleCloseReceipt = () => {
    const goToWalkin = shouldRedirectToWalkin;
    setIsCheckoutSuccessOpen(false);
    setShouldRedirectToWalkin(false);
    resetCartState();
    setLastTransactionMeta(null);
    setVoidReason('');
    setVoidPin('');
    setVoidError('');
    setShowVoidInput(false);
    if (goToWalkin) {
      onNavigateToWalkin?.();
    }
  };

  const handleVoidTransaction = async () => {
    if (!lastTransactionId || !voidReason.trim()) return;
    setIsVoiding(true);
    setVoidError('');
    try {
      await voidTransactionWithOwnerPin({
        transactionId: lastTransactionId,
        reason: voidReason,
        pin: voidPin,
        isOnline,
        syncActiveShiftCash: false,
      });

      setSessionVoidedTxIds((prev) => [...prev, lastTransactionId]);
      setSessionOnlineCashTxs((prev) => prev.filter((item) => item.id !== lastTransactionId));

      if (lastTransactionMeta?.paymentMethod === 'Cash' && activeShift) {
        const nextExpected = Math.max(
          activeShift.starting_cash,
          currentShiftSummary.expectedCash - lastTransactionMeta.totalAmount
        );
        await persistExpectedCash(nextExpected);
      }

      setShouldRedirectToWalkin(false);
      handleCloseReceipt();
    } catch (err: any) {
      setVoidError(err?.message || 'Gagal melakukan void transaksi.');
    } finally {
      setIsVoiding(false);
    }
  };

  // Loading state
  if (isShiftLoading) {
    return (
      <div className="flex-1 flex items-center justify-center h-full bg-background">
        <div className="flex flex-col items-center gap-3 text-brand-text">
          <RefreshCw className="w-7 h-7 animate-spin text-brand-text" />
          <p className="text-xs font-bold text-ink-accent">Memuat sesi shift...</p>
        </div>
      </div>
    );
  }

  // Shift Gatekeeper
  if (!activeShift) {
    return (
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto max-w-[1280px] mx-auto w-full font-sans bg-background">
        <div className="max-w-md w-full bg-surface p-6 sm:p-8 rounded-3xl shadow-[0_16px_48px_rgba(15,23,42,0.08)] border border-border text-center space-y-5 my-auto">
          <div className="w-16 h-16 bg-[#0089CB] rounded-2xl flex items-center justify-center mx-auto text-white mb-2 shadow-[0_8px_24px_rgba(15,23,42,0.14)]">
            <Banknote className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-ink-accent">Buka Shift Kasir</h2>
            <p className="text-xs text-ink-muted font-medium leading-relaxed mt-2">
              Deklarasikan identitas kasir bertugas dan saldo kas awal laci sebelum melayani transaksi penjualan.
            </p>
          </div>

          {/* Cashier Name Input */}
          <div className="space-y-2 text-left">
            <label className="text-[10px] font-bold uppercase tracking-wider text-ink-body">
              Nama Lengkap Kasir/Operator <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="operator-name-input"
              value={operatorNameInput}
              onChange={(e) => setOperatorNameInput(e.target.value)}
              placeholder="Masukkan nama operator..."
              className={`w-full min-h-[48px] bg-surface-dim border rounded-xl py-3.5 px-4 text-xs font-semibold text-ink focus:outline-none focus:border-[#0089CB] focus:ring-2 focus:ring-[rgba(0,137,203,0.12)] transition-all ${
                operatorNameInput.length > 0 && !isOperatorNameValid
                  ? 'border-red-400'
                  : 'border-border'
              }`}
            />
            {operatorNameInput.length > 0 && !isOperatorNameValid && (
              <p className="text-[10px] text-red-500 font-semibold flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> Nama minimal 3 karakter.
              </p>
            )}
          </div>

          {/* Saldo Awal Kas Input */}
          <div className="space-y-2 text-left">
            <label className="text-[10px] font-bold uppercase tracking-wider text-ink-body">Saldo Awal Kas Laci</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-brand-text">Rp</span>
              <input
                type="number"
                min={0}
                id="starting-cash-input"
                value={startingCashInput}
                onChange={(e) => setStartingCashInput(e.target.value)}
                placeholder="0"
                className="w-full min-h-[48px] bg-surface-dim border border-border rounded-xl py-3.5 pl-10 pr-4 text-xs font-mono text-ink focus:outline-none focus:border-[#0089CB] focus:ring-2 focus:ring-[rgba(0,137,203,0.12)] transition-all"
              />
            </div>
          </div>

          <button
            onClick={handleOpenShift}
            disabled={!isOpenShiftReady}
            id="open-shift-btn"
            className="w-full min-h-[48px] bg-[#0089CB] text-white font-bold uppercase tracking-wider text-xs py-3.5 rounded-full hover:bg-[#006396] shadow-[0_4px_20px_rgba(15,23,42,0.14)] hover:shadow-[0_6px_28px_rgba(15,23,42,0.14)] hover:-translate-y-0.5 active:translate-y-0 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none disabled:hover:translate-y-0 cursor-pointer"
          >
            Buka Shift &amp; Jualan
          </button>

          {!isOpenShiftReady && (
            <p className="text-[9px] text-red-500 font-bold uppercase tracking-wider -mt-3">
              {!isOperatorNameValid ? 'Lengkapi nama operator kasir.' : 'Saldo laci wajib dideklarasikan.'}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col min-[600px]:flex-row gap-3 sm:gap-4 lg:gap-6 max-w-[1280px] mx-auto w-full overflow-hidden bg-background font-sans relative" id="pos-terminal-view">
      
      {/* Print stylesheet */}
      <style dangerouslySetInnerHTML={{
        __html: `
        @media print {
          body * {
            visibility: hidden !important;
            background: none !important;
            box-shadow: none !important;
          }
          #thermal-receipt-area,
          #thermal-receipt-area * {
            visibility: visible !important;
          }
          #thermal-receipt-area {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 58mm !important;
            max-height: none !important;
            overflow: visible !important;
            padding: 2mm !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
            background: white !important;
            font-family: Georgia, serif !important;
          }
          #thermal-receipt-area * {
            color: black !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          #thermal-receipt-area .font-mono,
          #thermal-receipt-area .font-mono * {
            font-family: 'Courier New', Courier, monospace !important;
          }
          @page {
            size: 58mm auto;
            margin: 0;
          }
        }
      `}} />

      {/* Hidden File Upload Capturer */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*"
        capture="environment"
        className="hidden"
      />

      {/* LEFT COLUMN: Product / Service Catalog */}
      <div className="flex-1 min-w-0 min-h-0 overflow-y-auto pr-1 pb-20 min-[600px]:pb-2">
        <ProductCatalog
          filteredTreatments={filteredTreatments}
          cart={cart}
          addToCart={addToCart}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          onOpenCloseShift={() => setIsCloseShiftModalOpen(true)}
        />
      </div>

      {(() => {
        const sharedCartPanelProps = {
          cart,
          removeFromCart,
          barbers: activeBarbers,
          chairStates,
          scheduleEvaluation: posScheduleEval,
          activeAppointmentId,
          activeWalkinId,
          nowMs,
          linkedScheduleLabel,
          onSelectBarber: assignBarberToCartItem,
          subtotal,
          discountAmount,
          activeDiscount,
          grandTotal,
          activeCustomer,
          selectedCustomerId,
          setSelectedCustomerId,
          guestNameInput,
          setGuestNameInput,
          customers,
          CHECKOUT_V2_ENABLED,
          isCheckoutDisabled,
          hasPendingClose,
          requiresOfflineVerification,
          offlineVerificationMode,
          setOfflineVerificationMode,
          senderName,
          setSenderName,
          compressedImageMeta,
          isCompressing,
          triggerFileSelect,
          onStartWalkin: onAddWalkin ? handleStartWalkinFromPos : undefined,
          paymentMethod,
          setPaymentMethod,
          isOnline,
        };

        return (
          <>
            {/* RIGHT COLUMN: Cart Panel */}
            <div className="hidden min-[600px]:flex min-[600px]:flex-col w-[276px] md:w-[316px] lg:w-[336px] xl:w-[380px] flex-shrink-0 h-full min-h-0">
              <CartPanel {...sharedCartPanelProps} handleCheckout={handleCheckout} />
            </div>

            {/* Mobile (< 600px) Cart Bottom Sheet Drawer */}
            {isMobileCartOpen && (
              <div className="min-[600px]:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/40 backdrop-blur-xs animate-fade-in">
                <div className="absolute inset-0" onClick={() => setIsMobileCartOpen(false)} />
                <div className="relative bg-surface rounded-t-3xl shadow-2xl flex flex-col h-[88dvh] pb-[env(safe-area-inset-bottom)] z-50 w-full">
                  <div className="px-6 py-4 border-b border-border flex justify-between items-center flex-shrink-0 bg-surface-dim rounded-t-3xl">
                    <div>
                      <h3 className="text-sm font-bold text-ink uppercase tracking-wider">Keranjang Belanja</h3>
                      <span className="text-[10px] text-ink-muted">Total: {cart.length} item layanan</span>
                    </div>
                    <button 
                      onClick={() => setIsMobileCartOpen(false)} 
                      className="min-w-[48px] min-h-[48px] text-ink-muted hover:text-ink font-bold bg-surface border border-border rounded-full flex items-center justify-center shadow-sm cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-hidden p-4">
                    <CartPanel
                      {...sharedCartPanelProps}
                      handleCheckout={async () => {
                        await handleCheckout();
                        setIsMobileCartOpen(false);
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </>
        );
      })()}

      {/* Floating Action Button (FAB) Keranjang di Mobile (< 600px) */}
      {cart.length > 0 && !isMobileCartOpen && (
        <button 
          onClick={() => setIsMobileCartOpen(true)}
          className="min-[600px]:hidden fixed bottom-[calc(76px+env(safe-area-inset-bottom))] right-4 z-40 min-h-[48px] bg-gradient-to-r from-[#0089CB] to-[#006396] text-white font-extrabold py-3.5 px-6 rounded-full flex items-center gap-2 shadow-2xl hover:scale-105 active:scale-95 transition-all text-xs uppercase tracking-wider cursor-pointer"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-surface opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-surface"></span>
          </span>
          <span>Tinjau Keranjang ({cart.length})</span>
          <span className="font-mono bg-surface/20 px-2 py-0.5 rounded-md">Rp {(grandTotal / 1000).toFixed(0)}K</span>
        </button>
      )}

      {/* Receipt success & thermal printer preview Modal */}
      <ReceiptModal
        isOpen={isCheckoutSuccessOpen}
        onClose={handleCloseReceipt}
        transactionId={lastTransactionId}
        activeShift={activeShift}
        capturedCustomerName={capturedCustomerName}
        activeCustomer={activeCustomer}
        CHECKOUT_V2_ENABLED={CHECKOUT_V2_ENABLED}
        paymentMethod={paymentMethod}
        isOnline={isOnline}
        offlineVerificationMode={offlineVerificationMode}
        senderName={senderName}
        cart={cart}
        subtotal={subtotal}
        discountAmount={discountAmount}
        activeDiscount={activeDiscount}
        grandTotal={grandTotal}
        onSaveCashReceived={handleSaveCashReceived}
        onSaveCustomerPhone={handleSaveCustomerPhone}
        showVoidInput={showVoidInput}
        setShowVoidInput={(show) => {
          setShowVoidInput(show);
          if (!show) setVoidError('');
        }}
        voidReason={voidReason}
        setVoidReason={setVoidReason}
        voidPin={voidPin}
        setVoidPin={setVoidPin}
        voidError={voidError}
        handleVoidTransaction={handleVoidTransaction}
        isVoiding={isVoiding}
      />

      {/* Customer Post-Checkout Capture link (V2) */}
      <CustomerSelector
        isOpen={isCustomerCaptureOpen}
        onClose={handleSkipCapture}
        captureName={captureName}
        setCaptureName={setCaptureName}
        captureWA={captureWA}
        setCaptureWA={setCaptureWA}
        captureError={captureError}
        handleSkipCapture={handleSkipCapture}
        handleSaveCapture={handleSaveCapture}
      />

      {/* Close Shift Confirmation overlay (komponen bersama dengan Dashboard) */}
      <CloseShiftModal
        isOpen={isCloseShiftModalOpen}
        onClose={() => setIsCloseShiftModalOpen(false)}
        shiftSummary={currentShiftSummary}
        isOnline={isOnline}
        canSubmit={isAuthReady}
        onRefreshQueues={onRefreshQueues}
        onClosed={() => {
          setActiveShift(null);
          resetShiftSessionState();
          setOperatorNameInput('');
        }}
      />
    </div>
  );
}