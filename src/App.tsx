import { useState, useEffect, useMemo } from 'react';
import { 
  CloudOff, 
  RefreshCw, 
  Bell, 
  User, 
  Info, 
  HelpCircle,
  Database,
  Trash2,
  Lock,
  ChevronRight,
  Sparkles,
  Wifi,
  Sliders,
  AlertCircle,
  CheckCircle,
  Users,
  ShoppingBag,
  Calendar,
  Armchair,
  Receipt,
  Wallet,
  FileSpreadsheet,
  Menu,
  PanelLeft,
  LayoutDashboard,
  Bookmark,
  LogOut,
  Settings,
  Download,
  Smartphone,
  Sun,
  Moon
} from 'lucide-react';

import Sidebar, { SidebarDisplayMode } from './components/Sidebar';
import goatLogo from './assets/goat-logo.jpeg';
import POSTerminalView from './components/POSTerminalView';
import LoginView from './components/LoginView';
import UpdateNotificationBanner from './components/UpdateNotificationBanner';

import { lazy, Suspense } from 'react';
import { DashboardSkeleton, CustomerDBSkeleton } from './components/Skeletons';

const DashboardView = lazy(() => import('./components/DashboardView'));
const CustomerDBView = lazy(() => import('./components/CustomerDBView'));
const ServiceCatalogView = lazy(() => import('./components/ServiceCatalogView'));
const AppointmentsView = lazy(() => import('./components/AppointmentsView'));
const WalkinQueueView = lazy(() => import('./components/WalkinQueueView'));
const TodayTransactionsView = lazy(() => import('./components/TodayTransactionsView'));
const TipsAndPettyCashView = lazy(() => import('./components/TipsAndPettyCashView'));
const ReportsAndShiftsView = lazy(() => import('./components/ReportsAndShiftsView'));
const OwnerPinSettingsCard = lazy(() => import('./components/OwnerPinSettingsCard'));
const UserManagementView = lazy(() => import('./components/UserManagementView'));
const QueueInspector = lazy(() => import('./components/QueueInspector'));

import { useAuth } from './hooks/useAuth';
import { useTheme } from './hooks/useTheme';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDashboardData } from './hooks/useDashboardData';
import {
  selectRevenue,
  selectTransactionCount,
  selectYesterdayRevenue,
  selectYesterdayTransactionCount,
  selectGuestRatio,
  selectSyncStatus,
  selectTopServices,
  selectAverageTicketSize,
  selectPaymentMethodSplits,
  selectMembershipTierCounts,
  selectShiftSummary,
  selectBookingStatistics,
  selectSystemDiagnostics,
  selectHybridRevenueSeries,
  HybridRevenueResult
} from './utils/dashboardSelectors';

import { Treatment, Customer, Appointment, Discount, SystemUser, Therapist, WalkinQueueEntry, BarberTip, PettyCashExpense, PettyCashCategory, TipPaymentMethod } from './types';
import {
  createBarberTipOnSupabase,
  createPettyCashExpenseOnSupabase,
  deleteBarberTipOnSupabase,
  deletePettyCashExpenseOnSupabase,
  fetchTodayLedgerFromSupabase,
} from './utils/cashLedger';
import {
  buildTherapistPayload,
  buildTherapistUpdatePayload,
  buildWalkinPayload,
  buildWalkinUpdatePayload,
  buildServicePayload,
  buildServiceUpdatePayload
} from './utils/transactionPayload';
import {
  checkWalkinChairConflict,
  getTodayJakartaDateKey,
  resolveServiceIds,
  selectChairStates,
} from './utils/walkinQueue';
import { getQueueCount, safeAddToQueue, getOfflineSalesAggregate, bootstrapPublicCredentials, openSecureDB, saveActiveShift } from './utils/storageEngine';
import { runCustomerIdRecovery, hasInvalidCustomerIds } from './utils/recoveryMigration';
import { runIntegrityCheck } from './utils/integrityChecker';
import { runAllAnomalyChecks, startOfflineTracking } from './utils/anomalyDetector';

// Strict Transformer: Mencegah undefined/null dari tabel services DB ke UI
const mapServiceToTreatment = (service: any): Treatment => ({
  id: service?.id || '',
  nama_layanan: service?.nama_layanan || 'Unknown Service',
  kategori: service?.kategori || 'Uncategorized',
  item_type: service?.item_type === 'product' ? 'product' : 'service',
  stock_qty: service?.stock_qty === null || service?.stock_qty === undefined ? null : Number(service.stock_qty),
  low_stock_threshold: Number(service?.low_stock_threshold ?? 5),
  harga_jual: Number(service?.harga_jual) || 0,
  duration: Number(service?.duration_minutes) || 60,
  description: service?.description || '',
  availableOffline: Boolean(service?.available_offline ?? true),
  is_active: Boolean(service?.is_active ?? true),
  icon: service?.kategori?.toLowerCase().includes('hair') ? 'content_cut' :
        service?.kategori?.toLowerCase().includes('reflexology') ? 'spa' : 'face'
});

const getAsiaJakartaStartOfDay = () => {
  const formatter = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });
  const parts = formatter.formatToParts(new Date());
  const m = parts.find(p => p.type === 'month')!.value;
  const d = parts.find(p => p.type === 'day')!.value;
  const y = parts.find(p => p.type === 'year')!.value;
  return `${y}-${m}-${d}T00:00:00+07:00`;
};

const getAsiaJakartaYesterdayStart = (todayStartStr: string) => {
  const todayDate = new Date(todayStartStr);
  const yesterdayDate = new Date(todayDate.getTime() - 24 * 60 * 60 * 1000);
  const formatter = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });
  const parts = formatter.formatToParts(yesterdayDate);
  const m = parts.find(p => p.type === 'month')!.value;
  const d = parts.find(p => p.type === 'day')!.value;
  const y = parts.find(p => p.type === 'year')!.value;
  return `${y}-${m}-${d}T00:00:00+07:00`;
};



export default function App() {
  // Connectivity Detection: Gunakan navigator.onLine + browser events.
  // Ping HTTP ke /rest/v1/ dihapus karena menyebabkan 'Fetch failed' akibat
  // CORS/HEAD blocking. navigator.onLine adalah Web API standar tanpa
  // network request tambahan dan tidak memblokir catalog fetch.
  const checkActualConnectivity = (): boolean => navigator.onLine;

  const { isLoggedIn, isCheckingAuth, currentUser: authUser, handleLogin, handleLogout: authLogout } = useAuth(checkActualConnectivity);
  const { isDark, toggleTheme } = useTheme();
  const { isInstallable, installed, showIOSPrompt, installApp } = usePWAInstall();
  const queryClient = useQueryClient();
  const [currentTab, setCurrentTab] = useState('pos');
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const [sidebarExpandOverride, setSidebarExpandOverride] = useState<boolean | null>(null);
  const [isSidebarDrawerOpen, setIsSidebarDrawerOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  // Klasifikasi layar:
  // - desktop: >= 1280px (default penuh, toggle geser konten ke ikon tipis)
  // - tablet-landscape: 768..1279px & mendatar (default ikon tipis, toggle geser konten ke penuh)
  // - tablet-portrait / mobile: menu samping disembunyikan (toggle buka drawer overlay)
  const isDesktop = viewport.width >= 1280;
  const isTabletLandscape =
    !isDesktop && viewport.width >= 768 && viewport.width >= viewport.height;
  const layoutBand = isDesktop ? 'desktop' : isTabletLandscape ? 'tablet-landscape' : 'compact';

  useEffect(() => {
    setSidebarExpandOverride(null);
    if (layoutBand !== 'compact') {
      setIsSidebarDrawerOpen(false);
    }
  }, [layoutBand]);

  const isInlineSidebarExpanded = sidebarExpandOverride ?? isDesktop;
  const sidebarMode: SidebarDisplayMode =
    layoutBand === 'compact'
      ? 'hidden'
      : isInlineSidebarExpanded
        ? 'expanded'
        : 'rail';
  const showBottomNav = sidebarMode === 'hidden';

  const handleToggleSidebar = () => {
    if (layoutBand !== 'compact') {
      setSidebarExpandOverride(!isInlineSidebarExpanded);
    } else {
      setIsSidebarDrawerOpen((prev) => !prev);
    }
  };

  const mainMarginClass =
    sidebarMode === 'expanded'
      ? 'ml-[252px]'
      : sidebarMode === 'rail'
        ? 'ml-[76px]'
        : 'ml-0 pb-[calc(68px+env(safe-area-inset-bottom))]';
  // Derived quarantinedCount from useDashboardData hook

  // =========================================================================
  // currentUser: derivasi dinamis dari Supabase Auth session (authUser)
  // Nama kasir pada struk thermal, header, dan sidebar kini ditarik otomatis
  // dari user_metadata yang terdaftar di Supabase Dashboard.
  // =========================================================================
  const currentUser: SystemUser = authUser ? {
    id: authUser.id,
    email: authUser.email || '',
    username: authUser.username || authUser.user_metadata?.username || '',
    nama_lengkap: authUser.user_metadata?.nama_lengkap
      || authUser.user_metadata?.full_name
      || authUser.email
      || 'Kasir',
    role: (authUser.user_metadata?.role as SystemUser['role']) || 'Kasir/Front Desk',
    is_active: true,
    created_at: authUser.created_at
  } : {
    id: '',
    email: '',
    username: '',
    nama_lengkap: '',
    role: 'Kasir/Front Desk',
    is_active: false
  };

  // userRole derivasi dari currentUser.role — tidak lagi hardcoded / dropdown manual
  const userRole = currentUser.role as 'Owner/Manager' | 'Kasir/Front Desk' | 'Terapis';
  const [activeReceiptUrl, setActiveReceiptUrl] = useState<string | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [softAlert, setSoftAlert] = useState<any | null>(null);
  const [hardFailure, setHardFailure] = useState<any | null>(null);
  const [syncEngineState, setSyncEngineState] = useState<{ frozen: boolean; reason?: string } | null>(null);

  const handleViewReceipt = async (mediaPath: string) => {
    if (!mediaPath) return;
    if (mediaPath.startsWith('data:image')) {
      setActiveReceiptUrl(mediaPath);
      setIsReceiptModalOpen(true);
      return;
    }

    try {
      const { supabase } = await import('./lib/supabaseClient');
      const { data, error } = await supabase.storage
        .from('transaction-receipts')
        .createSignedUrl(mediaPath, 1800); // 30 minutes signed URL

      if (error) throw error;
      if (data?.signedUrl) {
        setActiveReceiptUrl(data.signedUrl);
        setIsReceiptModalOpen(true);
      }
    } catch (err) {
      console.error("Failed to generate signed URL for receipt:", err);
      // Fallback: if error or offline, try directly
      setActiveReceiptUrl(mediaPath);
      setIsReceiptModalOpen(true);
    }
  };

  const [notificationsCount, setNotificationsCount] = useState(1);
  const [notifications, setNotifications] = useState<string[]>([
    'Selamat datang kembali di Goat Barber - Dashboard Siap Digunakan.'
  ]);

  // Network connection state reading from native browser API
  const [isOnline, setIsOnline] = useState(typeof window !== 'undefined' ? navigator.onLine : true);
  const { offlineQueue, quarantinedCount: hookQuarantinedCount, activeShift, systemSnapshot, clockDrift, integrityReport, onlineSalesData, refetch: refetchDashboard } = useDashboardData(isOnline, userRole, isLoggedIn);
  const pendingSyncCount = offlineQueue.length;
  const quarantinedCount = hookQuarantinedCount;
  const syncStatus = selectSyncStatus(isOnline, pendingSyncCount, quarantinedCount);
  const [offlineTxs, setOfflineTxs] = useState<any[]>([]);
  const [offlineCusts, setOfflineCusts] = useState<Customer[]>([]);

  const [posDraft, setPosDraft] = useState<{
    customerId: string;
    customerName?: string;
    treatmentId?: string;
    treatmentIds?: string[];
    appointmentId?: string;
    walkinId?: string;
    therapistId?: string;
  } | null>(null);

  // Decoupled states using IndexedDB caches
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [walkinQueue, setWalkinQueue] = useState<WalkinQueueEntry[]>([]);
  const [therapists, setTherapists] = useState<Therapist[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [barberTips, setBarberTips] = useState<BarberTip[]>([]);
  const [pettyCashExpenses, setPettyCashExpenses] = useState<PettyCashExpense[]>([]);
  const [isLoadingLedger, setIsLoadingLedger] = useState(false);

  const treatments: Treatment[] = useMemo(() => services.map(mapServiceToTreatment), [services]);

  const runIntegrityAndAnomalyChecks = async () => {
    try {
      const { supabase } = await import('./lib/supabaseClient');
      await runIntegrityCheck(supabase, { runDbChecks: isOnline, silent: false });
      await runAllAnomalyChecks(supabase, null);
    } catch (err) {
      console.error('[App] Error running integrity/anomaly checks:', err);
    }
  };

  useEffect(() => {
    const handleSoftAlert = (e: any) => {
      setSoftAlert(e.detail);
    };
    const handleHardFailure = (e: any) => {
      setHardFailure(e.detail);
    };
    const handleSyncEngineFrozen = (e: any) => {
      setSyncEngineState({ frozen: true, reason: e.detail?.reason });
    };

    window.addEventListener('fsrms-soft-alert' as any, handleSoftAlert);
    window.addEventListener('fsrms-hard-failure' as any, handleHardFailure);
    window.addEventListener('sync-engine-frozen' as any, handleSyncEngineFrozen);

    return () => {
      window.removeEventListener('fsrms-soft-alert' as any, handleSoftAlert);
      window.removeEventListener('fsrms-hard-failure' as any, handleHardFailure);
      window.removeEventListener('sync-engine-frozen' as any, handleSyncEngineFrozen);
    };
  }, []);

  useEffect(() => {
    let monitorId: any = null;
    if (!isOnline) {
      monitorId = startOfflineTracking();
    }
    return () => {
      if (monitorId) clearInterval(monitorId);
    };
  }, [isOnline]);

  const fetchServices = async () => {
    try {
      const db = await openSecureDB();
      if (isOnline) {
        const { supabase } = await import('./lib/supabaseClient');
        const { data, error } = await supabase
          .from('services')
          .select('*')
          .eq('is_active', true);
        if (error) throw error;
        if (data) {
          // Clear and save to IndexedDB cache
          const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');
          const store = tx.objectStore('LOCAL_SERVICE_CACHE');
          await store.clear();
          for (const svc of data) {
            await store.put(svc);
          }
          await tx.done;
          
          setServices(data);
          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch services from Supabase, loading from IndexedDB:", err);
    }

    try {
      const db = await openSecureDB();
      const allCached = await db.getAll('LOCAL_SERVICE_CACHE');
      if (allCached && allCached.length > 0) {
        setServices(allCached);
      }
    } catch (err) {
      console.error("Failed to load offline services from IndexedDB:", err);
    }
  };

  const fetchCustomers = async () => {
    try {
      const db = await openSecureDB();
      if (isOnline) {
        const { supabase } = await import('./lib/supabaseClient');
        const { data, error } = await supabase
          .from('customers')
          .select('*');
        if (error) throw error;
        if (data) {
          const mappedFromSupabase: Customer[] = data.map((c: any) => ({
            id: c.id,
            name: c.nama_lengkap,
            phone: c.nomor_telepon,
            discount_id: c.discount_id || undefined,
            totalVisits: Number(c.total_kunjungan) || 0,
            totalOmset: Number(c.total_omset) || 0,
            joinDate: c.created_at ? new Date(c.created_at).toLocaleDateString('id-ID', { month: 'short', year: 'numeric' }) : 'Unknown',
            tier: c.membership_tier || 'Silver',
            email: c.email || undefined,
            notes: c.catatan_khusus || undefined
          }));

          // FIX: Merge strategy — read existing local cache first, keep local-only customers
          // (those pending sync and not yet in Supabase), then overwrite with fresh Supabase data.
          const localTx = db.transaction('LOCAL_CUSTOMER_CACHE', 'readonly');
          const existingLocal: Customer[] = await localTx.objectStore('LOCAL_CUSTOMER_CACHE').getAll();
          
          const supabaseIds = new Set(mappedFromSupabase.map(c => c.id));
          const pendingLocalOnly = existingLocal.filter(c => !supabaseIds.has(c.id));
          const merged = [...mappedFromSupabase, ...pendingLocalOnly];

          // Write merged result back to cache
          const writeTx = db.transaction('LOCAL_CUSTOMER_CACHE', 'readwrite');
          const store = writeTx.objectStore('LOCAL_CUSTOMER_CACHE');
          await store.clear();
          for (const cust of merged) {
            await store.put(cust);
          }
          await writeTx.done;

          setCustomers(merged);
          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch customers from Supabase, loading from IndexedDB:", err);
    }

    try {
      const db = await openSecureDB();
      const allCached = await db.getAll('LOCAL_CUSTOMER_CACHE');
      if (allCached && allCached.length > 0) {
        setCustomers(allCached);
      }
    } catch (err) {
      console.error("Failed to load offline customers from IndexedDB:", err);
    }
  };



  const fetchAppointments = async () => {
    try {
      const db = await openSecureDB();
      if (isOnline) {
        const { supabase } = await import('./lib/supabaseClient');
        const { data, error } = await supabase
          .from('appointments')
          .select(`
            *,
            customers ( nama_lengkap ),
            therapists ( nama ),
            services:service_id ( id, nama_layanan, harga_jual, duration_minutes )
          `);
        if (error) throw error;
        if (data) {
          const mappedApps: Appointment[] = data.map((a: any) => {
            const startTs = new Date(a.appointment_ts);
            const startTime = startTs.toLocaleTimeString('id-ID', {
              timeZone: 'Asia/Jakarta',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false
            }).replace(/\./g, ':');
            
            const serviceData = Array.isArray(a.services) ? a.services[0] : a.services;
            const serviceIds = resolveServiceIds(serviceData?.id || a.service_id, a.service_ids);
            const duration = serviceData?.duration_minutes || 60;
            const endTs = new Date(startTs.getTime() + duration * 60 * 1000);
            const endTime = endTs.toLocaleTimeString('id-ID', {
              timeZone: 'Asia/Jakarta',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false
            }).replace(/\./g, ':');

            const therapistData = Array.isArray(a.therapists) ? a.therapists[0] : a.therapists;
            const customerData = Array.isArray(a.customers) ? a.customers[0] : a.customers;

            return {
              id: a.id,
              customer_id: a.customer_id,
              therapist_id: a.therapist_id,
              therapistName: therapistData?.nama || 'Unknown',
              service_id: serviceIds[0] || '00000000-0000-0000-0000-000000000000',
              service_ids: serviceIds,
              patientName: customerData?.nama_lengkap || 'Walk-In Guest',
              startTime,
              endTime,
              label: serviceData?.nama_layanan || 'Layanan Barber',
              status: a.status || 'Scheduled',
              is_paid: Boolean(a.is_paid),
              appointment_ts: a.appointment_ts
            };
          });

          // Save to IndexedDB
          const tx = db.transaction('LOCAL_APPOINTMENT_CACHE', 'readwrite');
          const store = tx.objectStore('LOCAL_APPOINTMENT_CACHE');
          await store.clear();
          for (const app of mappedApps) {
            await store.put(app);
          }
          await tx.done;

          setAppointments(mappedApps);
          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch appointments from Supabase, loading from IndexedDB:", err);
    }

    try {
      const db = await openSecureDB();
      const allCached = await db.getAll('LOCAL_APPOINTMENT_CACHE');
      if (allCached && allCached.length > 0) {
        setAppointments(allCached);
      }
    } catch (err) {
      console.error("Failed to load offline appointments from IndexedDB:", err);
    }
  };

  const fetchWalkinQueue = async () => {
    const todayKey = getTodayJakartaDateKey();
    try {
      const db = await openSecureDB();
      if (isOnline) {
        const { supabase } = await import('./lib/supabaseClient');
        const { data, error } = await supabase
          .from('walkin_queue')
          .select('*')
          .eq('queue_date', todayKey)
          .order('queue_number', { ascending: true });
        if (error) throw error;
        if (data) {
          const [existingLocal, queuedMutations] = await Promise.all([
            db.getAll('LOCAL_WALKIN_CACHE').catch(() => [] as WalkinQueueEntry[]),
            db.getAll('OFFLINE_MUTATION_QUEUE').catch(() => [] as any[])
          ]);
          const pendingIds = new Set(
            queuedMutations
              .filter((m: any) => m.type === 'CREATE_WALKIN')
              .map((m: any) => m.id)
          );
          const remoteIds = new Set(data.map((item: any) => item.id));
          const pendingLocalOnly = existingLocal.filter(
            (item: WalkinQueueEntry) =>
              item.queue_date === todayKey && !remoteIds.has(item.id) && pendingIds.has(item.id)
          );
          const merged: WalkinQueueEntry[] = [...(data as WalkinQueueEntry[]), ...pendingLocalOnly];

          const tx = db.transaction('LOCAL_WALKIN_CACHE', 'readwrite');
          const store = tx.objectStore('LOCAL_WALKIN_CACHE');
          await store.clear();
          for (const item of merged) {
            await store.put(item);
          }
          await tx.done;

          setWalkinQueue(merged);
          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch walk-in queue from Supabase, loading from IndexedDB:", err);
    }

    try {
      const db = await openSecureDB();
      const allCached = await db.getAll('LOCAL_WALKIN_CACHE');
      if (allCached && allCached.length > 0) {
        setWalkinQueue(allCached.filter((item: WalkinQueueEntry) => item.queue_date === todayKey));
      }
    } catch (err) {
      console.error("Failed to load offline walk-in queue from IndexedDB:", err);
    }
  };

  const fetchTherapists = async () => {
    try {
      const db = await openSecureDB();
      if (isOnline) {
        const { supabase } = await import('./lib/supabaseClient');
        const { data, error } = await supabase
          .from('therapists')
          .select('*')
          .order('created_at', { ascending: true });
        if (error) throw error;
        if (data) {
          // Pertahankan kapster lokal yang masih antre sinkronisasi agar tidak hilang saat refresh
          const [existingLocal, queuedMutations] = await Promise.all([
            db.getAll('LOCAL_THERAPIST_CACHE').catch(() => [] as Therapist[]),
            db.getAll('OFFLINE_MUTATION_QUEUE').catch(() => [] as any[])
          ]);
          const pendingIds = new Set(
            queuedMutations
              .filter((m: any) => m.type === 'CREATE_THERAPIST')
              .map((m: any) => m.id)
          );
          const remoteIds = new Set(data.map((t: any) => t.id));
          const pendingLocalOnly = existingLocal.filter(
            (t: Therapist) => !remoteIds.has(t.id) && pendingIds.has(t.id)
          );
          const merged = [...data, ...pendingLocalOnly];

          const tx = db.transaction('LOCAL_THERAPIST_CACHE', 'readwrite');
          const store = tx.objectStore('LOCAL_THERAPIST_CACHE');
          await store.clear();
          for (const t of merged) {
            await store.put(t);
          }
          await tx.done;

          setTherapists(merged);
          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch therapists from Supabase, loading from IndexedDB:", err);
    }

    try {
      const db = await openSecureDB();
      const allCached = await db.getAll('LOCAL_THERAPIST_CACHE');
      if (allCached && allCached.length > 0) {
        setTherapists(allCached);
      }
    } catch (err) {
      console.error("Failed to load offline therapists from IndexedDB:", err);
    }
  };

  const fetchTodayLedger = async () => {
    if (!isOnline || userRole === 'Terapis') return;
    setIsLoadingLedger(true);
    try {
      const { tips, expenses } = await fetchTodayLedgerFromSupabase();
      setBarberTips(tips);
      setPettyCashExpenses(expenses);
    } catch (err) {
      console.warn('Failed to fetch today tips & petty cash:', err);
    } finally {
      setIsLoadingLedger(false);
    }
  };

  const syncActiveShiftExpectedCashDelta = async (delta: number, targetShiftId?: string | null) => {
    if (!activeShift || activeShift.status !== 'Open') return;
    if (targetShiftId && activeShift.id !== targetShiftId) return;
    const nextExpected = Math.max(0, Math.round((activeShift.expected_cash ?? activeShift.starting_cash) + delta));
    await saveActiveShift({ ...activeShift, expected_cash: nextExpected });
    if (isOnline) {
      try {
        const { supabase } = await import('./lib/supabaseClient');
        await supabase
          .from('cash_shifts')
          .update({ expected_cash: nextExpected })
          .eq('id', activeShift.id);
      } catch (err) {
        console.warn('Failed to sync active shift expected_cash after petty cash:', err);
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('shift-updated'));
    }
  };

  const handleAddTip = async (input: {
    therapist_id: string;
    amount: number;
    payment_method: TipPaymentMethod;
    notes?: string;
  }) => {
    const created = await createBarberTipOnSupabase({
      ...input,
      shift_id: activeShift?.status === 'Open' ? activeShift.id : null,
      recorded_by: currentUser?.id || null,
      operator_name: activeShift?.operator_name || currentUser?.nama_lengkap || null,
    });
    setBarberTips((prev) => [created, ...prev]);
    const barberName = therapists.find((t) => t.id === created.therapist_id)?.nama || 'Kapster';
    setNotifications((prev) => [
      `Tip Rp ${created.amount.toLocaleString('id-ID')} (${created.payment_method}) untuk ${barberName} tercatat.`,
      ...prev,
    ]);
    setNotificationsCount((n) => n + 1);
  };

  const handleDeleteTip = async (id: string) => {
    await deleteBarberTipOnSupabase(id);
    setBarberTips((prev) => prev.filter((item) => item.id !== id));
  };

  const handleAddPettyCash = async (input: {
    category: PettyCashCategory;
    amount: number;
    description: string;
  }) => {
    if (!activeShift || activeShift.status !== 'Open') {
      throw new Error('Buka shift kasir di Terminal POS terlebih dahulu.');
    }
    const created = await createPettyCashExpenseOnSupabase({
      shift_id: activeShift.id,
      category: input.category,
      amount: input.amount,
      description: input.description,
      recorded_by: currentUser?.id || null,
      operator_name: activeShift.operator_name || currentUser?.nama_lengkap || null,
    });
    setPettyCashExpenses((prev) => [created, ...prev]);
    await syncActiveShiftExpectedCashDelta(-created.amount, created.shift_id);
    setNotifications((prev) => [
      `Kas keluar Rp ${created.amount.toLocaleString('id-ID')} (${created.category}) dicatat & memotong laci shift.`,
      ...prev,
    ]);
    setNotificationsCount((n) => n + 1);
  };

  const handleDeletePettyCash = async (expense: PettyCashExpense) => {
    await deletePettyCashExpenseOnSupabase(expense.id);
    setPettyCashExpenses((prev) => prev.filter((item) => item.id !== expense.id));
    await syncActiveShiftExpectedCashDelta(expense.amount, expense.shift_id);
  };

  // Derived state from useDashboardData and selectors
  const startOfDay = useMemo(() => getAsiaJakartaStartOfDay(), []);
  const startOfYesterday = useMemo(() => getAsiaJakartaYesterdayStart(startOfDay), [startOfDay]);

  const totalSalesToday = useMemo(() => selectRevenue(onlineSalesData.sum, offlineQueue, startOfDay), [onlineSalesData.sum, offlineQueue, startOfDay]);
  const successTransactionsCount = useMemo(() => selectTransactionCount(onlineSalesData.count, offlineQueue, startOfDay), [onlineSalesData.count, offlineQueue, startOfDay]);

  const yesterdaySales = useMemo(() => selectYesterdayRevenue(onlineSalesData.yesterdaySum || 0, offlineQueue, startOfYesterday, startOfDay), [onlineSalesData.yesterdaySum, offlineQueue, startOfYesterday, startOfDay]);
  const yesterdayTransactionsCount = useMemo(() => selectYesterdayTransactionCount(onlineSalesData.yesterdayCount || 0, offlineQueue, startOfYesterday, startOfDay), [onlineSalesData.yesterdayCount, offlineQueue, startOfYesterday, startOfDay]);

  const guestRatio = useMemo(() => selectGuestRatio(onlineSalesData.rawTxs, offlineQueue), [onlineSalesData.rawTxs, offlineQueue]);
  const topServices = useMemo(() => selectTopServices(onlineSalesData.serviceCounts, offlineQueue, treatments), [onlineSalesData.serviceCounts, offlineQueue, treatments]);

  const averageTicketSize = useMemo(() => selectAverageTicketSize(totalSalesToday, successTransactionsCount), [totalSalesToday, successTransactionsCount]);
  const paymentMethodSplits = useMemo(() => selectPaymentMethodSplits(onlineSalesData.rawTxs, offlineQueue), [onlineSalesData.rawTxs, offlineQueue]);
  const membershipTierCounts = useMemo(() => selectMembershipTierCounts(customers), [customers]);
  const shiftSummary = useMemo(
    () => selectShiftSummary(activeShift, onlineSalesData.rawTxs, offlineQueue, pettyCashExpenses),
    [activeShift, onlineSalesData.rawTxs, offlineQueue, pettyCashExpenses]
  );
  const bookingStats = useMemo(() => selectBookingStatistics(appointments), [appointments]);
  const systemDiagnostics = useMemo(() => selectSystemDiagnostics(userRole, systemSnapshot, clockDrift, integrityReport), [userRole, systemSnapshot, clockDrift, integrityReport]);
  const safeModeViewModel = useMemo(() => ({
    isSafeModeActive: integrityReport?.overallStatus === 'CRITICAL',
    degradedBannerMessage: integrityReport?.overallStatus === 'CRITICAL' ? 'WARNING: Critical database integrity issues detected. Shift sync disabled.' : ''
  }), [integrityReport]);

  const hybridRevenue = useMemo(() => selectHybridRevenueSeries(onlineSalesData.serverRevenue, offlineQueue), [onlineSalesData.serverRevenue, offlineQueue]);

  // Combine hourly activity
  const activityData = useMemo(() => {
    const combinedHourly: Record<string, { value: number, amount: number }> = {};
    for (let i = 9; i <= 20; i++) {
      const label = `${i.toString().padStart(2, '0')}:00`;
      combinedHourly[label] = { value: 0, amount: 0 };
    }

    const mergeHourly = (source: Record<string, { value: number, amount: number }>) => {
      Object.entries(source || {}).forEach(([hour, data]) => {
         if (combinedHourly[hour]) {
           combinedHourly[hour].value += data.value;
           combinedHourly[hour].amount += data.amount;
         }
       });
    };

    mergeHourly(onlineSalesData.hourlyActivity || {});

    // Merge offline hourly from metadata
    offlineQueue
      .filter(item => item.type === 'CREATE_TRANSACTION' && item.metadata)
      .forEach(item => {
         const dateStr = item.created_at;
         if (dateStr) {
            const hour = new Date(dateStr).getHours();
            const label = `${hour.toString().padStart(2, '0')}:00`;
            if (combinedHourly[label]) {
               combinedHourly[label].value += 1;
               combinedHourly[label].amount += Number(item.metadata?.total_amount) || 0;
            }
         }
      });

    let maxHourlyAmount = 0;
    const activity = Object.entries(combinedHourly)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, data]) => {
        if (data.amount > maxHourlyAmount) maxHourlyAmount = data.amount;
        const rpFormatted = data.amount > 0 ? `Rp ${(data.amount / 1000).toFixed(0)}K` : 'Rp 0';
        return {
          label,
          value: data.amount,
          raw: rpFormatted,
          peak: false
        };
      });
      
    if (maxHourlyAmount > 0) {
      const peakIndex = activity.findIndex(d => d.value === maxHourlyAmount);
      if (peakIndex !== -1) activity[peakIndex].peak = true;
    }

    return activity;
  }, [onlineSalesData.hourlyActivity, offlineQueue]);

  const loadQueueCounts = async () => {
    refetchDashboard();
  };

  // Atomic Invalidation & CustomEvent Listener
  useEffect(() => {
    const handleQueueUpdated = () => {
      loadQueueCounts();
    };

    const handleSyncComplete = () => {
      loadQueueCounts();
      if (isOnline) {
        queryClient.invalidateQueries({ queryKey: ['dashboard-sales', getAsiaJakartaStartOfDay()] });
        queryClient.invalidateQueries({ queryKey: ['transactions'] });
        fetchServices();
        fetchCustomers();
        fetchAppointments();
        fetchWalkinQueue();
        fetchTodayLedger();
        runIntegrityAndAnomalyChecks();
      }
    };

    const handleCustomerCreated = () => {
      fetchCustomers();
    };

    window.addEventListener('pos-queue-updated', handleQueueUpdated);
    window.addEventListener('global-sync-complete', handleSyncComplete);
    window.addEventListener('customer-created', handleCustomerCreated);
    return () => {
      window.removeEventListener('pos-queue-updated', handleQueueUpdated);
      window.removeEventListener('global-sync-complete', handleSyncComplete);
      window.removeEventListener('customer-created', handleCustomerCreated);
    };
  }, [isOnline, queryClient]);

  useEffect(() => {
    loadQueueCounts();
    runIntegrityAndAnomalyChecks();
  }, [isOnline]);

  useEffect(() => {
    const activeMigrationAndDestruction = async () => {
      try {
        const legacyDbName = 'fsrms_offline_db';
        const request = indexedDB.open(legacyDbName);
        request.onsuccess = async (event: any) => {
          const db = event.target.result;
          let hasPending = false;
          const stores = ['transactions', 'customers'];
          
          for (const storeName of stores) {
            if (db.objectStoreNames.contains(storeName)) {
              hasPending = true;
            }
          }

          if (hasPending) {
            console.log('Active Migration: Found legacy database, migrating data...');
            const readLegacyData = (storeName: string): Promise<any[]> => {
              return new Promise((resolve) => {
                if (!db.objectStoreNames.contains(storeName)) return resolve([]);
                const tx = db.transaction(storeName, 'readonly');
                const store = tx.objectStore(storeName);
                const getReq = store.getAll();
                getReq.onsuccess = () => resolve(getReq.result || []);
                getReq.onerror = () => resolve([]);
              });
            };

            const oldTxs = await readLegacyData('transactions');
            for (const tx of oldTxs) {
              await safeAddToQueue({ type: 'CREATE_TRANSACTION', payload: tx }, true);
            }

            const oldCusts = await readLegacyData('customers');
            for (const cust of oldCusts) {
              await safeAddToQueue({ type: 'CREATE_CUSTOMER', payload: cust }, true);
            }
          }
          
          db.close();
          // Absolut Destruction
          indexedDB.deleteDatabase(legacyDbName);
          console.log('Active Migration: Legacy fsrms_offline_db destroyed permanently.');
          loadQueueCounts();
        };
        request.onerror = () => {
          console.warn('Active Migration: Failed to open legacy db or not exists.');
        };
      } catch (e) {
        console.error('Active Migration Error:', e);
      }
    };
    activeMigrationAndDestruction();

    // Customer ID Recovery Migration
    // Repairs any customer whose id was generated with Math.random (short string)
    // instead of crypto.randomUUID(). Runs once on startup; skipped on clean systems.
    const runIdRecovery = async () => {
      try {
        const needsRepair = await hasInvalidCustomerIds();
        if (needsRepair) {
          console.warn('[App] Invalid customer IDs detected. Running recovery migration...');
          const stats = await runCustomerIdRecovery();
          console.log('[App] Recovery migration complete:', stats);
          // Refresh customer list so repaired customers appear immediately
          await fetchCustomers();
        }
      } catch (err) {
        console.error('[App] Recovery migration failed:', err);
      }
    };
    runIdRecovery();
  }, []);

  // Bootstrap: Simpan supabaseUrl & supabaseAnonKey ke IndexedDB saat mount.
  // WAJIB dilakukan dari main thread sebelum SW membutuhkan credentials.
  // import.meta.env tidak tersedia di Service Worker context, sehingga nilai ini
  // harus di-relay melalui IndexedDB oleh main thread.
  useEffect(() => {
    const bootstrapSWCredentials = async () => {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

      if (!supabaseUrl || !supabaseAnonKey) {
        console.error('Bootstrap: VITE_SUPABASE_URL atau VITE_SUPABASE_ANON_KEY tidak terbaca. Service Worker tidak akan bisa sync!');
        return;
      }

      try {
        await bootstrapPublicCredentials(supabaseUrl, supabaseAnonKey);
        setIsAuthReady(true);
      } catch (err) {
        console.error('Bootstrap: Gagal menyimpan public credentials ke IndexedDB.', err);
      }
    };
    bootstrapSWCredentials();
  }, []);


  const fetchDiscounts = async () => {
    try {
      if (isOnline) {
        const { supabase } = await import('./lib/supabaseClient');
        const { data, error } = await supabase
          .from('discounts')
          .select('*')
          .eq('is_active', true);
        if (error) throw error;
        if (data && data.length > 0) {
          localStorage.setItem('fsrms_discounts', JSON.stringify(data));
          setDiscounts(data);
          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch discounts from Supabase, loading from LocalStorage:", err);
    }

    try {
      const stored = localStorage.getItem('fsrms_discounts');
      if (stored) {
        setDiscounts(JSON.parse(stored));
      }
    } catch (err) {
      console.error("Failed to load offline discounts:", err);
    }
  };

  // Connectivity Detection via navigator.onLine + browser events
  // Menggantikan ping HTTP yang menyebabkan Fetch failed / CORS error.
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      // Picu sinkronisasi otomatis saat internet kembali tersambung
      import('./utils/syncEngine')
        .then(({ flushMutationQueue }) => {
          if (typeof flushMutationQueue === 'function') flushMutationQueue();
        })
        .catch((err) => {
          console.error('Failed to dynamic import syncEngine in online event handler:', err);
        });
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return;
    let isMounted = true;
    Promise.all([
      fetchCustomers(),
      fetchAppointments(),
      fetchWalkinQueue(),
      fetchTherapists(),
      fetchDiscounts(),
      fetchServices(),
      fetchTodayLedger()
    ])
      .then(() => { if (!isMounted) return; })
      .catch((err) => console.error(isOnline ? "Batch fetch failed" : "Batch offline load failed", err));
    return () => { isMounted = false; };
  }, [isOnline, isLoggedIn]);

  // Sync Engine Trigger
  useEffect(() => {
    if (isOnline) {
      triggerManualSync();
    }
  }, [isOnline]);

  // Intelligent Idle-Time Prefetching of secondary views
  useEffect(() => {
    if (isLoggedIn) {
      const prefetchRoutes = () => {
        console.log('[Prefetch] App is idle, prefetching secondary views...');
        import('./components/DashboardView');
        import('./components/CustomerDBView');
        import('./components/AppointmentsView');
      };
      
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(() => prefetchRoutes());
      } else {
        setTimeout(prefetchRoutes, 3000); // 3s fallback
      }
    }
  }, [isLoggedIn]);

  const triggerManualSync = async () => {
    console.log('[SYNC-TRACE][6] triggerManualSync called.');
    try {
      const queueLength = await getQueueCount();
      console.log('[SYNC-TRACE][6a] Queue depth =', queueLength);
      if (queueLength > 0) {
        const hasSW = 'serviceWorker' in navigator;
        const hasController = !!navigator.serviceWorker?.controller;
        console.log('[SYNC-TRACE][6b] hasSW =', hasSW, '| hasController =', hasController);
        if (hasSW && hasController) {
          console.log('[SYNC-TRACE][6c] Posting BACKGROUND_SYNC_TRIGGER to Service Worker...');
          navigator.serviceWorker.controller.postMessage({ type: 'BACKGROUND_SYNC_TRIGGER' });
          console.log('[SYNC-TRACE][6d] postMessage sent. Waiting for SW to call backgroundSyncFlush().');
          return;
        }
        // Fallback: run on main thread only when Service Worker is not controlling
        console.warn('[SYNC-TRACE][6e] No SW controller — running flushMutationQueue() on MAIN THREAD as fallback.');
        const { flushMutationQueue } = await import('./utils/syncEngine');
        await flushMutationQueue();
      } else {
        console.log('[SYNC-TRACE][6f] Queue is empty — sync skipped.');
      }
    } catch (err) {
      console.error("Critical failure executing FIFO sync:", err);
    }
  };



  // State modification callbacks
  const handleAddTreatment = async (treatment: Treatment) => {
    const payload = buildServicePayload(treatment);

    if (isOnline) {
      try {
        const { supabase } = await import('./lib/supabaseClient');
        const { data: newSvc, error } = await supabase
          .from('services')
          .insert([payload])
          .select();

        if (error) {
          console.error("Supabase Insert Failed:", error.message);
          throw new Error(error.message);
        }

        if (newSvc && newSvc[0]) {
          const db = await openSecureDB();
          const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');
          await tx.objectStore('LOCAL_SERVICE_CACHE').put(newSvc[0]);
          await tx.done;

          setServices(prev => [...prev, newSvc[0]]);
          setNotifications(prev => [`"${treatment.nama_layanan}" berhasil ditambahkan.`, ...prev]);
          setNotificationsCount(n => n + 1);
          return;
        }
      } catch (err: any) {
        console.error("Failed to insert service on Supabase:", err);
        throw err;
      }
    } else {
      try {
        await safeAddToQueue({ type: 'CREATE_SERVICE', payload });

        const db = await openSecureDB();
        const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');
        await tx.objectStore('LOCAL_SERVICE_CACHE').put(payload);
        await tx.done;

        setServices(prev => [...prev, { ...payload, isPending: true }]);
        setNotifications(prev => [`"${treatment.nama_layanan}" disimpan di antrean lokal (offline).`, ...prev]);
        setNotificationsCount(n => n + 1);
      } catch (err: any) {
        console.error("Failed to save offline service:", err);
        throw err;
      }
    }
  };

  const handleUpdateTreatment = async (treatment: Treatment) => {
    const updates = buildServiceUpdatePayload(treatment);
    const mergedRow = { ...buildServicePayload(treatment), ...updates };

    if (isOnline) {
      try {
        const { supabase } = await import('./lib/supabaseClient');
        const { data: updatedRows, error } = await supabase
          .from('services')
          .update(updates)
          .eq('id', treatment.id)
          .select();
        if (error) throw new Error(error.message);

        const savedRow = updatedRows?.[0] || mergedRow;
        const db = await openSecureDB();
        const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');
        await tx.objectStore('LOCAL_SERVICE_CACHE').put(savedRow);
        await tx.done;

        setServices(prev => prev.map(s => s.id === treatment.id ? savedRow : s));
        setNotifications(prev => [`Perubahan "${treatment.nama_layanan}" tersimpan.`, ...prev]);
        setNotificationsCount(n => n + 1);
        return;
      } catch (err: any) {
        console.error("Failed to update service on Supabase:", err);
        throw err;
      }
    } else {
      await safeAddToQueue({ type: 'UPDATE_SERVICE', payload: { id: treatment.id, ...updates } });
      const db = await openSecureDB();
      const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');
      await tx.objectStore('LOCAL_SERVICE_CACHE').put(mergedRow);
      await tx.done;

      setServices(prev => prev.map(s => s.id === treatment.id ? { ...s, ...mergedRow, isPending: true } : s));
      setNotifications(prev => [`Perubahan "${treatment.nama_layanan}" disimpan lokal (offline).`, ...prev]);
      setNotificationsCount(n => n + 1);
    }
  };

  const handleDeleteTreatment = async (id: string) => {
    if (isOnline) {
      try {
        const { supabase } = await import('./lib/supabaseClient');
        const { error } = await supabase.from('services').update({ is_active: false }).eq('id', id);
        if (error) {
          console.error("Failed to delete service on Supabase:", error);
        } else {
          const db = await openSecureDB();
          const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');
          await tx.objectStore('LOCAL_SERVICE_CACHE').delete(id);
          await tx.done;

          setServices(prev => prev.filter(s => s.id !== id));
          setNotifications(prev => [`Layanan berhasil dinonaktifkan di Supabase.`, ...prev]);
          setNotificationsCount(n => n + 1);
          return;
        }
      } catch (err) {
        console.error("Failed to delete service:", err);
      }
    }

    // Offline fallback / direct local update
    try {
      const db = await openSecureDB();
      const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');
      await tx.objectStore('LOCAL_SERVICE_CACHE').delete(id);
      await tx.done;

      setServices(prev => prev.filter(s => s.id !== id));
      setNotifications(prev => [`Layanan dinonaktifkan secara lokal.`, ...prev]);
      setNotificationsCount(n => n + 1);
    } catch (err) {
      console.error("Failed to delete local service:", err);
    }
  };

  const handleAddCustomer = async (customer: Customer) => {
    setCustomers(prev => [...prev, customer]);
    setNotifications(prev => [`Pelanggan baru "${customer.name}" terdaftar secara lokal.`, ...prev]);
    setNotificationsCount(n => n + 1);

    console.log('[SYNC-TRACE][1] handleAddCustomer fired.', {
      id: customer.id,
      name: customer.name,
      isOnline,
      hasSW: 'serviceWorker' in navigator,
      SWController: !!(navigator.serviceWorker?.controller)
    });

    try {
      // FIX: Persist customer to LOCAL_CUSTOMER_CACHE immediately so it survives page reload.
      // Without this, fetchCustomers() replaces the whole cache from Supabase on next load,
      // and since the customer hasn't synced yet it disappears from the UI.
      const db = await openSecureDB();
      const cacheTx = db.transaction('LOCAL_CUSTOMER_CACHE', 'readwrite');
      await cacheTx.objectStore('LOCAL_CUSTOMER_CACHE').put(customer);
      await cacheTx.done;
      console.log('[SYNC-TRACE][2] Wrote customer to LOCAL_CUSTOMER_CACHE.');

      console.log('[SYNC-TRACE][3] Calling safeAddToQueue...');
      await safeAddToQueue({ type: 'CREATE_CUSTOMER', payload: customer });
      console.log('[SYNC-TRACE][4] safeAddToQueue returned (mutation encrypted and written to OFFLINE_MUTATION_QUEUE).');

      await loadQueueCounts();
      console.log('[SYNC-TRACE][5] isOnline =', isOnline, '— will triggerManualSync:', isOnline);
      if (isOnline) {
        triggerManualSync();
      } else {
        console.warn('[SYNC-TRACE][5] OFFLINE — triggerManualSync SKIPPED. Mutation will wait for online/heartbeat event.');
      }
    } catch (err) {
      console.error("Failed to queue customer creation:", err);
    }
  };

  const handleEditCustomer = async (customer: Customer) => {
    setCustomers(prev =>
      prev.map(c => (c.id === customer.id ? customer : c))
    );
    setNotifications(prev => [`Perubahan data pelanggan "${customer.name}" disimpan secara lokal.`, ...prev]);
    setNotificationsCount(n => n + 1);

    console.log('[SYNC-TRACE] handleEditCustomer fired.', {
      id: customer.id,
      name: customer.name,
      isOnline
    });

    try {
      const db = await openSecureDB();
      const cacheTx = db.transaction('LOCAL_CUSTOMER_CACHE', 'readwrite');
      await cacheTx.objectStore('LOCAL_CUSTOMER_CACHE').put(customer);
      await cacheTx.done;
      console.log('[SYNC-TRACE] Wrote updated customer to LOCAL_CUSTOMER_CACHE.');

      await safeAddToQueue({ type: 'UPDATE_CUSTOMER', payload: customer });
      await loadQueueCounts();

      if (isOnline) {
        triggerManualSync();
      }
    } catch (err) {
      console.error("Failed to queue customer update:", err);
    }
  };


  const handleDeleteCustomer = async (id: string) => {
    // Check if there are any appointments in local cache for this customer
    const hasLocalAppointments = appointments.some(app => app.customer_id === id);
    if (hasLocalAppointments) {
      alert("Gagal menghapus pelanggan: Pelanggan ini memiliki reservasi/janji temu aktif.");
      return;
    }

    try {
      const db = await openSecureDB();

      // 1. Remove any pending CREATE_CUSTOMER or UPDATE_CUSTOMER mutations from OFFLINE_MUTATION_QUEUE
      // since the customer is being deleted, we cancel any unsynced creation/update.
      const queueTx = db.transaction('OFFLINE_MUTATION_QUEUE', 'readwrite');
      const queueStore = queueTx.objectStore('OFFLINE_MUTATION_QUEUE');
      const pendingMutation = await queueStore.get(id);
      if (pendingMutation && (pendingMutation.type === 'CREATE_CUSTOMER' || pendingMutation.type === 'UPDATE_CUSTOMER')) {
        await queueStore.delete(id);
        console.log(`Cancelled pending customer mutation in queue for ID: ${id}`);
      }
      await queueTx.done;

      // 2. Delete customer from local cache
      const cacheTx = db.transaction('LOCAL_CUSTOMER_CACHE', 'readwrite');
      await cacheTx.objectStore('LOCAL_CUSTOMER_CACHE').delete(id);
      await cacheTx.done;

      // Update state
      setCustomers(prev => prev.filter(c => c.id !== id));
      setNotifications(prev => [`Pelanggan berhasil dihapus.`, ...prev]);
      setNotificationsCount(n => n + 1);

      // 3. Process remote deletion or queue it
      if (isOnline) {
        const { supabase } = await import('./lib/supabaseClient');
        const { error } = await supabase.from('customers').delete().eq('id', id);
        if (error) {
          console.error("Failed to delete customer on Supabase:", error);
          if (error.code === '23503') {
            alert("Gagal menghapus pelanggan: Pelanggan ini memiliki riwayat transaksi atau reservasi.");
          } else {
            alert(`Gagal menghapus pelanggan: ${error.message || 'Terjadi kesalahan sistem.'}`);
          }
          // Restore customer to local cache and state since server rejected the delete
          await fetchCustomers();
          return;
        }
      } else {
        // If offline, we queue the DELETE_CUSTOMER mutation
        await safeAddToQueue({ type: 'DELETE_CUSTOMER', payload: { id } });
      }

      await loadQueueCounts();
    } catch (err) {
      console.error("Failed to delete customer:", err);
    }
  };



  const syncRecordOrQueue = async (params: {
    table: 'appointments' | 'walkin_queue';
    action: 'upsert' | 'update';
    id?: string;
    payload: Record<string, unknown>;
    queueType: 'CREATE_APPOINTMENT' | 'UPDATE_APPOINTMENT' | 'CREATE_WALKIN' | 'UPDATE_WALKIN';
    queuePayload: Record<string, unknown>;
    skipRemoteSync?: boolean;
    onFallbackWaiting?: () => Promise<void> | void;
  }): Promise<boolean> => {
    if (params.skipRemoteSync) return true;

    const isPermanentDbError = (err: any): boolean => {
      const code = String(err?.code || '');
      const status = Number(err?.status || 0);
      const msg = String(err?.message || '').toLowerCase();
      return (
        ['23505', '23503', '22P02', '42501', 'PGRST116', 'PGRST204'].includes(code) ||
        status === 400 || status === 401 || status === 403 || status === 404 || status === 409 ||
        msg.includes('violates unique constraint') ||
        msg.includes('violates foreign key constraint') ||
        msg.includes('violates row-level security')
      );
    };

    if (isOnline) {
      try {
        const { supabase } = await import('./lib/supabaseClient');
        if (params.action === 'upsert') {
          let { error } = await supabase.from(params.table).upsert(params.payload).select('id');

          // Jika kursi sudah terisi di server, jatuhkan ke status Waiting agar data tetap tersimpan
          if (
            error &&
            params.table === 'walkin_queue' &&
            (error.code === '23505' || String(error.message || '').includes('uq_walkin_one_in_chair_per_therapist'))
          ) {
            const waitingPayload = {
              ...params.payload,
              status: 'Waiting',
              assigned_therapist_id: null,
              started_at: null
            };
            const retryRes = await supabase.from('walkin_queue').upsert(waitingPayload).select('id');
            error = retryRes.error;
            if (!error) {
              await params.onFallbackWaiting?.();
              return true;
            }
          }

          if (error) {
            if (isPermanentDbError(error)) {
              console.warn(`Direct ${params.queueType} ditolak permanen oleh server (tidak diantrekan):`, error);
              return false;
            }
            throw error;
          }
          return true;
        }
        const { data, error } = await supabase
          .from(params.table)
          .update(params.payload)
          .eq('id', params.id!)
          .select('id');
        if (error) {
          if (isPermanentDbError(error)) {
            console.warn(`Direct ${params.queueType} ditolak permanen oleh server (tidak diantrekan):`, error);
            return false;
          }
          throw error;
        }
        if (!Array.isArray(data) || data.length === 0) {
          // Record tidak ada di server saat online — jangan antrekan retry permanen
          console.warn(`Direct ${params.queueType}: 0 baris terdampak untuk id=${params.id} (dilewati).`);
          return true;
        }
        return true;
      } catch (err) {
        console.warn(`Direct ${params.queueType} failed, queuing offline:`, err);
      }
    }

    await safeAddToQueue({ type: params.queueType, payload: params.queuePayload });
    await loadQueueCounts();
    if (isOnline) triggerManualSync();
    return false;
  };

  const updateAppointmentRecord = async (
    app: Appointment,
    updates: { status?: 'Scheduled' | 'In Progress' | 'Done' | 'Cancelled'; is_paid?: boolean },
    options?: { skipRemoteSync?: boolean }
  ) => {
    const updatedApp: Appointment = { ...app, ...updates };
    try {
      const db = await openSecureDB();
      const tx = db.transaction('LOCAL_APPOINTMENT_CACHE', 'readwrite');
      const store = tx.objectStore('LOCAL_APPOINTMENT_CACHE');
      const cached = await store.get(app.id);
      await store.put(cached ? { ...cached, ...updates } : updatedApp);
      await tx.done;

      setAppointments(prev => prev.map(a => a.id === app.id ? updatedApp : a));

      await syncRecordOrQueue({
        table: 'appointments',
        action: 'update',
        id: app.id,
        payload: updates,
        queueType: 'UPDATE_APPOINTMENT',
        queuePayload: { id: app.id, ...updates },
        skipRemoteSync: options?.skipRemoteSync
      });
    } catch (err: any) {
      console.error('Failed to update appointment record:', err);
    }
  };

  const handleAddAppointment = async (app: Appointment) => {
    const appointmentTs = app.appointment_ts || `${getTodayJakartaDateKey()}T${app.startTime}:00+07:00`;
    const serviceIds = resolveServiceIds(app.service_id, app.service_ids);
    const enrichedApp: Appointment = {
      ...app,
      service_id: serviceIds[0] || app.service_id,
      service_ids: serviceIds,
      is_paid: Boolean(app.is_paid ?? false),
      appointment_ts: appointmentTs
    };

    const dbPayload = {
      id: app.id,
      customer_id: app.customer_id || '00000000-0000-0000-0000-000000000000',
      therapist_id: app.therapist_id,
      service_id: enrichedApp.service_id,
      service_ids: serviceIds,
      appointment_ts: appointmentTs,
      status: app.status || 'Scheduled',
      is_paid: enrichedApp.is_paid
    };

    try {
      const db = await openSecureDB();
      const tx = db.transaction('LOCAL_APPOINTMENT_CACHE', 'readwrite');
      await tx.objectStore('LOCAL_APPOINTMENT_CACHE').put(enrichedApp);
      await tx.done;

      setAppointments(prev => [...prev, enrichedApp]);

      const syncedDirectly = await syncRecordOrQueue({
        table: 'appointments',
        action: 'upsert',
        payload: dbPayload,
        queueType: 'CREATE_APPOINTMENT',
        queuePayload: dbPayload
      });

      setNotifications(prev => [
        syncedDirectly
          ? `Booking "${app.patientName}" tersimpan — lanjutkan pembayaran.`
          : `Booking "${app.patientName}" tersimpan lokal (offline).`,
        ...prev
      ]);
      setNotificationsCount(n => n + 1);

      // Booking wajib bayar di depan: langsung arahkan ke Terminal POS
      if (!enrichedApp.is_paid) {
        await handleSettleAppointment(enrichedApp);
      }
    } catch (err: any) {
      console.error("Failed to process appointment creation:", err);
    }
  };

  const handleNewTransaction = async (
    grandTotal: number,
    updatedCustomersList?: Customer[],
    appointmentId?: string,
    appointmentAlreadySynced?: boolean,
    walkinId?: string,
    walkinAlreadySynced?: boolean,
    soldItems?: Array<{ service_id: string; quantity: number }>
  ) => {
    if (Array.isArray(soldItems) && soldItems.length > 0) {
      const soldQtyMap = new Map<string, number>();
      for (const item of soldItems) {
        soldQtyMap.set(item.service_id, (soldQtyMap.get(item.service_id) || 0) + Math.max(1, item.quantity));
      }
      setServices((prev) =>
        prev.map((svc) => {
          const soldQty = soldQtyMap.get(svc.id);
          if (!soldQty || svc.item_type !== 'product' || svc.stock_qty === null || svc.stock_qty === undefined) {
            return svc;
          }
          return { ...svc, stock_qty: Math.max(0, Number(svc.stock_qty) - soldQty) };
        })
      );
    }

    if (isOnline) {
      if (updatedCustomersList) {
        setCustomers(updatedCustomersList);
      }
      setNotifications(prev => [`Transaksi senilai Rp ${grandTotal.toLocaleString('id-ID')} disinkronkan ke Supabase.`, ...prev]);
      setNotificationsCount(n => n + 1);
    } else {
      setNotifications(prev => [`Transaksi baru tersimpan offline di antrean lokal (AES-GCM terenkripsi).`, ...prev]);
      setNotificationsCount(n => n + 1);
    }

    if (appointmentId) {
      const app = appointments.find(a => a.id === appointmentId);
      if (app) {
        await updateAppointmentRecord(app, { is_paid: true }, { skipRemoteSync: Boolean(appointmentAlreadySynced) });
      } else {
        setAppointments(prev => prev.map(a => a.id === appointmentId ? { ...a, is_paid: true } : a));
        await syncRecordOrQueue({
          table: 'appointments',
          action: 'update',
          id: appointmentId,
          payload: { is_paid: true },
          queueType: 'UPDATE_APPOINTMENT',
          queuePayload: { id: appointmentId, is_paid: true },
          skipRemoteSync: Boolean(appointmentAlreadySynced)
        });
      }
      setNotifications(prev => [`Booking #${appointmentId.substring(0, 8)} lunas.`, ...prev]);
      setNotificationsCount(n => n + 1);
    }

    if (walkinId) {
      const completedAt = new Date().toISOString();
      const entry = walkinQueue.find(w => w.id === walkinId);
      if (entry) {
        await updateWalkinEntry(
          entry,
          { status: 'Done', is_paid: true, completed_at: completedAt },
          { skipRemoteSync: Boolean(walkinAlreadySynced) }
        );
      } else {
        setWalkinQueue(prev =>
          prev.map(w => w.id === walkinId ? { ...w, status: 'Done', is_paid: true, completed_at: completedAt } : w)
        );
        await syncRecordOrQueue({
          table: 'walkin_queue',
          action: 'update',
          id: walkinId,
          payload: { status: 'Done', is_paid: true, completed_at: completedAt },
          queueType: 'UPDATE_WALKIN',
          queuePayload: { id: walkinId, status: 'Done', is_paid: true, completed_at: completedAt },
          skipRemoteSync: Boolean(walkinAlreadySynced)
        });
      }
      setNotifications(prev => [`Antrean walk-in lunas & kursi kembali tersedia.`, ...prev]);
      setNotificationsCount(n => n + 1);
    }
  };

  const handleAddWalkin = async (entry: WalkinQueueEntry): Promise<boolean> => {
    const dbPayload = buildWalkinPayload(entry);
    try {
      const db = await openSecureDB();
      const tx = db.transaction('LOCAL_WALKIN_CACHE', 'readwrite');
      await tx.objectStore('LOCAL_WALKIN_CACHE').put(entry);
      await tx.done;

      setWalkinQueue(prev => [...prev, entry]);

      let effectiveEntry = entry;
      const syncedDirectly = await syncRecordOrQueue({
        table: 'walkin_queue',
        action: 'upsert',
        payload: dbPayload,
        queueType: 'CREATE_WALKIN',
        queuePayload: dbPayload,
        onFallbackWaiting: async () => {
          effectiveEntry = {
            ...entry,
            status: 'Waiting',
            assigned_therapist_id: null,
            started_at: null
          };
          const fallbackDb = await openSecureDB();
          const fallbackTx = fallbackDb.transaction('LOCAL_WALKIN_CACHE', 'readwrite');
          await fallbackTx.objectStore('LOCAL_WALKIN_CACHE').put(effectiveEntry);
          await fallbackTx.done;
          setWalkinQueue(prev => prev.map(w => w.id === entry.id ? effectiveEntry : w));
        }
      });

      const assignedBarber = effectiveEntry.assigned_therapist_id
        ? therapists.find((t) => t.id === effectiveEntry.assigned_therapist_id)
        : undefined;
      setNotifications(prev => [
        effectiveEntry.status === 'In Chair' && assignedBarber
          ? `Walk-in #${String(effectiveEntry.queue_number).padStart(2, '0')} (${effectiveEntry.customer_name}) mulai cukur di kursi ${assignedBarber.nama}.`
          : `Antrean #${String(effectiveEntry.queue_number).padStart(2, '0')} (${effectiveEntry.customer_name}) masuk antrean tunggu.`,
        ...prev
      ]);
      setNotificationsCount(n => n + 1);
      return syncedDirectly;
    } catch (err) {
      console.error('Failed to add walk-in entry:', err);
      return false;
    }
  };

  const updateWalkinEntry = async (
    entry: WalkinQueueEntry,
    updates: Partial<WalkinQueueEntry>,
    options?: { skipRemoteSync?: boolean }
  ) => {
    const updated: WalkinQueueEntry = { ...entry, ...updates };
    const dbUpdates = buildWalkinUpdatePayload(updates);

    try {
      const db = await openSecureDB();
      const tx = db.transaction('LOCAL_WALKIN_CACHE', 'readwrite');
      await tx.objectStore('LOCAL_WALKIN_CACHE').put(updated);
      await tx.done;

      setWalkinQueue(prev => prev.map(item => item.id === entry.id ? updated : item));

      await syncRecordOrQueue({
        table: 'walkin_queue',
        action: 'update',
        id: entry.id,
        payload: dbUpdates,
        queueType: 'UPDATE_WALKIN',
        queuePayload: { id: entry.id, ...dbUpdates },
        skipRemoteSync: options?.skipRemoteSync
      });
    } catch (err) {
      console.error('Failed to update walk-in entry:', err);
    }
  };

  const handleAssignWalkinToChair = async (entry: WalkinQueueEntry, therapistId: string) => {
    const todayKey = getTodayJakartaDateKey();
    const treatmentMap = new Map(treatments.map((t) => [t.id, t]));
    const chairState = selectChairStates(therapists, walkinQueue, todayKey, {
      appointments,
      treatmentMap
    }).find(c => c.therapist.id === therapistId);
    if (!chairState) return;

    const conflictReason = checkWalkinChairConflict({
      chair: chairState,
      entry,
      treatmentMap,
    });
    if (conflictReason) {
      setNotifications(prev => [`Tidak dapat memasukkan ${entry.customer_name}: ${conflictReason}`, ...prev]);
      setNotificationsCount(n => n + 1);
      return;
    }

    await updateWalkinEntry(entry, {
      status: 'In Chair',
      assigned_therapist_id: therapistId,
      started_at: new Date().toISOString()
    });
    const barber = therapists.find(t => t.id === therapistId);
    setNotifications(prev => [
      `${entry.customer_name} masuk kursi ${barber ? barber.nama : 'Kapster'}.`,
      ...prev
    ]);
    setNotificationsCount(n => n + 1);
  };

  const handleCompleteWalkin = async (entry: WalkinQueueEntry) => {
    await updateWalkinEntry(entry, {
      status: 'Done',
      completed_at: new Date().toISOString()
    });
    setNotifications(prev => [`Walk-in ${entry.customer_name} selesai cukur & kursi kembali tersedia.`, ...prev]);
    setNotificationsCount(n => n + 1);
  };

  const handleCancelWalkin = async (entry: WalkinQueueEntry) => {
    await updateWalkinEntry(entry, {
      status: 'Cancelled',
      completed_at: new Date().toISOString()
    });
    setNotifications(prev => [`Antrean ${entry.customer_name} dibatalkan.`, ...prev]);
    setNotificationsCount(n => n + 1);
  };

  const handleSettleWalkin = async (entry: WalkinQueueEntry) => {
    const serviceIds = resolveServiceIds(entry.service_id, entry.service_ids);
    setPosDraft({
      customerId: entry.customer_id || '00000000-0000-0000-0000-000000000000',
      customerName: entry.customer_name,
      treatmentId: serviceIds[0] || undefined,
      treatmentIds: serviceIds,
      walkinId: entry.id,
      therapistId: entry.assigned_therapist_id || entry.preferred_therapist_id || undefined
    });
    setCurrentTab('pos');
    setNotifications(prev => [
      `Tagihan walk-in ${entry.customer_name} dimuat ke POS.`,
      ...prev
    ]);
    setNotificationsCount(n => n + 1);
  };

  const handleAddTherapist = async (therapist: Therapist) => {
    const payload = buildTherapistPayload(therapist);

    try {
      const db = await openSecureDB();
      const tx = db.transaction('LOCAL_THERAPIST_CACHE', 'readwrite');
      await tx.objectStore('LOCAL_THERAPIST_CACHE').put(payload);
      await tx.done;

      setTherapists(prev => [...prev, payload]);

      let syncedDirectly = false;
      if (isOnline) {
        try {
          const { supabase } = await import('./lib/supabaseClient');
          const { error } = await supabase.from('therapists').upsert(payload);
          if (error) throw error;
          syncedDirectly = true;
        } catch (err) {
          console.warn('Direct kapster insert failed, queuing offline:', err);
        }
      }

      if (!syncedDirectly) {
        await safeAddToQueue({ type: 'CREATE_THERAPIST', payload });
        await loadQueueCounts();
        if (isOnline) triggerManualSync();
      }

      setNotifications(prev => [`Kapster baru "${therapist.nama}" didaftarkan.`, ...prev]);
      setNotificationsCount(n => n + 1);
    } catch (err: any) {
      console.error("Failed to process kapster creation:", err);
      throw err;
    }
  };

  const handleUpdateTherapist = async (id: string, updates: Partial<Therapist>) => {
    try {
      const db = await openSecureDB();
      const tx = db.transaction('LOCAL_THERAPIST_CACHE', 'readwrite');
      const store = tx.objectStore('LOCAL_THERAPIST_CACHE');
      const cached = await store.get(id);
      const current = cached || therapists.find(t => t.id === id);

      if (!current) {
        throw new Error(`Kapster with ID ${id} not found.`);
      }

      const updated: Therapist = { ...current, ...updates };
      await store.put(updated);
      await tx.done;

      setTherapists(prev => prev.map(t => t.id === id ? updated : t));

      const dbUpdates = buildTherapistUpdatePayload(updates);

      let syncedDirectly = false;
      if (isOnline) {
        try {
          const { supabase } = await import('./lib/supabaseClient');
          const { error } = await supabase.from('therapists').update(dbUpdates).eq('id', id);
          if (error) throw error;
          syncedDirectly = true;
        } catch (err) {
          console.warn('Direct kapster update failed, queuing offline:', err);
        }
      }

      if (!syncedDirectly) {
        await safeAddToQueue({ type: 'UPDATE_THERAPIST', payload: { id, ...dbUpdates } });
        await loadQueueCounts();
        if (isOnline) triggerManualSync();
      }

      setNotifications(prev => [`Data kapster "${updated.nama}" diperbarui.`, ...prev]);
      setNotificationsCount(n => n + 1);
    } catch (err: any) {
      console.error("Failed to update kapster:", err);
      throw err;
    }
  };

  const handleSettleAppointment = async (app: Appointment) => {
    const serviceIds = resolveServiceIds(app.service_id, app.service_ids);

    setPosDraft({
      customerId: app.customer_id || '00000000-0000-0000-0000-000000000000',
      customerName: app.patientName,
      treatmentId: serviceIds[0] || app.service_id,
      treatmentIds: serviceIds,
      appointmentId: app.id,
      therapistId: app.therapist_id
    });

    setCurrentTab('pos');

    setNotifications(prev => [
      `Booking ${app.patientName} siap dibayar.`,
      ...prev
    ]);
    setNotificationsCount(n => n + 1);
  };

  const handleCompleteAppointment = async (app: Appointment) => {
    await updateAppointmentRecord(app, { status: 'Done' });
    setNotifications(prev => [`Booking ${app.patientName} selesai cukur.`, ...prev]);
    setNotificationsCount(n => n + 1);
  };

  const handleCancelAppointment = async (appId: string) => {
    const app = appointments.find(a => a.id === appId);
    if (!app) return;
    await updateAppointmentRecord(app, { status: 'Cancelled' });
    setNotifications(prev => [`Reservasi booking berhasil dibatalkan.`, ...prev]);
    setNotificationsCount(n => n + 1);
  };

  const handleLogout = () => {
    authLogout();
  };

  const handleTabChange = (tab: string) => {
    setCurrentTab(tab);
  };

  // Helper title strings
  const getTabTitle = () => {
    switch(currentTab) {
      case 'dashboard': return 'Dashboard';
      case 'pos': return 'POS Terminal';
      case 'history': return 'Riwayat Transaksi Hari Ini';
      case 'walkin': return 'Papan Kursi & Antrean';
      case 'customers': return 'Customer Database';
      case 'catalog': return 'Service Catalog';
      case 'appointments': return 'Board Jadwal - Appointments';
      case 'users': return 'User Management';
      case 'settings': return 'System Settings';
      default: return 'Goat Barber';
    }
  };

  if (isCheckingAuth) {
    return <div className="min-h-screen flex items-center justify-center bg-background text-brand-text font-bold">Verifikasi Sesi Login...</div>;
  }

  if (!isLoggedIn) {
    return (
      <LoginView
        onLogin={async (email, password) => {
          const result = await handleLogin(email, password);
          if (result.success) {
            setHardFailure(null);
            setSoftAlert(null);
            setCurrentTab('pos');
          }
          return result;
        }}
      />
    );
  }

  return (
    <div className="bg-background text-on-background font-sans antialiased overflow-hidden flex h-dvh leading-relaxed">
      
      {/* SideNavBar Menu */}
      <Sidebar 
        currentTab={currentTab} 
        onTabChange={handleTabChange} 
        onLogout={handleLogout} 
        userRole={userRole}
        currentUser={currentUser}
        mode={sidebarMode}
        isDrawerOpen={isSidebarDrawerOpen}
        onCloseDrawer={() => setIsSidebarDrawerOpen(false)}
      />

      {/* Main Content Workspace viewport */}
      <main className={`${mainMarginClass} flex-1 flex flex-col h-dvh bg-background relative overflow-hidden transition-[margin] duration-200`}>
        
        {hardFailure && (
          <div className="bg-rose-700 text-white font-semibold text-xs px-4 lg:px-10 py-3 flex flex-wrap items-center justify-between gap-2 shadow-md select-none z-20">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-4 h-4 text-white flex-shrink-0 animate-bounce" />
              <span>
                CRITICAL SYSTEM HARD FAILURE: {hardFailure.reason || hardFailure.message || 'System corruption or queue overflow detected. Operations frozen.'}
              </span>
            </div>
            <button
              onClick={() => setHardFailure(null)}
              className="bg-white text-rose-800 px-4 min-h-[48px] rounded-xl text-[10px] font-bold shadow hover:bg-rose-50 uppercase tracking-widest cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {softAlert && (
          <div className="bg-amber-600 text-white font-semibold text-xs px-4 lg:px-10 py-3 flex flex-wrap items-center justify-between gap-2 shadow-md select-none z-20">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-4 h-4 text-white flex-shrink-0" />
              <span>
                SYSTEM WARNING: {softAlert.reason || softAlert.message || 'Minor transaction mismatch or queue limit warning.'}
              </span>
            </div>
            <button
              onClick={() => setSoftAlert(null)}
              className="bg-white text-amber-800 px-4 min-h-[48px] rounded-xl text-[10px] font-bold shadow hover:bg-amber-50 uppercase tracking-widest cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {syncEngineState?.frozen && (
          <div className="bg-rose-900 text-white font-semibold text-xs px-4 lg:px-10 py-3 flex flex-wrap items-center justify-between gap-2 shadow-md select-none z-20">
            <div className="flex items-center gap-3">
              <Lock className="w-4 h-4 text-white flex-shrink-0" />
              <span>
                SYNC ENGINE FROZEN: {syncEngineState.reason || 'Sync engine has been locked due to safety anomaly check.'}
              </span>
            </div>
            {userRole === 'Owner/Manager' ? (
              <button
                onClick={async () => {
                  const { resumeSyncEngine } = await import('./utils/controlPlane');
                  try {
                    await resumeSyncEngine(currentUser);
                    setSyncEngineState(null);
                  } catch (err: any) {
                    alert(err.message);
                  }
                }}
                className="bg-white text-rose-955 px-4 min-h-[48px] rounded-xl text-[10px] font-bold shadow hover:bg-rose-50 uppercase tracking-widest cursor-pointer"
              >
                Resume Engine
              </button>
            ) : (
              <span className="text-[10px] opacity-75 italic">Only Owner/Manager can resume</span>
            )}
          </div>
        )}

        {quarantinedCount > 0 && (
          <div className="bg-red-600 text-white font-semibold text-xs px-4 lg:px-10 py-3 flex flex-wrap items-center justify-between gap-2 shadow-md select-none anim-pulse z-20">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-4 h-4 text-white flex-shrink-0 animate-bounce" />
              <span>⚠ PERINGATAN: Terdapat {quarantinedCount} transaksi terisolasi (Quarantine) yang gagal disinkronkan ke server. Hubungi Tim IT segera!</span>
            </div>
            <button
              onClick={() => setCurrentTab('settings')}
              className="bg-white text-red-700 px-4 min-h-[48px] rounded-xl text-[10px] font-bold shadow hover:bg-red-50 uppercase tracking-widest cursor-pointer"
            >
              Buka Pengaturan IT
            </button>
          </div>
        )}

        {/* Unified Elegant TopNavBar Header */}
        <header className="bg-surface border-b border-border flex justify-between items-center px-3 sm:px-4 lg:px-6 h-16 w-full flex-shrink-0 z-10 transition-all shadow-sm gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={handleToggleSidebar}
              aria-label="Toggle menu samping"
              title="Buka / Tutup Menu Samping"
              className="min-w-[48px] min-h-[48px] rounded-xl flex items-center justify-center text-ink-body hover:text-brand-text hover:bg-surface-dim transition-colors cursor-pointer shrink-0"
            >
              <PanelLeft className="w-5 h-5" />
            </button>
            <span className="text-xs font-bold uppercase tracking-widest text-brand-text select-none font-mono truncate">Goat Barber</span>
            <div className="hidden sm:block h-4 w-[1px] bg-border" />
            <span className="hidden sm:inline text-xs font-semibold text-outline uppercase tracking-wider font-mono">Console View</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 lg:gap-4 flex-shrink-0">
            
            {/* Interactive Network status Simulation tool removed */}

            {/* Dynamic Status Display alert */}
            {isOnline ? (
              <div className="bg-success-soft text-success-ink font-bold text-[11px] px-2.5 sm:px-3.5 py-1.5 rounded-full flex items-center gap-1.5 border border-success-border select-none anim-fade-in font-mono">
                <CheckCircle className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="hidden sm:inline">Supabase Connected</span>
                <span className="sm:hidden">Online</span>
              </div>
            ) : (
              <div className="bg-danger-soft text-danger-ink font-semibold text-[11px] px-2.5 sm:px-3.5 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm border border-danger-border select-none anim-pulse font-mono">
                <CloudOff className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{pendingSyncCount} <span className="hidden sm:inline">Antrean Offline (IndexedDB)</span></span>
              </div>
            )}

            {/* User Session Badge — menampilkan nama & role dari Supabase Auth JWT */}
            <div className="hidden sm:flex items-center gap-2 bg-surface-container px-3 py-1.5 rounded-lg border border-border/60">
              <User className="w-3.5 h-3.5 text-brand-text flex-shrink-0" />
              <div className="flex flex-col leading-none">
                <span className="text-[11px] font-bold text-ink truncate max-w-[120px]">
                  {currentUser.nama_lengkap || currentUser.email}
                </span>
                <span className="text-xs font-semibold text-outline font-mono uppercase tracking-wider">
                  {currentUser.role}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 border-l border-outline-variant/60 pl-2 sm:pl-4">
              <button
                type="button"
                onClick={toggleTheme}
                className="text-on-surface-variant hover:text-brand-text transition-colors hover:bg-surface-container-high min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full cursor-pointer"
                title={isDark ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'}
                aria-label={isDark ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'}
              >
                {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </button>
              <button 
                onClick={() => setNotificationsCount(0)}
                className="text-on-surface-variant hover:text-brand-text transition-colors hover:bg-surface-container-high min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full relative cursor-pointer"
                title="Notifications Log"
              >
                <Bell className="w-5 h-5" />
                {notificationsCount > 0 && (
                  <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-primary rounded-full" />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Dynamic Inner Tab Viewport Router block */}
        <div className={`flex-grow min-h-0 max-w-[1280px] mx-auto w-full ${
          currentTab === 'pos' && userRole !== 'Terapis'
            ? 'flex flex-col p-3 sm:p-5 lg:p-8 overflow-hidden'
            : 'p-3 sm:p-5 lg:p-8 overflow-y-auto pb-24 lg:pb-12'
        }`}>
          
          {/* Notifications Panel overlay when new messages arrive */}
          {notificationsCount > 0 && (
            <div className="mb-6 bg-surface border-l-4 border-primary rounded-r-xl p-4 shadow-sm anim-fade-in space-y-1">
              <div className="flex justify-between items-center pb-1">
                <span className="text-xs font-bold uppercase tracking-wider text-brand-text flex items-center gap-1">
                  <Bell className="w-3.5 h-3.5" />
                  Notifikasi Sistem Terkini
                </span>
                <button onClick={() => setNotificationsCount(0)} className="text-[10px] text-outline hover:underline font-bold min-h-[48px] px-3 cursor-pointer">
                  Sembunyikan
                </button>
              </div>
              {notifications.slice(0, 2).map((notif, index) => (
                <p key={index} className="text-sm font-normal text-on-surface-variant">{notif}</p>
              ))}
            </div>
          )}

          {currentTab === 'dashboard' && (
            userRole !== 'Terapis' ? (
              <Suspense fallback={<DashboardSkeleton />}>
                <DashboardView 
                  userRole={userRole}
                  syncStatus={syncStatus} 
                  queueCount={pendingSyncCount} 
                  totalSalesToday={totalSalesToday}
                  successTransactionsCount={successTransactionsCount}
                  yesterdaySales={yesterdaySales}
                  yesterdayTransactionsCount={yesterdayTransactionsCount}
                  guestRatio={guestRatio}
                  topServices={topServices}
                  activityData={activityData}
                  averageTicketSize={averageTicketSize}
                  paymentMethodSplits={paymentMethodSplits}
                  membershipTierCounts={membershipTierCounts}
                  shiftSummary={shiftSummary}
                  bookingStats={bookingStats}
                  systemDiagnostics={systemDiagnostics}
                  safeModeViewModel={safeModeViewModel}
                  isOnline={isOnline}
                  hybridRevenue={hybridRevenue}
                  therapists={therapists}
                  commissionTxs={onlineSalesData.commissionTxs}
                  offlineQueue={offlineQueue}
                  barberTips={barberTips}
                  pettyCashExpenses={pettyCashExpenses}
                  onOpenLedger={() => setCurrentTab('ledger')}
                  onOpenReports={() => setCurrentTab('reports')}
                />
              </Suspense>
            ) : (
              <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-md">
                <Lock className="w-12 h-12 text-brand-text mx-auto" />
                <h3 className="text-base font-semibold text-ink">Akses Dashboard Dibatasi</h3>
                <p className="text-sm text-on-surface-variant leading-relaxed font-normal">
                  Sesuai kebijakan keamanan Row-Level Security (RLS) di database Supabase cloud, staf berstatus <strong className="font-semibold">Terapis</strong> tidak diizinkan membaca data finansial atau analitik transaksi bulanan.
                </p>
                <p className="text-xs text-ink-accent font-mono bg-brand-soft border border-border-brand-soft py-1.5 px-3 rounded-lg inline-block">
                  POLICY "get_current_user_role() = 'Owner/Manager'"
                </p>
              </div>
            )
          )}
          
          {currentTab === 'pos' && (
            userRole !== 'Terapis' ? (
              <POSTerminalView 
                treatments={treatments.filter(t => t.is_active !== false)} 
                onAddTransaction={handleNewTransaction}
                customers={customers}
                isOnline={isOnline}
                onRefreshQueues={() => {
                  loadQueueCounts();
                  if (isOnline) triggerManualSync();
                }}
                preFilledCart={posDraft}
                onClearPreFilledCart={() => setPosDraft(null)}
                discounts={discounts}
                currentUser={currentUser}
                isAuthReady={isAuthReady}
                offlineQueue={offlineQueue}
                onlineTransactions={onlineSalesData.rawTxs}
                pettyCashExpenses={pettyCashExpenses}
                therapists={therapists}
                appointments={appointments}
                walkinQueue={walkinQueue}
                onAddWalkin={handleAddWalkin}
                onNavigateToWalkin={() => setCurrentTab('walkin')}
              />
            ) : (
              <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-md">
                <Lock className="w-12 h-12 text-brand-text mx-auto" />
                <h3 className="text-base font-semibold text-ink">Terminal Kasir (POS) Terkunci</h3>
                <p className="text-sm text-on-surface-variant leading-relaxed font-normal">
                  Hanya staf dengan peran <strong className="font-semibold">Owner/Manager</strong> atau <strong className="font-semibold">Kasir/Front Desk</strong> yang diijinkan untuk mengoperasikan kasir dan memisahkan transaksi.
                </p>
                <div className="border border-outline-variant rounded-lg p-3 bg-surface-container text-left text-xs space-y-1">
                  <span className="font-semibold text-on-surface">Tips untuk Penguji (QA):</span>
                  <p className="font-normal text-on-surface-variant">Silakan ubah pilihan <strong className="font-semibold">"Role: Terapis"</strong> di header atas menjadi <strong className="font-semibold">"Kasir/Front Desk"</strong> untuk membuka akses terminal ini.</p>
                </div>
              </div>
            )
          )}
 
          {currentTab === 'customers' && (
            <Suspense fallback={<CustomerDBSkeleton />}>
              <CustomerDBView 
                customers={customers} 
                onAddCustomer={handleAddCustomer} 
                onEditCustomer={handleEditCustomer}
                onDeleteCustomer={handleDeleteCustomer}
                userRole={userRole}
              />
            </Suspense>
          )}
 
          {currentTab === 'catalog' && (
            <Suspense fallback={
              <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-md">
                <div className="w-8 h-8 border-4 border-[#0089CB] border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs text-on-surface-variant font-semibold">Memuat Layanan...</p>
              </div>
            }>
              <ServiceCatalogView 
                treatments={treatments} 
                onAddTreatment={handleAddTreatment} 
                onUpdateTreatment={handleUpdateTreatment}
                onDeleteTreatment={handleDeleteTreatment} 
                userRole={userRole}
              />
            </Suspense>
          )}
 
          {currentTab === 'reports' && (
            userRole === 'Owner/Manager' ? (
              <Suspense fallback={
                <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-md">
                  <div className="w-8 h-8 border-4 border-[#0089CB] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-on-surface-variant font-semibold">Memuat Laporan &amp; Rekap Shift...</p>
                </div>
              }>
                <ReportsAndShiftsView
                  treatments={treatments}
                  therapists={therapists}
                  customers={customers}
                  isOnline={isOnline}
                />
              </Suspense>
            ) : (
              <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-md">
                <Lock className="w-12 h-12 text-brand-text mx-auto" />
                <h3 className="text-base font-semibold text-ink">Akses Laporan Dibatasi</h3>
                <p className="text-sm text-on-surface-variant leading-relaxed font-normal">
                  Menu Laporan &amp; Rekap Shift Lama hanya dapat diakses oleh <strong className="font-semibold">Owner/Manager</strong>.
                </p>
              </div>
            )
          )}

          {currentTab === 'ledger' && (
            userRole !== 'Terapis' ? (
              <Suspense fallback={
                <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-md">
                  <div className="w-8 h-8 border-4 border-[#0089CB] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-on-surface-variant font-semibold">Memuat Tip &amp; Kas Keluar...</p>
                </div>
              }>
                <TipsAndPettyCashView
                  tips={barberTips}
                  expenses={pettyCashExpenses}
                  therapists={therapists}
                  activeShift={activeShift}
                  isOnline={isOnline}
                  isLoading={isLoadingLedger}
                  userRole={userRole}
                  onRefresh={fetchTodayLedger}
                  onAddTip={handleAddTip}
                  onDeleteTip={handleDeleteTip}
                  onAddExpense={handleAddPettyCash}
                  onDeleteExpense={handleDeletePettyCash}
                  onNavigateToPos={() => setCurrentTab('pos')}
                />
              </Suspense>
            ) : (
              <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-md">
                <Lock className="w-12 h-12 text-brand-text mx-auto" />
                <h3 className="text-base font-semibold text-ink">Akses Tip &amp; Kas Keluar Dibatasi</h3>
                <p className="text-sm text-on-surface-variant leading-relaxed font-normal">
                  Menu ini hanya tersedia untuk peran <strong className="font-semibold">Owner/Manager</strong> dan <strong className="font-semibold">Kasir/Front Desk</strong>.
                </p>
              </div>
            )
          )}

          {currentTab === 'history' && (
            userRole !== 'Terapis' ? (
              <Suspense fallback={
                <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-md">
                  <div className="w-8 h-8 border-4 border-[#0089CB] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-on-surface-variant font-semibold">Memuat Riwayat Transaksi...</p>
                </div>
              }>
                <TodayTransactionsView
                  treatments={treatments}
                  therapists={therapists}
                  customers={customers}
                  activeShift={activeShift}
                  isOnline={isOnline}
                  userRole={userRole}
                  onOpenSettings={() => setCurrentTab('settings')}
                />
              </Suspense>
            ) : (
              <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-md">
                <Lock className="w-12 h-12 text-brand-text mx-auto" />
                <h3 className="text-base font-semibold text-ink">Riwayat Transaksi Terkunci</h3>
                <p className="text-sm text-on-surface-variant leading-relaxed font-normal">
                  Hanya peran <strong className="font-semibold">Owner/Manager</strong> atau <strong className="font-semibold">Kasir/Front Desk</strong> yang dapat melihat riwayat transaksi dan mencetak ulang nota.
                </p>
              </div>
            )
          )}

          {currentTab === 'walkin' && (
            <Suspense fallback={
              <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-md">
                <div className="w-8 h-8 border-4 border-[#0089CB] border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs text-on-surface-variant font-semibold">Memuat Papan Antrean...</p>
              </div>
            }>
              <WalkinQueueView
                entries={walkinQueue}
                appointments={appointments}
                therapists={therapists}
                treatments={treatments}
                onAssignToChair={handleAssignWalkinToChair}
                onCancelWalkin={handleCancelWalkin}
                onSettleWalkin={handleSettleWalkin}
                onCompleteWalkin={handleCompleteWalkin}
                onSettleAppointment={handleSettleAppointment}
                onCompleteAppointment={handleCompleteAppointment}
                userRole={userRole}
              />
            </Suspense>
          )}

          {currentTab === 'appointments' && (
            <Suspense fallback={
              <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-md">
                <div className="w-8 h-8 border-4 border-[#0089CB] border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs text-on-surface-variant font-semibold">Memuat Jadwal Booking...</p>
              </div>
            }>
              <AppointmentsView 
                appointments={appointments} 
                walkinEntries={walkinQueue}
                customers={customers}
                treatments={treatments.filter(t => t.item_type !== 'product')}
                therapistList={therapists}
                onAddAppointment={handleAddAppointment}
                onSettleAppointment={handleSettleAppointment}
                onCompleteAppointment={handleCompleteAppointment}
                onCancelAppointment={handleCancelAppointment}
                userRole={userRole}
              />
            </Suspense>
          )}
 
          {currentTab === 'users' && (
            userRole === 'Owner/Manager' ? (
              <Suspense fallback={
                <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-md">
                  <div className="w-8 h-8 border-4 border-[#0089CB] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-on-surface-variant font-semibold">Memuat Manajemen Staf...</p>
                </div>
              }>
                <UserManagementView 
                  therapists={therapists}
                  onAddTherapist={handleAddTherapist}
                  onUpdateTherapist={handleUpdateTherapist}
                  isOnline={isOnline}
                />
              </Suspense>
            ) : (
              <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-md">
                <Lock className="w-12 h-12 text-brand-text mx-auto" />
                <h3 className="text-base font-semibold text-ink">Akses Dibatasi</h3>
                <p className="text-sm text-on-surface-variant leading-relaxed font-normal">
                  Hanya pengguna dengan peran <strong className="font-semibold">Owner/Manager</strong> yang diizinkan untuk mengelola akun staff.
                </p>
              </div>
            )
          )}

          {currentTab === 'settings' && (
            <div className="space-y-6 max-w-3xl anim-fade-in" id="settings-tab">
              <div className="border-b border-outline-variant pb-4">
                <h2 className="text-xl font-bold text-ink font-display flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-brand-text" />
                  System Settings
                </h2>
                <p className="text-xs font-medium text-ink-muted mt-1">Configure offline preferences, view local IndexedDB queues, and inspect Supabase trigger configurations.</p>
              </div>

              {/* Keamanan Void — PIN Owner (khusus Owner/Manager) */}
              {userRole === 'Owner/Manager' && (
                <Suspense fallback={null}>
                  <OwnerPinSettingsCard isOnline={isOnline} />
                </Suspense>
              )}

              {/* Network, Role and General System state card */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                <div className="bg-surface border border-border rounded-xl p-6 shadow-sm space-y-4">
                  <h3 className="text-sm font-semibold text-ink">Status Sinkronisasi Lokal</h3>
                  
                  <div className="flex justify-between items-center p-3 bg-surface-container rounded-lg border border-outline-variant/50">
                    <span className="text-xs font-semibold">Status Jaringan:</span>
                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${isOnline ? 'bg-success-soft text-success-ink border-success-border' : 'bg-danger-soft text-danger-ink border-danger-border'}`}>
                      {isOnline ? 'ONLINE (Direct)' : 'OFFLINE (Queued)'}
                    </span>
                  </div>

                  <div className="flex justify-between items-center p-3 bg-surface-container rounded-lg border border-outline-variant/50">
                    <span className="text-xs font-semibold">Antrean Mutasi Terenkripsi:</span>
                    <span className="text-xs font-bold text-ink">{pendingSyncCount} Record</span>
                  </div>

                  <div className="flex justify-between items-center p-3 bg-surface-container rounded-lg border border-outline-variant/50">

                  </div>

                  {!isOnline && (
                    <button 
                      onClick={() => setIsOnline(true)}
                      className="w-full bg-primary-container text-on-primary-container py-2.5 rounded-lg text-xs font-bold hover:bg-opacity-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Paksa Hubungkan ke Supabase (FIFO Sync)
                    </button>
                  )}
                </div>

                <div className="bg-surface border border-border rounded-xl p-6 shadow-sm space-y-4 flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">Kategori Keanggotaan (Loyalty Tiers)</h3>
                    <p className="text-sm text-on-surface-variant leading-relaxed mt-2 font-normal">
                      Otomatisasi dijalankan di server Supabase via database trigger dari tabel <code>transactions</code> ketika berstatus **'Done'**:
                    </p>
                    <ul className="text-sm mt-3 space-y-2 list-disc list-inside font-normal text-on-surface-variant">
                      <li><strong className="font-semibold text-ink">Silver:</strong> Default tanpa minimal kriteria</li>
                      <li><strong className="font-semibold text-brand-text">Gold:</strong> Belanja &gt; Rp 2.000.000 ATAU &gt; 10 kunjungan</li>
                      <li><strong className="font-semibold text-ink">Platinum:</strong> Belanja &gt; Rp 5.000.000 ATAU &gt; 25 kunjungan</li>
                    </ul>
                  </div>

                  <div className="bg-zinc-900 text-stone-200 text-xs font-mono p-2 rounded-lg leading-relaxed mt-2 max-h-24 overflow-y-auto">
                    -- Supabase Trigger code in triggers.sql<br />
                    CREATE TRIGGER trg_on_transaction_finished<br />
                    AFTER INSERT OR UPDATE ON transactions...
                  </div>
                </div>

              </div>

              {/* Kartu Integrasi PWA */}
              <div className="bg-surface border border-border rounded-xl p-6 shadow-sm space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-brand-soft flex items-center justify-center border border-border-brand-soft">
                    <Download className="w-4 h-4 text-ink-accent" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-ink">Aplikasi Native Desktop &amp; Mobile (PWA)</h3>
                    <p className="text-[11px] font-medium text-ink-muted mt-0.5">Jalankan Goat Barber langsung dari layar utama untuk kemudahan akses offline.</p>
                  </div>
                </div>

                {installed ? (
                  <div className="bg-success-soft border border-success-border rounded-xl p-4 flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-success-ink mt-0.5 flex-shrink-0" />
                    <div>
                      <h4 className="text-xs font-bold text-success-ink">Aplikasi Terpasang (Standalone Mode)</h4>
                      <p className="text-xs font-normal text-success-ink/90 mt-1 leading-relaxed">
                        Goat Barber saat ini berjalan sebagai aplikasi native terinstal. Anda mendapatkan performa optimal dan perlindungan sinkronisasi data offline terbaik.
                      </p>
                    </div>
                  </div>
                ) : isInstallable ? (
                  <div className="border border-border bg-surface-dim rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-ink-accent">Aplikasi Siap Diunduh</h4>
                      <p className="text-xs font-normal text-on-surface-variant leading-relaxed max-w-lg">
                        Unduh Goat Barber untuk mendapatkan shortcut di desktop komputer atau handphone Anda. Nikmati transisi layar lebih cepat dan keandalan data 100% offline.
                      </p>
                    </div>
                    <button 
                      onClick={installApp}
                      className="bg-[#0089CB] text-white hover:bg-[#006396] font-bold text-xs px-5 min-h-[48px] py-3 rounded-xl transition-all shadow-[0_4px_14px_rgba(15,23,42,0.10)] hover:shadow-[0_6px_20px_rgba(15,23,42,0.14)] flex items-center gap-2 cursor-pointer flex-shrink-0 self-stretch sm:self-auto justify-center"
                    >
                      <Download className="w-4 h-4" />
                      Pasang Aplikasi
                    </button>
                  </div>
                ) : showIOSPrompt ? (
                  <div className="border border-border bg-surface-dim rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-brand-text" />
                      <h4 className="text-xs font-bold text-ink-accent">Petunjuk Instalasi untuk iOS Safari (iPhone / iPad)</h4>
                    </div>
                    <p className="text-xs font-normal text-on-surface-variant leading-relaxed">
                      Browser iOS Safari tidak mendukung unduhan otomatis sekali klik. Silakan ikuti langkah manual berikut untuk memasang Goat Barber:
                    </p>
                    <ol className="text-xs font-normal text-on-surface-variant space-y-2 pl-4 list-decimal leading-relaxed">
                      <li>
                        Ketuk tombol <strong>Bagikan (Share)</strong> <span className="bg-surface-hover px-1.5 py-0.5 rounded border border-border text-[10px] font-mono">📥</span> atau <span className="bg-surface-hover px-1.5 py-0.5 rounded border border-border text-[10px] font-mono">⎋</span> di bar bawah Safari Anda.
                      </li>
                      <li>
                        Gulir menu bagikan ke bawah, pilih opsi <strong>"Tambahkan ke Layar Utama" (Add to Home Screen)</strong> <span className="bg-surface-hover px-1.5 py-0.5 rounded border border-border text-[10px] font-mono">＋</span>.
                      </li>
                      <li>
                        Ketuk tombol <strong>"Tambah" (Add)</strong> di sudut kanan atas layar untuk mengonfirmasi.
                      </li>
                    </ol>
                  </div>
                ) : (
                  <div className="bg-surface-dim border border-border rounded-xl p-4 flex items-start gap-3">
                    <Info className="w-5 h-5 text-ink-muted mt-0.5 flex-shrink-0" />
                    <div>
                      <h4 className="text-xs font-bold text-ink-body">PWA Didukung oleh Browser Anda</h4>
                      <p className="text-xs font-normal text-ink-body mt-1 leading-relaxed">
                        Aplikasi PWA dapat berjalan optimal di browser modern seperti Google Chrome, Microsoft Edge, Safari, dan Opera. Pastikan Anda menggunakan salah satu browser tersebut untuk memasang Goat Barber sebagai aplikasi standalone.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Detailed IndexedDB Queue Inspector Dashboard */}
              <Suspense fallback={
                <div className="bg-surface border border-border rounded-xl p-8 text-center space-y-4 shadow-md">
                  <div className="w-8 h-8 border-4 border-[#0089CB] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-on-surface-variant font-semibold">Memuat Telemetri &amp; Antrean...</p>
                </div>
              }>
                <QueueInspector userRole={userRole} />
              </Suspense>

              {/* Developer walkthrough hints */}
              <div className="bg-surface border border-border rounded-xl p-6 shadow-sm space-y-3">
                <div className="flex items-center gap-1.5 text-brand-text">
                  <Info className="w-4 h-4 text-brand-text" />
                  <span className="font-semibold text-xs uppercase tracking-wide">Developer &amp; QA Walkthrough Guide:</span>
                </div>
                <div className="text-sm font-normal text-on-surface-variant leading-relaxed space-y-1">
                  <p>1. **Uji Kasus Offline:** Matikan jaringan dengan memilih tombol **OFFLINE** di kanan atas.</p>
                  <p>2. **Proses POS Transaksi:** Pilih menu Terminal POS, isi keranjang, select Pembayaran **Opsi B (Bukti Transfer)**.</p>
                  <p>3. **Uji Komperesor Berkas:** Unggah foto acak pada input berkas. Utilitas visual akan menampilkan kompresi instan dari foto asli (misal 5MB) berukuran super kecil (112KB), di bawah batas standar **&lt; 150KB**!</p>
                  <p>4. **Selesaikan Transaksi:** Selesaikan dan cetak struk. Transaksi akan langsung masuk ke tabel IndexedDB.</p>
                  <p>5. **Kembali Online:** Klik tombol **ONLINE**. Tonton sinkronisasi FIFO instan, total omset bertambah, dan loyalty tier pemilik dihitung ulang secara otomatis berkat database triggers!</p>
                </div>
              </div>

            </div>
          )}
        </div>
      </main>

      {/* Receipts Secure Viewer Modal */}
      {isReceiptModalOpen && activeReceiptUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-[#0D2430]/60 backdrop-blur-sm" onClick={() => setIsReceiptModalOpen(false)} />
          <div className="relative bg-surface border border-border max-w-lg w-full rounded-2xl p-6 shadow-2xl overflow-hidden anim-zoom-in">
            <div className="flex justify-between items-center pb-3 border-b border-border/60">
              <h3 className="text-sm font-semibold text-ink uppercase tracking-wider font-display">Bukti Pembayaran Terverifikasi</h3>
              <button onClick={() => setIsReceiptModalOpen(false)} className="text-ink-muted hover:text-ink-body font-bold min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full hover:bg-surface-dim cursor-pointer">
                ✕
              </button>
            </div>
            <div className="mt-4 border border-outline-variant bg-surface-dim rounded-xl overflow-hidden max-h-[60vh] flex items-center justify-center">
              <img src={activeReceiptUrl} alt="Secure Receipt" className="object-contain w-full h-full max-h-[50vh]" referrerPolicy="no-referrer" />
            </div>
            <div className="mt-4 flex justify-between items-center text-xs text-on-surface-variant font-medium">
              <span>🔒 Signed URL Aktif (Kedaluwarsa 30 Menit)</span>
              <button
                onClick={() => setIsReceiptModalOpen(false)}
                className="bg-[#0089CB] text-white font-bold px-4 min-h-[48px] rounded-xl text-xs hover:opacity-90 cursor-pointer"
              >
                Tutup Viewer
              </button>
            </div>
          </div>
        </div>
      )}
      {showBottomNav && (
        <div className="fixed bottom-0 left-0 right-0 min-h-[68px] pb-[env(safe-area-inset-bottom)] bg-surface border-t border-border flex justify-around items-center z-40 shadow-lg px-2">
          <button 
            onClick={() => { setCurrentTab('pos'); setIsMobileMenuOpen(false); }}
            className={`flex flex-col items-center justify-center flex-1 min-h-[48px] py-1.5 cursor-pointer ${currentTab === 'pos' && !isMobileMenuOpen ? 'text-ink-accent font-bold' : 'text-ink-muted'}`}
          >
            <ShoppingBag className="w-5 h-5" />
            <span className="text-[11px] mt-0.5">Terminal POS</span>
          </button>
          <button 
            onClick={() => { setCurrentTab('walkin'); setIsMobileMenuOpen(false); }}
            className={`flex flex-col items-center justify-center flex-1 min-h-[48px] py-1.5 cursor-pointer ${currentTab === 'walkin' && !isMobileMenuOpen ? 'text-ink-accent font-bold' : 'text-ink-muted'}`}
          >
            <Armchair className="w-5 h-5" />
            <span className="text-[11px] mt-0.5">Antrean</span>
          </button>
          <button 
            onClick={() => { setCurrentTab('appointments'); setIsMobileMenuOpen(false); }}
            className={`flex flex-col items-center justify-center flex-1 min-h-[48px] py-1.5 cursor-pointer ${currentTab === 'appointments' && !isMobileMenuOpen ? 'text-ink-accent font-bold' : 'text-ink-muted'}`}
          >
            <Calendar className="w-5 h-5" />
            <span className="text-[11px] mt-0.5">Janji Temu</span>
          </button>
          <button 
            onClick={() => setIsMobileMenuOpen(true)}
            className={`flex flex-col items-center justify-center flex-1 min-h-[48px] py-1.5 cursor-pointer ${isMobileMenuOpen ? 'text-ink-accent font-bold' : 'text-ink-muted'}`}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[11px] mt-0.5">Lainnya</span>
          </button>
        </div>
      )}

      {/* Drawer Menu Lainnya */}
      {showBottomNav && isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/40 backdrop-blur-xs">
          <div className="absolute inset-0" onClick={() => setIsMobileMenuOpen(false)} />
          <div className="relative bg-surface rounded-t-3xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl max-h-[80dvh] max-w-2xl mx-auto w-full overflow-y-auto space-y-5">
            <div className="flex justify-between items-center pb-2 border-b border-border">
              <div className="flex items-center gap-2.5">
                <img src={goatLogo} alt="Goat Barber" className="w-7 h-7 rounded-lg object-contain bg-surface border border-border p-0.5" />
                <h3 className="text-sm font-bold text-ink uppercase tracking-wider">Goat Barber Menu</h3>
              </div>
              <button onClick={() => setIsMobileMenuOpen(false)} className="text-ink-muted hover:text-ink-body font-bold min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full hover:bg-surface-dim cursor-pointer">✕</button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              {userRole === 'Owner/Manager' && (
                <button 
                  onClick={() => { setCurrentTab('dashboard'); setIsMobileMenuOpen(false); }}
                  className={`flex items-center gap-3 p-3.5 min-h-[52px] border rounded-2xl cursor-pointer ${currentTab === 'dashboard' ? 'bg-brand-soft border-border-brand-soft text-ink-accent font-bold' : 'border-border text-ink-body hover:bg-surface-dim'}`}
                >
                  <LayoutDashboard className="w-4 h-4 text-brand-text" />
                  <span>Dashboard</span>
                </button>
              )}
              {userRole !== 'Terapis' && (
                <button 
                  onClick={() => { setCurrentTab('history'); setIsMobileMenuOpen(false); }}
                  className={`flex items-center gap-3 p-3.5 min-h-[52px] border rounded-2xl cursor-pointer ${currentTab === 'history' ? 'bg-brand-soft border-border-brand-soft text-ink-accent font-bold' : 'border-border text-ink-body hover:bg-surface-dim'}`}
                >
                  <Receipt className="w-4 h-4 text-brand-text" />
                  <span>Riwayat Hari Ini</span>
                </button>
              )}
              {userRole !== 'Terapis' && (
                <button 
                  onClick={() => { setCurrentTab('ledger'); setIsMobileMenuOpen(false); }}
                  className={`flex items-center gap-3 p-3.5 min-h-[52px] border rounded-2xl cursor-pointer ${currentTab === 'ledger' ? 'bg-brand-soft border-border-brand-soft text-ink-accent font-bold' : 'border-border text-ink-body hover:bg-surface-dim'}`}
                >
                  <Wallet className="w-4 h-4 text-brand-text" />
                  <span>Tip &amp; Kas Keluar</span>
                </button>
              )}
              {userRole === 'Owner/Manager' && (
                <button 
                  onClick={() => { setCurrentTab('reports'); setIsMobileMenuOpen(false); }}
                  className={`flex items-center gap-3 p-3.5 min-h-[52px] border rounded-2xl cursor-pointer ${currentTab === 'reports' ? 'bg-brand-soft border-border-brand-soft text-ink-accent font-bold' : 'border-border text-ink-body hover:bg-surface-dim'}`}
                >
                  <FileSpreadsheet className="w-4 h-4 text-brand-text" />
                  <span>Laporan &amp; Shift</span>
                </button>
              )}
              <button 
                onClick={() => { setCurrentTab('customers'); setIsMobileMenuOpen(false); }}
                className={`flex items-center gap-3 p-3.5 min-h-[52px] border rounded-2xl cursor-pointer ${currentTab === 'customers' ? 'bg-brand-soft border-border-brand-soft text-ink-accent font-bold' : 'border-border text-ink-body hover:bg-surface-dim'}`}
              >
                <Users className="w-4 h-4 text-brand-text" />
                <span>Pelanggan</span>
              </button>
              <button 
                onClick={() => { setCurrentTab('catalog'); setIsMobileMenuOpen(false); }}
                className={`flex items-center gap-3 p-3.5 min-h-[52px] border rounded-2xl cursor-pointer ${currentTab === 'catalog' ? 'bg-brand-soft border-border-brand-soft text-ink-accent font-bold' : 'border-border text-ink-body hover:bg-surface-dim'}`}
              >
                <Bookmark className="w-4 h-4 text-brand-text" />
                <span>Katalog Layanan</span>
              </button>
              {userRole === 'Owner/Manager' && (
                <button 
                  onClick={() => { setCurrentTab('users'); setIsMobileMenuOpen(false); }}
                  className={`flex items-center gap-3 p-3.5 min-h-[52px] border rounded-2xl cursor-pointer ${currentTab === 'users' ? 'bg-brand-soft border-border-brand-soft text-ink-accent font-bold' : 'border-border text-ink-body hover:bg-surface-dim'}`}
                >
                  <Users className="w-4 h-4 text-brand-text" />
                  <span>Manajemen Staf</span>
                </button>
              )}
              <button 
                onClick={() => { setCurrentTab('settings'); setIsMobileMenuOpen(false); }}
                className={`flex items-center gap-3 p-3.5 min-h-[52px] border rounded-2xl cursor-pointer ${currentTab === 'settings' ? 'bg-brand-soft border-border-brand-soft text-ink-accent font-bold' : 'border-border text-ink-body hover:bg-surface-dim'}`}
              >
                <Settings className="w-4 h-4 text-brand-text" />
                <span>Pengaturan</span>
              </button>
            </div>

            <div className="border-t border-border pt-4 flex flex-col gap-3.5">
              <div className="flex items-center gap-3 bg-surface-dim p-3 rounded-2xl border border-border">
                <div className="w-8 h-8 rounded-lg bg-[#0089CB] flex items-center justify-center text-white"><User className="w-4 h-4" /></div>
                <div>
                  <span className="text-xs font-bold text-ink-accent block leading-tight">{currentUser.nama_lengkap}</span>
                  <span className="text-[9px] font-bold text-ink-muted block uppercase mt-0.5">{userRole}</span>
                </div>
              </div>
              <button 
                onClick={() => { handleLogout(); setIsMobileMenuOpen(false); }}
                className="w-full min-h-[48px] py-3 bg-danger-soft text-danger-ink border border-danger-border hover:opacity-90 font-bold rounded-2xl text-xs flex justify-center items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Keluar Sistem
              </button>
            </div>
          </div>
        </div>
      )}
      <UpdateNotificationBanner />
    </div>
  );
}
