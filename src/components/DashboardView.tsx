import { useState, useMemo } from 'react';
import { 
  TrendingUp, 
  TrendingDown,
  Wallet, 
  Receipt, 
  MoreHorizontal, 
  Info, 
  Activity,
  Award,
  CalendarDays,
  Users,
  ShieldAlert,
  ShieldCheck,
  Shield,
  Clock,
  Lock,
  Unlock,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Database,
  RefreshCw,
  UserCheck,
  CheckCircle2,
  Scissors
} from 'lucide-react';
import CloseShiftModal from './CloseShiftModal';
import Pagination, { paginateItems } from './Pagination';
import { BarberTip, PettyCashExpense, Therapist } from '../types';
import { summarizeBarberTips, summarizePettyCash } from '../utils/cashLedger';
import {
  CommissionPeriod,
  SelectorOfflineQueueItem,
  SelectorOnlineTransaction,
  selectBarberCommissionReport
} from '../utils/dashboardSelectors';

interface DashboardViewProps {
  userRole: 'Owner/Manager' | 'Kasir/Front Desk' | 'Terapis';
  syncStatus?: 'HEALTHY' | 'WARNING' | 'CRITICAL';
  queueCount?: number;
  totalSalesToday?: number;
  successTransactionsCount?: number;
  yesterdaySales?: number;
  yesterdayTransactionsCount?: number;
  guestRatio?: number;
  topServices?: Array<{
    name: string;
    percentage: number;
    count: number;
    color: string;
    textClass: string;
  }>;
  activityData?: Array<{
    label: string;
    value: number;
    raw: string;
    peak?: boolean;
  }>;
  averageTicketSize?: number;
  paymentMethodSplits?: { Cash: number; QRIS: number; BankTransfer: number };
  membershipTierCounts?: { Platinum: number; Gold: number; Silver: number };
  shiftSummary?: {
    id?: string;
    operatorName: string;
    shiftStatus: 'Open' | 'Closed';
    startingCash: number;
    cashSales?: number;
    pettyCashOut?: number;
    expectedCash: number;
    shiftDuration: string;
  };
  bookingStats?: {
    total: number;
    done: number;
    inProgress: number;
    scheduled: number;
  };
  systemDiagnostics?: any | null;
  safeModeViewModel?: {
    isSafeModeActive: boolean;
    degradedBannerMessage: string;
  };
  isOnline?: boolean;
  hybridRevenue?: {
    finalRevenueSeries: Array<{ date: string; total: number }>;
    serverRevenueSeries: Array<{ date: string; total: number }>;
    offlineDeltaSeries: Array<{ date: string; total: number }>;
    conflictResolutionLog: Array<{ type: string; message: string; timestamp: string }>;
  };
  therapists?: Therapist[];
  commissionTxs?: SelectorOnlineTransaction[];
  offlineQueue?: SelectorOfflineQueueItem[];
  barberTips?: BarberTip[];
  pettyCashExpenses?: PettyCashExpense[];
  onOpenLedger?: () => void;
  onOpenReports?: () => void;
}

function getISOWeekString(dateStr: string): string {
  const parts = dateStr.split('-');
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  
  const target = new Date(year, month, day);
  const dayNum = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNum + 3);
  const firstThursday = target.getTime();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay()) + 7) % 7);
  }
  const weekNum = 1 + Math.ceil((firstThursday - target.getTime()) / 604800000);
  const weekYear = new Date(firstThursday).getFullYear();
  return `${weekYear}-W${weekNum.toString().padStart(2, '0')}`;
}

export default function DashboardView({ 
  userRole,
  syncStatus = 'HEALTHY',
  queueCount = 0,
  totalSalesToday = 0,
  successTransactionsCount = 0,
  yesterdaySales = 0,
  yesterdayTransactionsCount = 0,
  guestRatio = 0,
  topServices = [],
  activityData = [],
  averageTicketSize = 0,
  paymentMethodSplits = { Cash: 0, QRIS: 0, BankTransfer: 0 },
  membershipTierCounts = { Platinum: 0, Gold: 0, Silver: 0 },
  shiftSummary = {
    id: undefined,
    operatorName: '',
    shiftStatus: 'Closed',
    startingCash: 0,
    expectedCash: 0,
    shiftDuration: '00:00'
  },
  bookingStats = {
    total: 0,
    done: 0,
    inProgress: 0,
    scheduled: 0
  },
  systemDiagnostics = null,
  safeModeViewModel = {
    isSafeModeActive: false,
    degradedBannerMessage: ''
  },
  isOnline = true,
  hybridRevenue = {
    finalRevenueSeries: [],
    serverRevenueSeries: [],
    offlineDeltaSeries: [],
    conflictResolutionLog: []
  },
  therapists = [],
  commissionTxs = [],
  offlineQueue = [],
  barberTips = [],
  pettyCashExpenses = [],
  onOpenLedger,
  onOpenReports
}: DashboardViewProps) {
  const {
    finalRevenueSeries = [],
    serverRevenueSeries = [],
    offlineDeltaSeries = [],
    conflictResolutionLog = []
  } = hybridRevenue;

  // Dynamic Growth Calculations
  const revenueGrowthPercentage = useMemo(() => {
    if (yesterdaySales === 0) {
      return totalSalesToday > 0 ? 100.0 : 0.0;
    }
    return ((totalSalesToday - yesterdaySales) / yesterdaySales) * 100;
  }, [totalSalesToday, yesterdaySales]);

  const transactionGrowthDiff = useMemo(() => {
    return successTransactionsCount - yesterdayTransactionsCount;
  }, [successTransactionsCount, yesterdayTransactionsCount]);


  const [hoveredSlice, setHoveredSlice] = useState<number | null>(null);
  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);
  const [isSystemDiagnosticsOpen, setIsSystemDiagnosticsOpen] = useState(false);
  const [timeScale, setTimeScale] = useState<'keseluruhan' | 'harian' | 'mingguan' | 'bulanan' | 'tahunan'>('keseluruhan');
  const [commissionPeriod, setCommissionPeriod] = useState<CommissionPeriod>('today');
  const [commissionPage, setCommissionPage] = useState(1);

  const commissionReport = useMemo(
    () => selectBarberCommissionReport(therapists, commissionTxs, offlineQueue, commissionPeriod),
    [therapists, commissionTxs, offlineQueue, commissionPeriod]
  );

  const paginatedCommission = useMemo(
    () => paginateItems(commissionReport.rows, commissionPage, 10),
    [commissionReport.rows, commissionPage]
  );

  // 1. Generate scale dataset dynamically based on selected timeScale using actual transaction data
  const activeScaleData = useMemo(() => {
    if (timeScale === 'harian') {
      // Daily: Use hourly activityData representing time of day
      return activityData.map(item => ({
        label: item.label,
        value: item.value,
        raw: item.value >= 1000000 
          ? `Rp ${(item.value / 1000000).toFixed(1).replace('.0', '')} jt`
          : item.value >= 1000 
            ? `Rp ${(item.value / 1000).toFixed(0)}K` 
            : `Rp ${item.value}`
      }));
    }

    if (timeScale === 'mingguan') {
      // Weekly: Group the current week's dates (Monday to Sunday) in Asia/Jakarta timezone
      const weekDates = (() => {
        const formatter = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });
        const parts = formatter.formatToParts(new Date());
        const m = parts.find(p => p.type === 'month')!.value;
        const d = parts.find(p => p.type === 'day')!.value;
        const y = parts.find(p => p.type === 'year')!.value;
        
        const today = new Date(`${y}-${m}-${d}T00:00:00`);
        const day = today.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
        const diff = today.getDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(today);
        monday.setDate(diff);
        
        const dates: string[] = [];
        for (let i = 0; i < 7; i++) {
          const current = new Date(monday);
          current.setDate(monday.getDate() + i);
          const yr = current.getFullYear();
          const mo = (current.getMonth() + 1).toString().padStart(2, '0');
          const da = current.getDate().toString().padStart(2, '0');
          dates.push(`${yr}-${mo}-${da}`);
        }
        return dates;
      })();

      const revenueMap: Record<string, number> = {};
      finalRevenueSeries.forEach(item => {
        revenueMap[item.date] = item.total;
      });

      const DAY_LABELS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
      return weekDates.map((dateStr, idx) => {
        const total = revenueMap[dateStr] || 0;
        return {
          label: DAY_LABELS[idx],
          value: total,
          raw: total >= 1000000 
            ? `Rp ${(total / 1000000).toFixed(1).replace('.0', '')} jt`
            : total >= 1000 
              ? `Rp ${(total / 1000).toFixed(0)}K` 
              : `Rp ${total}`
        };
      });
    }

    if (timeScale === 'bulanan') {
      // Monthly: YYYY-MM
      const monthMap: Record<string, number> = {};
      finalRevenueSeries.forEach(item => {
        const monthStr = item.date.slice(0, 7); // YYYY-MM
        monthMap[monthStr] = (monthMap[monthStr] || 0) + item.total;
      });

      const sortedMonths = Object.entries(monthMap).sort((a, b) => a[0].localeCompare(b[0]));
      const last6Months = sortedMonths.slice(-6);

      const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
      return last6Months.map(([month, total]) => {
        const [yr, mo] = month.split('-');
        const monthLabel = `${MONTH_LABELS[parseInt(mo, 10) - 1]} '${yr.slice(2)}`;
        return {
          label: monthLabel,
          value: total,
          raw: total >= 1000000 
            ? `Rp ${(total / 1000000).toFixed(1).replace('.0', '')} jt`
            : total >= 1000 
              ? `Rp ${(total / 1000).toFixed(0)}K` 
              : `Rp ${total}`
        };
      });
    }

    if (timeScale === 'tahunan') {
      // Yearly: YYYY
      const yearMap: Record<string, number> = {};
      finalRevenueSeries.forEach(item => {
        const yearStr = item.date.slice(0, 4); // YYYY
        yearMap[yearStr] = (yearMap[yearStr] || 0) + item.total;
      });

      const sortedYears = Object.entries(yearMap).sort((a, b) => a[0].localeCompare(b[0]));

      return sortedYears.map(([yr, total]) => ({
        label: yr,
        value: total,
        raw: total >= 1000000 
          ? `Rp ${(total / 1000000).toFixed(1).replace('.0', '')} jt`
          : total >= 1000 
            ? `Rp ${(total / 1000).toFixed(0)}K` 
            : `Rp ${total}`
      }));
    }

    // timeScale === 'keseluruhan' (default)
    const yearMap: Record<string, number> = {};
    finalRevenueSeries.forEach(item => {
      const yearStr = item.date.slice(0, 4);
      yearMap[yearStr] = (yearMap[yearStr] || 0) + item.total;
    });

    const currentYear = new Date().getFullYear();
    const years = [
      (currentYear - 3).toString(),
      (currentYear - 2).toString(),
      (currentYear - 1).toString(),
      currentYear.toString()
    ];

    return years.map(yr => {
      const total = yearMap[yr] || 0;
      return {
        label: yr,
        value: total,
        raw: total >= 1000000 
          ? `Rp ${(total / 1000000).toFixed(1).replace('.0', '')} jt`
          : total >= 1000 
            ? `Rp ${(total / 1000).toFixed(0)}K` 
            : `Rp ${total}`
      };
    });
  }, [timeScale, finalRevenueSeries, activityData]);

  // 2. Check if there is data
  const hasRevenueData = useMemo(() => {
    return Array.isArray(activeScaleData) && activeScaleData.some(d => d.value > 0);
  }, [activeScaleData]);

  // 3. Calculate coordinates for line chart
  const lineChartPoints = useMemo(() => {
    if (!hasRevenueData || !activeScaleData || activeScaleData.length === 0) return { path: '', area: '', points: [] };
    
    const maxVal = Math.max(...activeScaleData.map(d => d.value), 1);
    const svgWidth = 500;
    const svgHeight = 130;
    const paddingLeft = 50;
    const paddingRight = 15;
    const paddingTop = 15;
    const paddingBottom = 20;

    const chartWidth = svgWidth - paddingLeft - paddingRight;
    const chartHeight = svgHeight - paddingTop - paddingBottom;
    const len = activeScaleData.length;

    const points = activeScaleData.map((bar, i) => {
      const x = len > 1 ? paddingLeft + (i / (len - 1)) * chartWidth : paddingLeft + chartWidth / 2;
      const y = paddingTop + chartHeight - (bar.value / maxVal) * chartHeight;
      return { x, y, raw: bar.raw, label: bar.label, value: bar.value };
    });

    // Generate SVG path d string
    const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    
    // Generate SVG area path string
    const areaD = `${pathD} L ${points[len - 1].x.toFixed(1)} ${(paddingTop + chartHeight).toFixed(1)} L ${points[0].x.toFixed(1)} ${(paddingTop + chartHeight).toFixed(1)} Z`;

    return { path: pathD, area: areaD, points };
  }, [activeScaleData, hasRevenueData]);

  // 4. Trend Direction calculation
  const revenueTrend = useMemo(() => {
    if (!hasRevenueData || !activeScaleData || activeScaleData.length < 2) return 'Stable';
    const values = activeScaleData.map(d => d.value);
    const half = Math.floor(values.length / 2);
    const firstHalf = values.slice(0, half);
    const secondHalf = values.slice(half);
    
    const avgFirst = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
    const avgSecond = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
    
    if (avgSecond > avgFirst * 1.05) return 'Up';
    if (avgSecond < avgFirst * 0.95) return 'Down';
    return 'Stable';
  }, [activeScaleData, hasRevenueData]);

  const maxRevenueValue = useMemo(() => {
    if (!activeScaleData || activeScaleData.length === 0) return 0;
    return Math.max(...activeScaleData.map(d => d.value), 0);
  }, [activeScaleData]);

  const formatYLabel = (val: number) => {
    if (val >= 1000000) return `Rp ${(val / 1000000).toFixed(1).replace('.0', '')} jt`;
    if (val >= 1000) return `Rp ${(val / 1000).toFixed(0)}K`;
    return `Rp ${val}`;
  };

  const trendBadge = useMemo(() => {
    if (revenueTrend === 'Up') {
      return (
        <span className="bg-success-soft border border-success-border text-success-ink text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-0.5 font-mono uppercase tracking-wide">
          ▲ Tren: Meningkat
        </span>
      );
    }
    if (revenueTrend === 'Down') {
      return (
        <span className="bg-danger-soft border border-danger-border text-danger-ink text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-0.5 font-mono uppercase tracking-wide">
          ▼ Tren: Menurun
        </span>
      );
    }
    return (
      <span className="bg-surface-dim border border-border text-ink-body text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-0.5 font-mono uppercase tracking-wide">
        ■ Tren: Stabil
      </span>
    );
  }, [revenueTrend]);

  // SVG Chart Dimensions & Computations
  const size = 160;
  const strokeWidth = 16;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Compute offset for donut slices
  let accumulatedPercentage = 0;

  // Sync status configuration mapping
  const syncStatusConfig = {
    HEALTHY: {
      bg: 'bg-success-soft border-success-border border-l-green-500 text-ink',
      icon: <ShieldCheck className="w-5 h-5 text-success-ink" />,
      title: 'Sistem Sinkronisasi Sehat',
      desc: 'Semua transaksi offline berhasil terunggah. Cloud database terintegrasi sempurna.'
    },
    WARNING: {
      bg: 'bg-warning-soft border-warning-border border-l-amber-500 text-ink',
      icon: <Shield className="w-5 h-5 text-warning-ink animate-pulse" />,
      title: 'Menunggu Sinkronisasi',
      desc: `Sistem sedang offline atau terdapat ${queueCount} transaksi antrean lokal menunggu konektivitas pulih.`
    },
    CRITICAL: {
      bg: 'bg-danger-soft border-danger-border border-l-rose-500 text-ink',
      icon: <ShieldAlert className="w-5 h-5 text-danger-ink animate-bounce" />,
      title: 'Butuh Tindakan SRE',
      desc: 'Terdapat transaksi gagal (Quarantined / DLQ) yang membutuhkan perhatian Administrator sistem.'
    }
  }[syncStatus] || {
    bg: 'bg-surface-dim border-border border-l-border text-ink',
    icon: <Info className="w-5 h-5 text-ink-body font-semibold" />,
    title: 'Status Sinkronisasi',
    desc: 'Memuat status sinkronisasi sistem...'
  };

  return (
    <div className="space-y-6 font-sans bg-background" id="dashboard-view">
      
      {/* ── Page Header ── */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-extrabold text-ink-accent tracking-tight">Dashboard</h2>
          <p className="text-[11px] font-bold text-brand-text uppercase tracking-widest mt-0.5">Goat Barber &bull; Barber &amp; Haircare</p>
        </div>
        <div className="flex items-center gap-2 bg-surface border border-border rounded-full px-3 py-1.5 shadow-[0_2px_8px_rgba(15,23,42,0.05)]">
          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${isOnline ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
          <span className="text-[11px] font-bold uppercase tracking-wider text-ink-body">
            {isOnline ? 'Supabase Terhubung' : 'Mode Offline'}
          </span>
        </div>
      </div>
      
      {/* ── Safe Mode Banner ── */}
      {safeModeViewModel.isSafeModeActive && (
        <div className="bg-red-600 text-white font-semibold text-xs px-6 py-4 rounded-2xl flex items-center gap-3 shadow-[0_4px_16px_rgba(220,38,38,0.30)] select-none animate-pulse">
          <ShieldAlert className="w-5 h-5 text-white flex-shrink-0" />
          <div className="flex-1">
            <span className="uppercase tracking-widest block font-bold text-[10px]">SAFE MODE ACTIVE</span>
            <p className="font-normal text-xs mt-0.5">{safeModeViewModel.degradedBannerMessage}</p>
          </div>
        </div>
      )}

      {/* ────────────────── 1. KPI ROW ────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        
        {/* KPI 1: Daily Revenue */}
        <div className="bg-surface rounded-2xl p-5 border border-border shadow-[0_2px_8px_rgba(15,23,42,0.05)] flex flex-col gap-3 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(15,23,42,0.08)] transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-ink-muted uppercase tracking-widest">Pendapatan Hari Ini</span>
            <div className="w-7 h-7 rounded-lg bg-brand-soft flex items-center justify-center">
              <TrendingUp className="w-3.5 h-3.5 text-ink-accent" />
            </div>
          </div>
          <div className="text-xl font-extrabold text-ink-accent tracking-tight leading-none">
            Rp {totalSalesToday.toLocaleString('id-ID')}
          </div>
          {revenueGrowthPercentage > 0 ? (
            <span className="text-[10px] font-semibold text-success-ink flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-success-ink" /> +{revenueGrowthPercentage.toFixed(1)}% dari kemarin
            </span>
          ) : revenueGrowthPercentage < 0 ? (
            <span className="text-[10px] font-semibold text-danger-ink flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5 text-danger-ink" /> {revenueGrowthPercentage.toFixed(1)}% dari kemarin
            </span>
          ) : (
            <span className="text-[10px] font-semibold text-ink-muted flex items-center gap-1">
              <Activity className="w-3.5 h-3.5 text-ink-muted" /> +0% dari kemarin
            </span>
          )}
        </div>

        {/* KPI 2: Transaction Count */}
        <div className="bg-surface rounded-2xl p-5 border border-border shadow-[0_2px_8px_rgba(15,23,42,0.05)] flex flex-col gap-3 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(15,23,42,0.08)] transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-ink-muted uppercase tracking-widest">Total Transaksi</span>
            <div className="w-7 h-7 rounded-lg bg-brand-soft flex items-center justify-center">
              <Receipt className="w-3.5 h-3.5 text-ink-accent" />
            </div>
          </div>
          <div className="text-xl font-extrabold text-ink-accent tracking-tight leading-none">
            {successTransactionsCount}
          </div>
          {transactionGrowthDiff > 0 ? (
            <span className="text-[10px] font-semibold text-success-ink flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-success-ink" /> +{transactionGrowthDiff} kemarin
            </span>
          ) : transactionGrowthDiff < 0 ? (
            <span className="text-[10px] font-semibold text-danger-ink flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5 text-danger-ink" /> {transactionGrowthDiff} kemarin
            </span>
          ) : (
            <span className="text-[10px] font-semibold text-ink-muted flex items-center gap-1">
              <Activity className="w-3.5 h-3.5 text-ink-muted" /> +0 kemarin
            </span>
          )}
        </div>

        {/* KPI 3: Average Ticket */}
        <div className="bg-surface rounded-2xl p-5 border border-border shadow-[0_2px_8px_rgba(15,23,42,0.05)] flex flex-col gap-3 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(15,23,42,0.08)] transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-ink-muted uppercase tracking-widest">Rata-rata Kunjungan</span>
            <div className="w-7 h-7 rounded-lg bg-brand-soft flex items-center justify-center">
              <Wallet className="w-3.5 h-3.5 text-ink-accent" />
            </div>
          </div>
          <div className="text-xl font-extrabold text-ink-accent tracking-tight leading-none">
            Rp {averageTicketSize.toLocaleString('id-ID')}
          </div>
          <span className="text-[10px] font-semibold text-ink-muted">
            Per sesi checkout
          </span>
        </div>

        {/* KPI 4: Queue Health */}
        <div className="bg-surface rounded-2xl p-5 border border-border shadow-[0_2px_8px_rgba(15,23,42,0.05)] flex flex-col gap-3 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(15,23,42,0.08)] transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-ink-muted uppercase tracking-widest">Antrean Mutasi</span>
            <div className="w-7 h-7 rounded-lg bg-brand-soft flex items-center justify-center">
              <Database className="w-3.5 h-3.5 text-ink-accent" />
            </div>
          </div>
          <div className="text-xl font-extrabold text-ink-accent tracking-tight leading-none">
            {queueCount > 0 ? `${queueCount}` : '0'}
          </div>
          <span className={`text-[10px] font-bold flex items-center gap-1 ${
            syncStatus === 'HEALTHY' ? 'text-success-ink' :
            syncStatus === 'WARNING' ? 'text-warning-ink' : 'text-danger-ink'
          }`}>
            {syncStatus === 'HEALTHY' ? '● Sync Sehat' :
             syncStatus === 'WARNING' ? '▲ Menunggu Sync' : '■ Perlu Tindakan'}
          </span>
        </div>

        {/* KPI 5: Active Shift */}
        <div className="bg-surface rounded-2xl p-5 border border-border shadow-[0_2px_8px_rgba(15,23,42,0.05)] flex flex-col gap-3 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(15,23,42,0.08)] transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-ink-muted uppercase tracking-widest">Shift Aktif</span>
            <div className="w-7 h-7 rounded-lg bg-brand-soft flex items-center justify-center">
              <Clock className="w-3.5 h-3.5 text-ink-accent" />
            </div>
          </div>
          <div className="text-base font-extrabold text-ink-accent truncate leading-none">
            {shiftSummary.shiftStatus === 'Open' ? shiftSummary.operatorName : 'Tutup'}
          </div>
          <span className="text-[10px] font-bold text-brand-text font-mono">
            {shiftSummary.shiftStatus === 'Open' ? `⏱ ${shiftSummary.shiftDuration}` : 'Tidak ada shift'}
          </span>
        </div>

      </div>

      {/* ────────────────── 2. REVENUE & PERFORMANCE ANALYTICS ────────────────── */}
      {userRole === 'Owner/Manager' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Revenue Trend Line Chart */}
          <div className="lg:col-span-2 bg-surface rounded-2xl p-6 border border-border shadow-[0_2px_8px_rgba(15,23,42,0.05)] flex flex-col justify-between min-h-[350px]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-brand-text" />
                <h3 className="text-sm font-bold text-ink-accent">
                  {timeScale === 'keseluruhan' ? 'Grafik Pendapatan' :
                   timeScale === 'harian' ? 'Grafik Pendapatan Hari Ini' :
                   timeScale === 'mingguan' ? 'Grafik Pendapatan Minggu Ini' :
                   timeScale === 'bulanan' ? 'Grafik Pendapatan Bulanan' :
                   'Grafik Pendapatan Tahunan'}
                </h3>
              </div>
              
              <div className="flex items-center gap-2 flex-wrap">
                {trendBadge}
                <div className="flex bg-brand-soft p-0.5 rounded-lg border border-border-brand-soft overflow-x-auto max-w-full">
                  {(['keseluruhan', 'harian', 'mingguan', 'bulanan', 'tahunan'] as const).map((scale) => (
                    <button
                      key={scale}
                      onClick={() => setTimeScale(scale)}
                      className={`text-[10px] font-bold px-3 min-h-[48px] rounded-md transition-all uppercase tracking-wider cursor-pointer whitespace-nowrap ${
                        timeScale === scale
                          ? 'bg-[#0089CB] text-white shadow-[0_2px_8px_rgba(15,23,42,0.14)]'
                          : 'text-ink-accent/85 hover:text-ink-accent hover:bg-surface/80'
                      }`}
                    >
                      {scale === 'keseluruhan' ? 'Semua' : scale === 'harian' ? 'Hari' : scale === 'mingguan' ? 'Minggu' : scale === 'bulanan' ? 'Bulan' : 'Tahun'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex-1 w-full h-44 pt-2 flex flex-col justify-between relative">
              {hasRevenueData ? (
                <div className="w-full h-full">
                  <svg viewBox="0 0 500 130" className="w-full h-full overflow-visible">
                    <defs>
                      <linearGradient id="revenueAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0089CB" stopOpacity="0.25" />
                        <stop offset="100%" stopColor="#0089CB" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>

                    {/* Gridlines */}
                    {[0, 0.5, 1].map((ratio, idx) => {
                      const y = 15 + ratio * 95;
                      return (
                        <g key={idx}>
                          <line 
                            x1="50" 
                            y1={y} 
                            x2="485" 
                            y2={y} 
                            stroke="var(--border-subtle)" 
                            strokeWidth="1" 
                            strokeDasharray="4,4" 
                            opacity="1"
                          />
                          <text 
                            x="45" 
                            y={y + 3} 
                            textAnchor="end" 
                            fill="var(--text-heading)" 
                            className="text-[9px] font-mono font-bold opacity-70"
                          >
                            {formatYLabel(maxRevenueValue * (1 - ratio))}
                          </text>
                        </g>
                      );
                    })}

                    {/* Shaded Area under path */}
                    <path d={lineChartPoints.area} fill="url(#revenueAreaGrad)" />

                    {/* Smooth trendline */}
                    <path 
                      d={lineChartPoints.path} 
                      fill="none" 
                      stroke="#0089CB" 
                      strokeWidth="2.5" 
                      strokeLinecap="round" 
                      strokeLinejoin="round" 
                    />

                    {/* Vertex point circles with interactive tooltips */}
                    {lineChartPoints.points.map((p, idx) => (
                      <g key={idx} className="group/dot cursor-pointer">
                        <circle 
                          cx={p.x} 
                          cy={p.y} 
                          r="3" 
                          fill="var(--bg-surface)" 
                          stroke="#0089CB" 
                          strokeWidth="2"
                          className="transition-all duration-150 group-hover/dot:fill-[#0089CB]"
                        />
                        
                        <foreignObject 
                          x={p.x - 45} 
                          y={p.y - 32} 
                          width="90" 
                          height="28" 
                          className="pointer-events-none opacity-0 group-hover/dot:opacity-100 transition-opacity duration-150 z-50 overflow-visible"
                        >
                          <div className="bg-[#006396] text-white text-[9px] px-1.5 py-0.5 rounded-lg shadow-[0_4px_12px_rgba(15,23,42,0.14)] text-center leading-none font-bold">
                            <span className="block opacity-80">{p.label}</span>
                            <span className="block mt-0.5 text-[#B9E7FE]">{p.raw}</span>
                          </div>
                        </foreignObject>
                      </g>
                    ))}

                    {/* X Axis Labels */}
                    {lineChartPoints.points.filter((_, idx) => lineChartPoints.points.length <= 8 || idx % 2 === 0).map((p, idx) => (
                      <text 
                        key={idx} 
                        x={p.x} 
                        y="125" 
                        textAnchor="middle" 
                        fill="var(--text-heading)" 
                        className="text-[9px] font-bold opacity-70"
                      >
                        {p.label}
                      </text>
                    ))}
                  </svg>
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-ink-muted text-sm space-y-2 py-10">
                  <TrendingUp className="w-8 h-8 text-zinc-300 animate-pulse" />
                  <span className="text-xs font-medium">
                    {timeScale === 'keseluruhan' ? 'Belum ada data pendapatan keseluruhan' :
                     timeScale === 'harian' ? 'Belum ada data pendapatan hari ini' :
                     timeScale === 'mingguan' ? 'Belum ada data pendapatan minggu ini' :
                     timeScale === 'bulanan' ? 'Belum ada data pendapatan bulan ini' :
                     'Belum ada data pendapatan tahun ini'}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-[10px] text-ink-accent font-medium opacity-70">
              <span>
                {timeScale === 'keseluruhan' ? 'Ikhtisar tren pendapatan tahunan keseluruhan.' :
                 timeScale === 'harian' ? 'Ikhtisar tren pendapatan kumulatif per jam.' :
                 timeScale === 'mingguan' ? 'Ikhtisar tren pendapatan harian minggu ini.' :
                 timeScale === 'bulanan' ? 'Ikhtisar tren pendapatan mingguan bulan ini.' :
                 'Ikhtisar tren pendapatan bulanan tahun ini.'}
              </span>
              <span className="text-brand-text font-bold flex items-center gap-1 uppercase">
                <Info className="w-3.5 h-3.5" /> Sync Engine Connected
              </span>
            </div>
          </div>

          {/* Donut Chart: Top Services */}
          <div className="bg-surface rounded-2xl p-6 border border-border shadow-[0_2px_8px_rgba(15,23,42,0.05)] flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-4 border-b border-border pb-3">
                <h3 className="text-sm font-bold text-ink-accent flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-brand-text" />
                  Layanan Terfavorit
                </h3>
              </div>

              <div className="flex flex-col items-center justify-center">
                <div className="relative w-36 h-36 mb-4">
                  <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="transform -rotate-90 w-full h-full">
                    <circle
                      cx={size / 2}
                      cy={size / 2}
                      r={radius}
                      fill="transparent"
                      stroke="#F0F9FE"
                      strokeWidth={strokeWidth}
                    />
                    {/* Reset accumulated percentage */}
                    {(() => { accumulatedPercentage = 0; return null; })()}
                    {topServices.map((item, idx) => {
                      const dashArray = (item.percentage / 100) * circumference;
                      const dashOffset = circumference - (accumulatedPercentage / 100) * circumference;
                      accumulatedPercentage += item.percentage;
                      
                      const isHovered = hoveredSlice === idx;

                      return (
                        <circle
                          key={idx}
                          cx={size / 2}
                          cy={size / 2}
                          r={radius}
                          fill="transparent"
                          stroke={item.color}
                          strokeWidth={isHovered ? strokeWidth + 3 : strokeWidth}
                          strokeDasharray={`${dashArray} ${circumference}`}
                          strokeDashoffset={dashOffset}
                          strokeLinecap="round"
                          className="transition-all duration-200 cursor-pointer"
                          onMouseEnter={() => setHoveredSlice(idx)}
                          onMouseLeave={() => setHoveredSlice(null)}
                          style={{
                            transformOrigin: 'center',
                            transform: isHovered ? 'scale(1.01)' : 'scale(1)',
                          }}
                        />
                      );
                    })}
                  </svg>

                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-[9px] font-bold text-ink-muted uppercase tracking-widest leading-none">Total</span>
                    <span className="text-2xl font-bold text-ink mt-0.5 font-mono">{successTransactionsCount}</span>
                  </div>
                </div>

                <div className="w-full space-y-1.5">
                  {topServices.slice(0, 3).map((item, idx) => (
                    <div 
                      key={idx} 
                      className={`flex items-center justify-between p-1.5 rounded-xl transition-all duration-200 cursor-pointer ${
                        hoveredSlice === idx ? 'bg-surface-dim' : 'hover:bg-surface-dim/50'
                      }`}
                      onMouseEnter={() => setHoveredSlice(idx)}
                      onMouseLeave={() => setHoveredSlice(null)}
                    >
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-2.5 h-2.5 rounded-full" 
                          style={{ backgroundColor: item.color }} 
                        />
                        <span className="text-xs font-semibold text-ink-body truncate max-w-[120px]">{item.name}</span>
                      </div>
                      <div className="text-right text-xs">
                        <span className="font-bold text-ink font-mono">{item.percentage}%</span>
                        <span className="text-[10px] text-ink-muted ml-1 font-normal">({item.count} Sesi)</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

        </div>
      ) : (
        <div className="bg-surface border border-border rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-premium-md">
          <Lock className="w-12 h-12 text-brand-text mx-auto" />
          <h3 className="text-base font-semibold text-ink">Akses Analitik Dibatasi</h3>
          <p className="text-sm text-ink-body leading-relaxed font-normal">
            Hanya pengguna dengan peran <strong>Owner/Manager</strong> yang diizinkan untuk melihat data analitik dan finansial.
          </p>
        </div>
      )}

      {userRole === 'Owner/Manager' && (
        <section className="bg-surface border border-border rounded-2xl p-6 shadow-premium-md space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-brand-soft border border-border-brand-soft flex items-center justify-center text-ink-accent">
                <Scissors className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-ink">Laporan Komisi Kapster</h3>
                <p className="text-[11px] text-ink-muted font-medium">
                  Rekap otomatis dari layanan selesai (online &amp; antrean offline).
                </p>
              </div>
            </div>

            <div className="flex bg-brand-soft p-0.5 rounded-xl border border-border-brand-soft self-start sm:self-auto">
              {([
                { key: 'today', label: 'Hari Ini' },
                { key: 'week', label: '7 Hari' },
                { key: 'month', label: 'Bulan Ini' },
              ] as const).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setCommissionPeriod(opt.key);
                    setCommissionPage(1);
                  }}
                  className={`text-[10px] font-bold px-3.5 min-h-[48px] rounded-lg transition-all uppercase tracking-wider cursor-pointer whitespace-nowrap ${
                    commissionPeriod === opt.key
                      ? 'bg-[#0089CB] text-white shadow-[0_2px_8px_rgba(15,23,42,0.14)]'
                      : 'text-ink-accent/85 hover:text-ink-accent hover:bg-surface/80'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-surface-dim border border-border rounded-xl p-3.5">
              <span className="text-[10px] font-bold text-ink-muted uppercase tracking-wider block">Total Layanan Kapster</span>
              <span className="text-base font-extrabold text-ink font-mono mt-1 block">{commissionReport.totalServices} Layanan</span>
            </div>
            <div className="bg-surface-dim border border-border rounded-xl p-3.5">
              <span className="text-[10px] font-bold text-ink-muted uppercase tracking-wider block">Omset Layanan Kapster</span>
              <span className="text-base font-extrabold text-ink font-mono mt-1 block">
                Rp {commissionReport.totalRevenue.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="bg-brand-soft border border-border-brand-soft rounded-xl p-3.5">
              <span className="text-[10px] font-bold text-ink-accent uppercase tracking-wider block">Total Komisi Otomatis</span>
              <span className="text-base font-extrabold text-brand-text font-mono mt-1 block">
                Rp {commissionReport.totalCommission.toLocaleString('id-ID')}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto border border-border rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-dim/40 border-b border-border text-ink-muted">
                  <th className="py-3 px-4 text-[10px] font-bold uppercase tracking-wider">Kapster</th>
                  <th className="py-3 px-4 text-[10px] font-bold uppercase tracking-wider text-center">Tarif</th>
                  <th className="py-3 px-4 text-[10px] font-bold uppercase tracking-wider text-right">Layanan</th>
                  <th className="py-3 px-4 text-[10px] font-bold uppercase tracking-wider text-right">Omset Layanan</th>
                  <th className="py-3 px-4 text-[10px] font-bold uppercase tracking-wider text-right">Total Komisi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 text-xs">
                {paginatedCommission.items.length > 0 ? (
                  paginatedCommission.items.map((row) => (
                    <tr key={row.therapistId} className="hover:bg-surface-dim/20 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-ink">{row.therapistName}</td>
                      <td className="py-3.5 px-4 text-center font-mono font-bold text-ink-accent">
                        {row.commissionRate}%
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-ink">
                        {row.serviceCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-ink-body whitespace-nowrap">
                        Rp {row.grossRevenue.toLocaleString('id-ID')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-extrabold text-brand-text whitespace-nowrap">
                        Rp {row.totalCommission.toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-ink-muted font-semibold">
                      Belum ada kapster terdaftar. Tambahkan kapster dan tarif komisi di menu Manajemen Staf.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={paginatedCommission.currentPage}
            totalItems={commissionReport.rows.length}
            pageSize={10}
            onPageChange={setCommissionPage}
            itemLabel="kapster"
          />

          {commissionReport.unassignedServices > 0 && (
            <p className="text-[11px] text-ink-muted font-medium">
              Catatan: terdapat {commissionReport.unassignedServices} layanan pada periode ini tanpa kapster (komisi Rp 0).
            </p>
          )}
        </section>
      )}

      {/* ────────────────── 2c. RINGKASAN TIP KAPSTER & KAS KELUAR HARI INI ────────────────── */}
      {userRole === 'Owner/Manager' && (() => {
        const tipSummary = summarizeBarberTips(barberTips, therapists);
        const pettySummary = summarizePettyCash(pettyCashExpenses, shiftSummary.id);
        return (
          <section className="bg-surface rounded-2xl p-6 shadow-premium-md border border-border/60 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-ink">Tip Kapster &amp; Kas Keluar Hari Ini</h3>
                <p className="text-[11px] text-ink-muted font-medium">
                  Terpisah dari omset penjualan agar pembukuan tip dan petty cash tetap transparan.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 self-start sm:self-auto">
                {onOpenReports && (
                  <button
                    type="button"
                    onClick={onOpenReports}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Unduh Laporan &amp; Rekap Shift
                  </button>
                )}
                {onOpenLedger && (
                  <button
                    type="button"
                    onClick={onOpenLedger}
                    className="min-h-[44px] px-4 rounded-xl bg-brand-soft hover:bg-[#0089CB] text-ink-accent hover:text-white border border-border-brand-soft text-xs font-bold cursor-pointer transition-colors"
                  >
                    Kelola Tip &amp; Kas Keluar
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-brand-soft border border-border-brand-soft rounded-xl p-3.5">
                <span className="text-[10px] font-bold text-ink-accent uppercase tracking-wider block">
                  Total Tip Kapster ({tipSummary.count})
                </span>
                <span className="text-base font-extrabold text-ink font-mono mt-1 block">
                  Rp {tipSummary.totalAmount.toLocaleString('id-ID')}
                </span>
                <span className="text-[10px] text-ink-muted font-semibold mt-0.5 block">
                  Tunai Rp {tipSummary.cashTotal.toLocaleString('id-ID')} · Non-Tunai Rp {tipSummary.nonCashTotal.toLocaleString('id-ID')}
                </span>
              </div>

              <div className="bg-warning-soft border border-warning-border rounded-xl p-3.5">
                <span className="text-[10px] font-bold text-warning-ink uppercase tracking-wider block">
                  Total Kas Keluar ({pettySummary.countToday})
                </span>
                <span className="text-base font-extrabold text-ink font-mono mt-1 block">
                  Rp {pettySummary.totalToday.toLocaleString('id-ID')}
                </span>
                <span className="text-[10px] text-ink-muted font-semibold mt-0.5 block">
                  Pengeluaran kecil hari ini
                </span>
              </div>

              <div className="bg-surface-dim border border-border rounded-xl p-3.5">
                <span className="text-[10px] font-bold text-ink-muted uppercase tracking-wider block">
                  Potongan Laci Shift Aktif
                </span>
                <span className="text-base font-extrabold text-danger-ink font-mono mt-1 block">
                  - Rp {pettySummary.totalActiveShift.toLocaleString('id-ID')}
                </span>
                <span className="text-[10px] text-ink-muted font-semibold mt-0.5 block">
                  Sudah diperhitungkan di ekspektasi laci
                </span>
              </div>
            </div>
          </section>
        );
      })()}

      {/* ────────────────── 3. APPOINTMENTS + QUEUE HEALTH + SHIFT OPERATION ────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Active Shift Controls */}
        <div className="bg-surface rounded-2xl p-6 shadow-premium-md flex flex-col justify-between min-h-[220px]">
          <div>
            <h3 className="text-sm font-semibold text-ink mb-4 uppercase tracking-wider flex items-center gap-1.5">
              <Unlock className="w-4 h-4 text-brand-text" />
              Shift Kasir Aktif
            </h3>
            {shiftSummary.shiftStatus === 'Open' ? (
              <div className="space-y-4 text-xs font-semibold text-ink">
                <div className="grid grid-cols-2 gap-3 border-y border-border py-3">
                  <div>
                    <span className="text-[10px] font-bold text-ink-muted uppercase tracking-wider block">Operator</span>
                    <span className="font-bold">{shiftSummary.operatorName}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-ink-muted uppercase tracking-wider block">Modal Awal</span>
                    <span className="font-bold font-mono">Rp {shiftSummary.startingCash.toLocaleString('id-ID')}</span>
                  </div>
                </div>

                <div className="flex justify-between items-center bg-surface-dim p-3.5 rounded-xl border border-border">
                  <div>
                    <span className="text-[9px] font-bold text-ink-muted uppercase tracking-wider block">Laci Kas Ekspektasi</span>
                    <span className="text-sm font-bold text-brand-text font-mono">Rp {shiftSummary.expectedCash.toLocaleString('id-ID')}</span>
                    {(shiftSummary.pettyCashOut || 0) > 0 && (
                      <span className="text-[10px] font-semibold text-danger-ink block mt-0.5">
                        Termasuk kas keluar -Rp {(shiftSummary.pettyCashOut || 0).toLocaleString('id-ID')}
                      </span>
                    )}
                  </div>
                  <button 
                    onClick={() => setIsCloseShiftModalOpen(true)}
                    className="bg-primary text-white hover:bg-opacity-90 text-xs font-bold uppercase tracking-wider px-4 min-h-[48px] rounded-xl transition-all shadow-premium-sm cursor-pointer"
                  >
                    Tutup Shift
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-surface-dim border border-dashed border-border p-6 rounded-xl text-center flex flex-col items-center justify-center gap-2">
                <Lock className="w-6 h-6 text-ink-muted" />
                <p className="text-xs text-ink-muted font-normal">Shift kasir saat ini ditutup.</p>
                <p className="text-[10px] text-ink-muted">Silakan buka shift kasir di menu Terminal POS untuk melayani transaksi.</p>
              </div>
            )}
          </div>
        </div>

        {/* Sync Status & Queue Health */}
        <div className="bg-surface rounded-2xl p-6 shadow-premium-md flex flex-col justify-between min-h-[220px]">
          <div>
            <h3 className="text-sm font-semibold text-ink mb-4 uppercase tracking-wider flex items-center gap-1.5">
              <Database className="w-4 h-4 text-brand-text" />
              Queue Sync Health
            </h3>
            <div className="space-y-4">
              <div className="bg-surface-dim p-3.5 rounded-xl border border-border flex justify-between items-center">
                <div>
                  <span className="text-[9px] font-bold text-ink-muted uppercase tracking-wider block">Antrean Lokal</span>
                  <span className="text-lg font-bold text-ink font-mono">{queueCount} Records</span>
                </div>
                {queueCount > 0 && isOnline && (
                  <button 
                    onClick={() => {
                      if (typeof window !== 'undefined') {
                        window.dispatchEvent(new CustomEvent('pos-queue-updated'));
                      }
                    }}
                    className="bg-surface border border-border text-ink hover:bg-surface-dim text-xs font-bold uppercase tracking-wider px-3.5 min-h-[48px] rounded-xl transition-all cursor-pointer"
                  >
                    Sync Queue
                  </button>
                )}
              </div>

              {queueCount > 0 ? (
                <div className="text-[10px] font-medium text-warning-ink bg-warning-soft border border-warning-border rounded-xl p-3 leading-relaxed">
                  ⚠️ Ada {queueCount} data menunggu diunggah. Sinkronisasi otomatis berjalan di latar belakang.
                </div>
              ) : (
                <div className="text-[10px] font-semibold text-success-ink bg-success-soft border border-success-border rounded-xl p-3 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-success-ink" />
                  Semua transaksi tersinkronisasi 100% dengan cloud.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Appointments Booking Stats */}
        <div className="bg-surface rounded-2xl p-6 shadow-premium-md flex flex-col justify-between min-h-[220px]">
          <div>
            <h3 className="text-sm font-semibold text-ink mb-4 uppercase tracking-wider flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-brand-text" />
              Reservasi Hari Ini
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-ink">
              <div className="bg-surface-dim p-3 rounded-xl border border-border flex flex-col justify-between">
                <span className="text-[9px] font-bold text-ink-muted uppercase tracking-wider">Total Booking</span>
                <span className="text-lg font-bold font-mono mt-1">{bookingStats.total}</span>
              </div>
              <div className="bg-surface-dim p-3 rounded-xl border border-border flex flex-col justify-between">
                <span className="text-[9px] font-bold text-ink-muted uppercase tracking-wider">Telah Selesai</span>
                <span className="text-lg font-bold font-mono mt-1 text-[#4F8A6B]">{bookingStats.done}</span>
              </div>
              <div className="bg-surface-dim p-3 rounded-xl border border-border flex flex-col justify-between col-span-2 flex-row items-center justify-between">
                <div className="flex flex-col">
                  <span className="text-[9px] font-bold text-ink-muted uppercase tracking-wider">Sedang Layanan / Terjadwal</span>
                  <span className="text-sm font-bold font-mono mt-0.5">
                    {bookingStats.inProgress} Layanan · {bookingStats.scheduled} Terjadwal
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* ────────────────── SRE TELEMETRY COLLAPSIBLE PANEL ────────────────── */}
      {userRole === 'Owner/Manager' && systemDiagnostics !== null && (
        <section className="bg-surface border border-border rounded-2xl p-4 shadow-premium-sm">
          <button 
            onClick={() => setIsSystemDiagnosticsOpen(!isSystemDiagnosticsOpen)}
            className="w-full min-h-[48px] py-2 flex justify-between items-center text-xs font-bold text-ink uppercase tracking-wider cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4.5 h-4.5 text-[#C5A880]" />
              <span>SRE Diagnostics &amp; Telemetry Panel</span>
            </div>
            <div className="flex items-center gap-2 bg-surface-dim border border-border px-2.5 py-1 rounded-xl text-[9px]">
              OWNER MODE
              {isSystemDiagnosticsOpen ? <ChevronUp className="w-3.5 h-3.5 text-[#C5A880]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#C5A880]" />}
            </div>
          </button>

          {isSystemDiagnosticsOpen && (
            <div className="mt-4 pt-4 border-t border-border grid grid-cols-1 md:grid-cols-2 gap-6 text-xs font-semibold text-ink-body">
              <div className="space-y-4">
                <h4 className="text-[10px] font-bold text-ink uppercase tracking-widest border-b border-border pb-1">Circuit Breaker &amp; Clock Sync</h4>
                
                <div className="grid grid-cols-2 gap-3 font-mono">
                  <div className="bg-surface-dim p-3 rounded-xl border border-border">
                    <span className="text-[9px] font-bold text-ink-muted uppercase block mb-1">Breaker Status</span>
                    <span className={`text-xs font-bold ${systemDiagnostics.circuitBreakerStatus === 'CLOSED' ? 'text-[#4F8A6B]' : 'text-[#C85C5C]'}`}>
                      {systemDiagnostics.circuitBreakerStatus}
                    </span>
                  </div>
                  <div className="bg-surface-dim p-3 rounded-xl border border-border">
                    <span className="text-[9px] font-bold text-ink-muted uppercase block mb-1">Sync Failures</span>
                    <span className="text-xs font-bold text-[#C85C5C]">{systemDiagnostics.circuitBreakerFailures}</span>
                  </div>
                  <div className="bg-surface-dim p-3 rounded-xl border border-border col-span-2 flex justify-between items-center">
                    <div>
                      <span className="text-[9px] font-bold text-ink-muted uppercase block mb-1">Clock Drift</span>
                      <span className="text-xs font-bold text-ink">{systemDiagnostics.clockDriftMs} ms</span>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${Math.abs(systemDiagnostics.clockDriftMs) < 5000 ? 'bg-success-soft text-success-ink border-success-border' : 'bg-warning-soft text-warning-ink border-warning-border'}`}>
                      {Math.abs(systemDiagnostics.clockDriftMs) < 5000 ? 'NORMAL' : 'DRIFTED'}
                    </span>
                  </div>
                </div>

                <div className="bg-surface-dim p-3 rounded-xl border border-border flex justify-between items-center font-mono">
                  <span className="text-xs text-ink-body">Integrity Checker Status</span>
                  <span className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${systemDiagnostics.integrityStatus === 'CLEAN' ? 'bg-success-soft text-success-ink border-success-border' : 'bg-danger-soft text-danger-ink border-danger-border'}`}>
                    {systemDiagnostics.integrityStatus}
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                <h4 className="text-[10px] font-bold text-ink uppercase tracking-widest border-b border-border pb-1">Dead Letter Queue (Quarantined)</h4>
                {systemDiagnostics.localIssues && systemDiagnostics.localIssues.length > 0 ? (
                  <div className="max-h-40 overflow-y-auto space-y-2 border border-danger-border p-2 rounded-xl bg-danger-soft">
                    {systemDiagnostics.localIssues.map((issue: any, index: number) => (
                      <div key={index} className="p-2.5 bg-surface rounded-lg border border-danger-border font-mono text-xs leading-tight space-y-1">
                        <div className="flex justify-between items-center text-danger-ink">
                          <span className="font-bold">{issue.type}</span>
                          <span className="text-ink-muted text-[10px]">{issue.quarantinedAt?.split('T')[1]?.substring(0,8)}</span>
                        </div>
                        <p className="text-ink-body truncate">Err: {issue.errorLog}</p>
                        <span className="text-ink-muted text-[10px] block select-all">Correlation: {issue.correlationId}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-success-soft border border-success-border text-success-ink p-4 rounded-xl text-center flex flex-col items-center justify-center gap-1 min-h-[120px]">
                    <Database className="w-6 h-6 text-success-ink mb-1" />
                    <p className="text-xs font-bold">Dead Letter Queue Clean</p>
                    <p className="text-[10px] text-success-ink/85">No quarantined sync mutations detected.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ────────────────── SHIFT CLOSE DOUBLE CONFIRMATION MODAL ────────────────── */}
      <CloseShiftModal
        isOpen={isCloseShiftModalOpen}
        onClose={() => setIsCloseShiftModalOpen(false)}
        shiftSummary={shiftSummary}
        isOnline={isOnline}
        requireConfirmation
      />
    </div>
  );
}
