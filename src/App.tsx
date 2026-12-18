import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Accessibility,
  Activity,
  AlertTriangle,
  Ambulance,
  Apple,
  Archive,
  Award,
  Baby,
  BedDouble,
  Brain,
  BrainCircuit,
  BriefcaseMedical,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Compass,
  Cpu,
  Droplets,
  Eye,
  FlaskConical,
  GraduationCap,
  HardHat,
  Heart,
  HeartHandshake,
  HeartPulse,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  Lightbulb,
  LogOut,
  Megaphone,
  Menu,
  Network,
  NotebookPen,
  Package,
  Pill,
  Radar,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Smile,
  Sparkles,
  Sprout,
  Stethoscope,
  Syringe,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  Wind,
  Wrench,
  X,
} from 'lucide-react';
import { AdminEmployeesView } from './components/AdminEmployeesView.tsx';
import { AuthGate } from './components/AuthGate.tsx';
import { DeepAnalysisModal } from './components/DeepAnalysisModal.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { UnitWorkspace } from './components/UnitWorkspace.tsx';
import {
  ApiError,
  createCapaian,
  createGeneralData,
  createUnitLink,
  deleteCapaian,
  deleteGeneralData,
  deleteUnitLink,
  fetchOverview,
  fetchUnitDetail,
  updateCapaian,
  updateGeneralData,
  updateUnitLink,
  type AuthSession,
} from './lib/api.ts';
import {
  PUSKESMAS_UNITS,
  type UnitDefinition,
  type UnitDetailPayload,
  type UnitId,
  type UnitSummaryStats,
} from './types.ts';

const SYNC_INTERVAL_STORAGE_KEY = 'simdata_sync_interval_ms';
const ALLOWED_SYNC_INTERVALS = [15000, 30000, 60000, 0] as const;
type SyncIntervalMs = (typeof ALLOWED_SYNC_INTERVALS)[number];

const SYNC_INTERVAL_OPTIONS: Array<{ value: SyncIntervalMs; label: string }> = [
  { value: 15000, label: 'Setiap 15 detik' },
  { value: 30000, label: 'Setiap 30 detik' },
  { value: 60000, label: 'Setiap 1 menit' },
  { value: 0, label: 'Manual saja' },
];

function readInitialSyncInterval(): SyncIntervalMs {
  try {
    const raw = window.localStorage.getItem(SYNC_INTERVAL_STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if ((ALLOWED_SYNC_INTERVALS as readonly number[]).includes(parsed)) {
        return parsed as SyncIntervalMs;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return 15000;
}

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [selectedView, setSelectedView] = useState<
    'overview' | 'admin-employees' | UnitId
  >('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [expandedClusters, setExpandedClusters] = useState<
    Record<string, boolean>
  >({
    'ilp-manajemen': true,
    'ilp-kia': true,
    'ilp-dewasa-lansia': true,
    'ilp-pm-kesling': true,
    'ilp-lintas-kluster': true,
    ukm: true,
  });

  const [units, setUnits] = useState<UnitDefinition[]>(PUSKESMAS_UNITS);
  const [stats, setStats] = useState<UnitSummaryStats[]>([]);
  const [employeeCount, setEmployeeCount] = useState(0);
  const [overviewLoading, setOverviewLoading] = useState(false);

  const [unitDetail, setUnitDetail] = useState<UnitDetailPayload | null>(null);
  const [unitLoading, setUnitLoading] = useState(false);

  const [syncIntervalMs, setSyncIntervalMs] = useState<SyncIntervalMs>(
    readInitialSyncInterval,
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [adminSyncTick, setAdminSyncTick] = useState(0);
  const inFlightSyncRef = useRef(false);
  const lastSyncTimestampRef = useRef(0);

  const [analysisScope, setAnalysisScope] = useState<UnitId | 'all' | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const handleAuthError = useCallback((err: unknown, silent = false) => {
    if (err instanceof ApiError && err.status === 401) {
      setSession(null);
      setGlobalError(null);
      return true;
    }
    if (!silent && err instanceof Error) {
      setGlobalError(err.message);
    }
    return false;
  }, []);

  const loadOverview = useCallback(
    async (token: string, silent = false) => {
      if (!silent) {
        setOverviewLoading(true);
      }
      try {
        const res = await fetchOverview(token);
        setUnits(res.units);
        setStats(res.stats);
        setEmployeeCount(res.employeeCount);
      } catch (err: unknown) {
        handleAuthError(err, silent);
      } finally {
        if (!silent) {
          setOverviewLoading(false);
        }
      }
    },
    [handleAuthError],
  );

  const loadUnitDetail = useCallback(
    async (token: string, unitId: UnitId, silent = false) => {
      if (!silent) {
        setUnitLoading(true);
      }
      try {
        const detail = await fetchUnitDetail(token, unitId);
        setUnitDetail(detail);
      } catch (err: unknown) {
        handleAuthError(err, silent);
      } finally {
        if (!silent) {
          setUnitLoading(false);
        }
      }
    },
    [handleAuthError],
  );

  useEffect(() => {
    if (!session) return;
    loadOverview(session.token, false).then(() => {
      const now = Date.now();
      lastSyncTimestampRef.current = now;
      setLastSyncedAt(new Date(now));
    });
  }, [session, loadOverview]);

  useEffect(() => {
    if (
      !session ||
      selectedView === 'overview' ||
      selectedView === 'admin-employees'
    ) {
      return;
    }
    loadUnitDetail(session.token, selectedView, false);
  }, [session, selectedView, loadUnitDetail]);

  const performSync = useCallback(
    async (silent = true) => {
      if (!session || inFlightSyncRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

      inFlightSyncRef.current = true;
      setIsSyncing(true);
      try {
        const tasks: Array<Promise<unknown>> = [
          loadOverview(session.token, silent),
        ];
        if (selectedView === 'admin-employees') {
          setAdminSyncTick((prev) => prev + 1);
        } else if (selectedView !== 'overview') {
          tasks.push(loadUnitDetail(session.token, selectedView, silent));
        }
        await Promise.all(tasks);
        const now = Date.now();
        lastSyncTimestampRef.current = now;
        setLastSyncedAt(new Date(now));
      } finally {
        inFlightSyncRef.current = false;
        setIsSyncing(false);
      }
    },
    [session, selectedView, loadOverview, loadUnitDetail],
  );

  useEffect(() => {
    if (!session || syncIntervalMs <= 0) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void performSync(true);
      }
    }, syncIntervalMs);

    return () => window.clearInterval(timer);
  }, [session, syncIntervalMs, performSync]);

  useEffect(() => {
    if (!session) return;

    const handleResumeSync = () => {
      if (syncIntervalMs <= 0) return;
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastSyncTimestampRef.current < 3000) return;
      void performSync(true);
    };

    window.addEventListener('focus', handleResumeSync);
    window.addEventListener('online', handleResumeSync);
    document.addEventListener('visibilitychange', handleResumeSync);

    return () => {
      window.removeEventListener('focus', handleResumeSync);
      window.removeEventListener('online', handleResumeSync);
      document.removeEventListener('visibilitychange', handleResumeSync);
    };
  }, [session, syncIntervalMs, performSync]);

  function handleChangeSyncInterval(nextValue: SyncIntervalMs) {
    setSyncIntervalMs(nextValue);
    try {
      window.localStorage.setItem(SYNC_INTERVAL_STORAGE_KEY, String(nextValue));
    } catch {
      // Ignore storage write errors
    }
  }

  const refreshActiveUnitAndOverview = useCallback(async () => {
    await performSync(true);
  }, [performSync]);

  if (!session) {
    return (
      <AuthGate
        onAuthenticated={(newSession) => {
          setSession(newSession);
          setSelectedView('overview');
          setGlobalError(null);
        }}
      />
    );
  }

  const topLevelIlpUnits = units.filter(
    (u) => u.group === 'ilp' && !u.parentUnitId,
  );
  const otherUnits = units.filter(
    (u) =>
      u.group !== 'ilp' &&
      u.group !== 'catatan-agenda' &&
      !u.parentUnitId,
  );
  const bottomUnits = units.filter((u) => u.group === 'catatan-agenda');

  function getUnitIcon(unitId: UnitId) {
    if (unitId === 'ilp-manajemen-inti') return Landmark;
    if (unitId === 'ilp-manajemen-arsip') return Archive;
    if (unitId === 'ilp-manajemen-sdm') return UserCog;
    if (unitId === 'ilp-manajemen-sarpras') return Wrench;
    if (unitId === 'ilp-manajemen-perbekalan') return Package;
    if (unitId === 'ilp-manajemen-mutu') return Award;
    if (unitId === 'ilp-manajemen-ppi') return ShieldAlert;
    if (unitId === 'ilp-manajemen-resiko') return AlertTriangle;
    if (unitId === 'ilp-manajemen-mfk') return Building2;
    if (unitId === 'ilp-manajemen-k3') return HardHat;
    if (unitId === 'ilp-manajemen-audit') return ClipboardList;
    if (unitId === 'ilp-manajemen-keselamatan-pasien') return Activity;
    if (unitId === 'ilp-manajemen-keuangan-aset') return Wallet;
    if (unitId === 'ilp-manajemen-sistem-informasi') return Cpu;
    if (unitId === 'ilp-manajemen-jejaring') return Network;
    if (unitId === 'ilp-manajemen-pemberdayaan') return HeartHandshake;
    if (unitId === 'ilp-kia-ibu-hamil') return HeartPulse;
    if (unitId === 'ilp-kia-bayi-balita') return Baby;
    if (unitId === 'ilp-kia-penyakit-menular') return ShieldAlert;
    if (unitId === 'ilp-kia-imunisasi') return Syringe;
    if (unitId === 'ilp-kia-gizi') return Apple;
    if (unitId === 'ilp-kia-prasekolah') return Smile;
    if (unitId === 'ilp-kia-usia-sekolah') return GraduationCap;
    if (unitId === 'ilp-kia-remaja') return Sparkles;
    if (unitId === 'ilp-dewasa-keswa') return Brain;
    if (unitId === 'ilp-dewasa-penyakit-menular') return ShieldAlert;
    if (unitId === 'ilp-dewasa-ptm') return HeartPulse;
    if (unitId === 'ilp-dewasa-pkg') return ClipboardCheck;
    if (unitId === 'ilp-dewasa-kespro') return Heart;
    if (unitId === 'ilp-lansia-keswa') return Brain;
    if (unitId === 'ilp-lansia-pkg') return ClipboardCheck;
    if (unitId === 'ilp-lansia-layanan') return UserCheck;
    if (unitId === 'ilp-pm-klb') return Siren;
    if (unitId === 'ilp-pm-penyakit-menular') return ShieldAlert;
    if (unitId === 'ilp-pm-kesling-respons') return Droplets;
    if (unitId === 'ilp-lintas-gigi') return Smile;
    if (unitId === 'ilp-lintas-ugd') return Ambulance;
    if (unitId === 'ilp-lintas-farmasi') return Pill;
    if (unitId === 'ilp-lintas-lab') return FlaskConical;
    if (unitId === 'ilp-lintas-ranap') return BedDouble;
    if (unitId === 'ilp-lintas-krisis') return LifeBuoy;
    if (unitId === 'ilp-lintas-rehab') return Accessibility;
    if (unitId.startsWith('ilp-')) return Stethoscope;
    if (unitId === 'bok') return Wallet;
    if (unitId === 'ukm') return ClipboardCheck;
    if (unitId === 'ukm-promkes') return Megaphone;
    if (unitId === 'ukm-gizi') return Apple;
    if (unitId === 'ukm-gigi') return Smile;
    if (unitId === 'ukm-kia') return Baby;
    if (unitId === 'ukm-kb') return Heart;
    if (unitId === 'ukm-ausrem') return GraduationCap;
    if (unitId === 'ukm-imunisasi') return Syringe;
    if (unitId === 'ukm-kesling') return Droplets;
    if (unitId === 'ukm-surveylens') return Radar;
    if (unitId === 'ukm-tb') return Wind;
    if (unitId === 'ukm-pm') return ShieldAlert;
    if (unitId === 'ukm-ptm') return HeartPulse;
    if (unitId === 'ukm-jiwa') return Brain;
    if (unitId === 'ukm-mata-telinga') return Eye;
    if (unitId === 'ukm-kesehatan-kerja') return BriefcaseMedical;
    if (unitId === 'ukm-haji') return Compass;
    if (unitId === 'ukm-batra') return Sprout;
    if (unitId === 'zona-integritas') return ShieldCheck;
    if (unitId === 'inovasi') return Lightbulb;
    if (unitId === 'catatan-khusus') return NotebookPen;
    if (unitId === 'agenda-kegiatan') return CalendarDays;
    return Scale;
  }

  function selectNavUnit(view: 'overview' | 'admin-employees' | UnitId) {
    setSelectedView(view);
    setSidebarOpen(false);
    setGlobalError(null);
  }

  const activeAiScope: UnitId | 'all' =
    selectedView === 'overview' || selectedView === 'admin-employees'
      ? 'all'
      : selectedView;

  return (
    <div className="min-h-screen bg-[#F4F7F9] flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-4 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Buka menu navigasi"
            className="lg:hidden p-2 -ml-2 text-[#475569] hover:text-[#0F172A] rounded-md cursor-pointer shrink-0"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={() => selectNavUnit('overview')}
            className="font-display text-sm sm:text-base lg:text-lg font-bold tracking-tight text-[#0F172A] hover:text-[#0F766E] transition-colors truncate cursor-pointer"
          >
            SIMDATA Puskesmas Kebonagung
          </button>
        </div>

        {/* Zone 2: Clean single-line nav links */}
        <nav
          aria-label="Navigasi Cepat"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]"
        >
          <button
            type="button"
            onClick={() => selectNavUnit('overview')}
            className={`hover:text-[#0F172A] hover:underline underline-offset-8 decoration-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedView === 'overview'
                ? 'text-[#0F766E] font-semibold underline decoration-[#0F766E]'
                : ''
            }`}
          >
            Ikhtisar
          </button>
          <button
            type="button"
            onClick={() => selectNavUnit('ilp-manajemen')}
            className={`hover:text-[#0F172A] hover:underline underline-offset-8 decoration-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedView.startsWith('ilp-')
                ? 'text-[#0F766E] font-semibold underline decoration-[#0F766E]'
                : ''
            }`}
          >
            Data ILP
          </button>
          <button
            type="button"
            onClick={() => selectNavUnit('bok')}
            className={`hover:text-[#0F172A] hover:underline underline-offset-8 decoration-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedView === 'bok' || selectedView === 'ukm'
                ? 'text-[#0F766E] font-semibold underline decoration-[#0F766E]'
                : ''
            }`}
          >
            BOK &amp; UKM
          </button>
          <button
            type="button"
            onClick={() => selectNavUnit('zona-integritas')}
            className={`hover:text-[#0F172A] hover:underline underline-offset-8 decoration-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedView === 'zona-integritas' || selectedView === 'ombudsmen'
                ? 'text-[#0F766E] font-semibold underline decoration-[#0F766E]'
                : ''
            }`}
          >
            ZI &amp; Ombudsmen
          </button>
          <button
            type="button"
            onClick={() => selectNavUnit('inovasi')}
            className={`hover:text-[#0F172A] hover:underline underline-offset-8 decoration-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedView === 'inovasi'
                ? 'text-[#0F766E] font-semibold underline decoration-[#0F766E]'
                : ''
            }`}
          >
            Inovasi
          </button>
        </nav>

        {/* Zone 3: Quick Sync + Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void performSync(true)}
            disabled={isSyncing}
            title="Sinkronkan data sekarang"
            aria-label="Sinkronkan data sekarang"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-[#334155] bg-white hover:bg-[#F8FAFC] hover:text-[#0F766E] border border-[#CBD5E1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-[#0F766E]' : ''}`}
            />
            <span className="hidden sm:inline">
              {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setAnalysisScope(activeAiScope)}
            className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrainCircuit className="w-4 h-4" />
            Analisis AI
          </button>
        </div>
      </header>

      <div className="flex-1 flex relative">
        {/* Mobile Backdrop */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-30 bg-slate-900/35 lg:hidden"
          />
        )}

        {/* Sidebar Navigation */}
        <aside
          className={`fixed lg:static inset-y-0 left-0 z-40 w-[272px] shrink-0 bg-white border-r border-[#E2E8F0] flex flex-col transition-transform duration-150 lg:translate-x-0 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="lg:hidden px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between bg-white">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#0F766E]" />
              <span className="font-display text-sm font-bold text-[#0F172A]">
                Menu Database
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="p-1 text-[#64748B] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => selectNavUnit('overview')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                  selectedView === 'overview'
                    ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]/80 font-semibold'
                    : 'text-[#334155] hover:bg-[#F8FAFC]'
                }`}
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                <span className="truncate">Ikhtisar Database</span>
              </button>

              {session.user.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => selectNavUnit('admin-employees')}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                    selectedView === 'admin-employees'
                      ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]/80 font-semibold'
                      : 'text-[#334155] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span className="truncate">Akun Login &amp; Karyawan</span>
                </button>
              )}
            </div>

            {/* A. Data ILP */}
            <div>
              <p className="px-3 mb-2 text-xs font-bold text-[#475569]">
                A. Data ILP
              </p>
              <ul className="space-y-1">
                {topLevelIlpUnits.map((unit, idx) => {
                  const active = selectedView === unit.id;
                  const Icon = getUnitIcon(unit.id);
                  const children = units.filter(
                    (c) => c.parentUnitId === unit.id,
                  );
                  const isClusterExpanded = expandedClusters[unit.id] ?? true;
                  return (
                    <li key={unit.id}>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            selectNavUnit(unit.id);
                            if (children.length > 0) {
                              setExpandedClusters((prev) => ({
                                ...prev,
                                [unit.id]: true,
                              }));
                            }
                          }}
                          className={`flex-1 min-w-0 flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left cursor-pointer ${
                            active
                              ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]/80 font-semibold'
                              : 'text-[#334155] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {idx + 1}. {unit.shortName}
                          </span>
                        </button>
                        {children.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedClusters((prev) => ({
                                ...prev,
                                [unit.id]: !(prev[unit.id] ?? true),
                              }))
                            }
                            aria-label={
                              isClusterExpanded
                                ? `Tutup sub-menu ${unit.shortName}`
                                : `Buka sub-menu ${unit.shortName}`
                            }
                            className="p-1.5 text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded-md cursor-pointer shrink-0"
                          >
                            {isClusterExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>

                      {children.length > 0 && isClusterExpanded && (
                        <ul className="mt-1 ml-4 pl-2.5 border-l border-[#E2E8F0] space-y-0.5">
                          {children.map((sub, subIdx) => {
                            const subActive = selectedView === sub.id;
                            const SubIcon = getUnitIcon(sub.id);
                            const prevSubGroup =
                              subIdx > 0 ? children[subIdx - 1].subGroup : undefined;
                            const showSubGroupHeader =
                              Boolean(sub.subGroup) && sub.subGroup !== prevSubGroup;
                            return (
                              <li key={sub.id}>
                                {showSubGroupHeader && (
                                  <p
                                    className={`px-2.5 text-[11px] font-bold text-[#0F766E] ${
                                      subIdx === 0 ? 'pt-0.5 pb-1' : 'pt-2 pb-1'
                                    }`}
                                  >
                                    {sub.subGroup}
                                  </p>
                                )}
                                <button
                                  type="button"
                                  title={
                                    sub.subGroup
                                      ? `${sub.subGroup} · ${sub.shortName}`
                                      : sub.shortName
                                  }
                                  onClick={() => selectNavUnit(sub.id)}
                                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors text-left cursor-pointer ${
                                    subActive
                                      ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]/80 font-semibold'
                                      : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                                  }`}
                                >
                                  <SubIcon className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">
                                    {sub.shortName}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* B - F Other Programs */}
            <div>
              <p className="px-3 mb-2 text-xs font-bold text-[#475569]">
                B–F. Program, Tata Kelola &amp; Inovasi
              </p>
              <ul className="space-y-1">
                {otherUnits.map((unit) => {
                  const active = selectedView === unit.id;
                  const Icon = getUnitIcon(unit.id);
                  const letter = unit.groupLabel.split('.')[0];
                  const children = units.filter(
                    (c) => c.parentUnitId === unit.id,
                  );
                  const isClusterExpanded = expandedClusters[unit.id] ?? true;
                  return (
                    <li key={unit.id}>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            selectNavUnit(unit.id);
                            if (children.length > 0) {
                              setExpandedClusters((prev) => ({
                                ...prev,
                                [unit.id]: true,
                              }));
                            }
                          }}
                          className={`flex-1 min-w-0 flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left cursor-pointer ${
                            active
                              ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]/80 font-semibold'
                              : 'text-[#334155] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {letter}. {unit.shortName}
                          </span>
                        </button>
                        {children.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedClusters((prev) => ({
                                ...prev,
                                [unit.id]: !(prev[unit.id] ?? true),
                              }))
                            }
                            aria-label={
                              isClusterExpanded
                                ? `Tutup sub-menu ${unit.shortName}`
                                : `Buka sub-menu ${unit.shortName}`
                            }
                            className="p-1.5 text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded-md cursor-pointer shrink-0"
                          >
                            {isClusterExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>

                      {children.length > 0 && isClusterExpanded && (
                        <ul className="mt-1 ml-4 pl-2.5 border-l border-[#E2E8F0] space-y-0.5">
                          {children.map((sub) => {
                            const subActive = selectedView === sub.id;
                            const SubIcon = getUnitIcon(sub.id);
                            return (
                              <li key={sub.id}>
                                <button
                                  type="button"
                                  title={sub.shortName}
                                  onClick={() => selectNavUnit(sub.id)}
                                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors text-left cursor-pointer ${
                                    subActive
                                      ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]/80 font-semibold'
                                      : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                                  }`}
                                >
                                  <SubIcon className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">
                                    {sub.shortName}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Bottom Menu: Catatan Khusus & Agenda Kegiatan */}
            {bottomUnits.length > 0 && (
              <div className="pt-4 border-t border-[#E2E8F0]">
                <p className="px-3 mb-2 text-xs font-bold text-[#475569]">
                  Catatan &amp; Agenda
                </p>
                <ul className="space-y-1">
                  {bottomUnits.map((unit) => {
                    const active = selectedView === unit.id;
                    const Icon = getUnitIcon(unit.id);
                    return (
                      <li key={unit.id}>
                        <button
                          type="button"
                          onClick={() => selectNavUnit(unit.id)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left cursor-pointer ${
                            active
                              ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]/80 font-semibold'
                              : 'text-[#334155] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{unit.shortName}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          {/* Periodic Sync Settings + Employee Profile & Logout */}
          <div className="p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] space-y-3.5">
            <div className="p-3 rounded-lg bg-white border border-[#E2E8F0] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="sync-interval-select"
                  className="text-[11px] font-semibold text-[#334155]"
                >
                  Sinkronisasi Berkala
                </label>
                <button
                  type="button"
                  onClick={() => void performSync(true)}
                  disabled={isSyncing}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] hover:underline cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`}
                  />
                  Perbarui
                </button>
              </div>
              <select
                id="sync-interval-select"
                value={syncIntervalMs}
                onChange={(e) =>
                  handleChangeSyncInterval(
                    Number(e.target.value) as SyncIntervalMs,
                  )
                }
                className="w-full px-2.5 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
              >
                {SYNC_INTERVAL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {lastSyncedAt && (
                <p className="text-[11px] font-mono-tabular text-[#64748B]">
                  Sinkron terakhir:{' '}
                  {lastSyncedAt.toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </p>
              )}
            </div>

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#0F766E] text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
                {session.user.nama
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => part[0]?.toUpperCase() ?? '')
                  .join('') || 'PK'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#0F172A] truncate">
                  {session.user.nama}
                </p>
                <p className="text-xs font-mono-tabular text-[#64748B] truncate mt-0.5">
                  {session.user.authType === 'portal' ||
                  (session.user.role === 'admin' && session.user.userId)
                    ? session.user.userId || session.user.nip
                    : `NIP: ${session.user.nip}`}
                </p>
                <p className="text-[11px] text-[#0F766E] font-medium truncate mt-0.5">
                  {session.user.role === 'admin'
                    ? 'Administrator Sistem'
                    : session.user.jabatan}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSession(null);
                setUnitDetail(null);
              }}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-[#334155] hover:text-[#DC2626] bg-white hover:bg-red-50 border border-[#E2E8F0] rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 p-5 sm:p-8 lg:p-10 max-w-[1200px]">
          {globalError && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm flex items-center justify-between gap-4"
            >
              <span>{globalError}</span>
              <button
                type="button"
                onClick={() => setGlobalError(null)}
                className="text-xs font-semibold underline cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {selectedView === 'overview' ? (
            <OverviewView
              units={units}
              stats={stats}
              employeeCount={employeeCount}
              loading={overviewLoading}
              onSelectUnit={(uid) => selectNavUnit(uid)}
              onOpenAnalysis={(scope) => setAnalysisScope(scope)}
            />
          ) : selectedView === 'admin-employees' &&
            session.user.role === 'admin' ? (
            <AdminEmployeesView
              token={session.token}
              syncTrigger={adminSyncTick}
              onEmployeeChanged={async () => {
                await loadOverview(session.token, true);
              }}
              onSessionRefreshed={(newSession) => {
                setSession(newSession);
              }}
            />
          ) : (
            <UnitWorkspace
              token={session.token}
              detail={unitDetail}
              loading={unitLoading}
              currentUser={session.user}
              onRefresh={refreshActiveUnitAndOverview}
              onSelectUnit={(uid) => selectNavUnit(uid)}
              onOpenAnalysis={() => setAnalysisScope(activeAiScope)}
              onCreateGeneral={async (payload) => {
                if (selectedView === 'admin-employees') return 0;
                const created = await createGeneralData(
                  session.token,
                  selectedView,
                  payload,
                );
                await refreshActiveUnitAndOverview();
                return created.id;
              }}
              onUpdateGeneral={async (id, payload) => {
                if (selectedView === 'admin-employees') return id;
                await updateGeneralData(
                  session.token,
                  selectedView,
                  id,
                  payload,
                );
                await refreshActiveUnitAndOverview();
                return id;
              }}
              onDeleteGeneral={async (id) => {
                if (selectedView === 'admin-employees') return;
                await deleteGeneralData(session.token, selectedView, id);
                await refreshActiveUnitAndOverview();
              }}
              onCreateCapaian={async (payload) => {
                if (selectedView === 'admin-employees') return 0;
                const created = await createCapaian(
                  session.token,
                  selectedView,
                  payload,
                );
                await refreshActiveUnitAndOverview();
                return created.id;
              }}
              onUpdateCapaian={async (id, payload) => {
                if (selectedView === 'admin-employees') return id;
                await updateCapaian(session.token, selectedView, id, payload);
                await refreshActiveUnitAndOverview();
                return id;
              }}
              onDeleteCapaian={async (id) => {
                if (selectedView === 'admin-employees') return;
                await deleteCapaian(session.token, selectedView, id);
                await refreshActiveUnitAndOverview();
              }}
              onCreateLink={async (kind, payload) => {
                if (selectedView === 'admin-employees') return 0;
                const created = await createUnitLink(
                  session.token,
                  selectedView,
                  {
                    kind,
                    ...payload,
                  },
                );
                await refreshActiveUnitAndOverview();
                return created.id;
              }}
              onUpdateLink={async (id, payload) => {
                if (selectedView === 'admin-employees') return id;
                await updateUnitLink(session.token, selectedView, id, payload);
                await refreshActiveUnitAndOverview();
                return id;
              }}
              onDeleteLink={async (id) => {
                if (selectedView === 'admin-employees') return;
                await deleteUnitLink(session.token, selectedView, id);
                await refreshActiveUnitAndOverview();
              }}
            />
          )}
        </main>
      </div>

      {analysisScope && (
        <DeepAnalysisModal
          token={session.token}
          initialScope={analysisScope}
          onClose={() => setAnalysisScope(null)}
        />
      )}
    </div>
  );
}
