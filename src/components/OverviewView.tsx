import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  Building2,
  FileSpreadsheet,
  FolderKanban,
  Link2,
  Search,
} from 'lucide-react';
import type { UnitDefinition, UnitId, UnitSummaryStats } from '../types.ts';

interface OverviewViewProps {
  units: UnitDefinition[];
  stats: UnitSummaryStats[];
  employeeCount: number;
  loading: boolean;
  onSelectUnit: (unitId: UnitId) => void;
  onOpenAnalysis: (unitId: UnitId | 'all') => void;
}

type GroupFilter =
  | 'all'
  | 'ilp'
  | 'program'
  | 'governance'
  | 'inovasi'
  | 'catatan-agenda';

export function OverviewView({
  units,
  stats,
  employeeCount,
  loading,
  onSelectUnit,
  onOpenAnalysis,
}: OverviewViewProps) {
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const statsMap = new Map(stats.map((s) => [s.unitId, s]));

  const totalGeneral = stats.reduce((acc, s) => acc + s.generalCount, 0);
  const totalCapaian = stats.reduce((acc, s) => acc + s.capaianCount, 0);
  const totalLinks = stats.reduce(
    (acc, s) => acc + s.laporanCount + s.dataLinkCount,
    0,
  );
  const overallAvg =
    stats.length > 0
      ? (
          stats.reduce((acc, s) => acc + s.avgCapaianPct, 0) / stats.length
        ).toFixed(1)
      : '0.0';
  const overallNumeric = Number(overallAvg);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filterUnit = (u: UnitDefinition) =>
    !normalizedQuery ||
    u.name.toLowerCase().includes(normalizedQuery) ||
    u.shortName.toLowerCase().includes(normalizedQuery) ||
    u.code.toLowerCase().includes(normalizedQuery) ||
    u.description.toLowerCase().includes(normalizedQuery);

  const allGroups: Array<{
    key: Exclude<GroupFilter, 'all'>;
    title: string;
    subtitle: string;
    items: UnitDefinition[];
  }> = [
    {
      key: 'ilp',
      title: 'A. Data Integrasi Layanan Primer (ILP)',
      subtitle:
        'Lima kluster layanan kesehatan siklus hidup termasuk Mutu & Audit Internal',
      items: units.filter((u) => u.group === 'ilp' && filterUnit(u)),
    },
    {
      key: 'program',
      title: 'B–C. Anggaran Operasional (BOK) & Program UKM',
      subtitle:
        'Pengelolaan anggaran BOK serta program Upaya Kesehatan Masyarakat',
      items: units.filter(
        (u) => (u.group === 'bok' || u.group === 'ukm') && filterUnit(u),
      ),
    },
    {
      key: 'governance',
      title: 'D–E. Zona Integritas & Kepatuhan Ombudsman',
      subtitle:
        'Reformasi birokrasi WBK/WBBM, survei kepuasan, dan kepatuhan layanan publik',
      items: units.filter(
        (u) => (u.group === 'zi' || u.group === 'ombudsmen') && filterUnit(u),
      ),
    },
    {
      key: 'inovasi',
      title: 'F. Inovasi Layanan & Program',
      subtitle:
        'Pengembangan inovasi pelayanan publik, pemberdayaan masyarakat, dan digitalisasi puskesmas',
      items: units.filter((u) => u.group === 'inovasi' && filterUnit(u)),
    },
    {
      key: 'catatan-agenda',
      title: 'Catatan Khusus & Agenda Kegiatan',
      subtitle:
        'Memo arahan pimpinan, catatan tindak lanjut prioritas, serta jadwal agenda kegiatan puskesmas',
      items: units.filter((u) => u.group === 'catatan-agenda' && filterUnit(u)),
    },
  ];

  const visibleGroups = allGroups.filter(
    (g) => (groupFilter === 'all' || g.key === groupFilter) && g.items.length > 0,
  );

  return (
    <div className="space-y-8">
      {/* Executive Hero Banner */}
      <section className="relative overflow-hidden rounded-xl bg-[#0C312E] text-white border border-[#0F4944]">
        {!heroImgFailed && (
          <img
            src="/src/assets/images/puskesmas_kebonagung_facade_1796641169167.jpg"
            alt="Fasilitas Puskesmas Kebonagung"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-30"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#092725] via-[#0C3531]/95 to-[#0F4C46]/80" />

        <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2.5">
            <div className="flex items-center gap-2 text-xs text-teal-200 font-medium">
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span>Puskesmas Kebonagung</span>
              <span aria-hidden="true">·</span>
              <span>Ikhtisar Basis Data Terpadu</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
              Direktori Program &amp; Kluster Layanan Primer
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              Pantau kelengkapan Data Umum, Capaian Program, Link Laporan Kegiatan, dan Link Data Program untuk seluruh Kluster ILP 1–5, Mutu, Audit Internal, BOK, UKM, Zona Integritas, Ombudsman, dan Inovasi.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAnalysis('all')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-teal-50 text-[#0F4C46] text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <BrainCircuit className="w-4 h-4 text-[#0F766E]" />
              Analisis Lintas Program
            </button>
            <p className="text-xs text-teal-100/90 font-mono-tabular">
              {units.length} unit aktif · {totalCapaian} indikator dipantau
            </p>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#0F766E]/40 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475569]">
              Unit &amp; Kluster Aktif
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] flex items-center justify-center">
              <FolderKanban className="w-4 h-4 text-[#0F766E]" />
            </div>
          </div>
          <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#0F172A]">
            {units.length}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B]">
            ILP 1–5 · BOK · UKM · ZI · OMB · INV
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#0F766E]/40 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475569]">
              Rata-Rata Capaian Program
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] flex items-center justify-center">
              <BarChart3 className="w-4 h-4 text-[#0F766E]" />
            </div>
          </div>
          <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#0F172A]">
            {loading ? '—' : `${overallAvg}%`}
          </p>
          <div className="mt-2.5 flex items-center gap-2.5">
            <div className="flex-1 h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0F766E] rounded-full transition-all duration-300"
                style={{ width: `${Math.min(Math.max(overallNumeric, 0), 100)}%` }}
              />
            </div>
            <span className="text-xs text-[#64748B] shrink-0">
              {totalCapaian} indikator
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#0F766E]/40 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475569]">
              Dokumen Data Umum
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
            </div>
          </div>
          <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#0F172A]">
            {loading ? '—' : totalGeneral}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B]">
            Dikelola oleh {employeeCount} karyawan terdaftar
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#0F766E]/40 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475569]">
              Tautan Laporan &amp; Data
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] flex items-center justify-center">
              <Link2 className="w-4 h-4 text-[#0F766E]" />
            </div>
          </div>
          <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#0F172A]">
            {loading ? '—' : totalLinks}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B]">
            Repositori kegiatan &amp; dataset terhubung
          </p>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter Kelompok Unit"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-white border border-[#E2E8F0] rounded-lg self-start"
        >
          {(
            [
              { id: 'all', label: 'Semua Unit' },
              { id: 'ilp', label: 'Data ILP' },
              { id: 'program', label: 'BOK & UKM' },
              { id: 'governance', label: 'ZI & Ombudsmen' },
              { id: 'inovasi', label: 'Inovasi' },
              { id: 'catatan-agenda', label: 'Catatan & Agenda' },
            ] as Array<{ id: GroupFilter; label: string }>
          ).map((tab) => {
            const active = groupFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setGroupFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0F766E] text-white'
                    : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kluster, unit, atau kode..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
          />
        </div>
      </div>

      {/* Grouped Program Directory Tables */}
      {visibleGroups.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-12 text-center">
          <p className="text-sm font-semibold text-[#0F172A]">
            Tidak ada unit atau kluster yang cocok dengan pencarian
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            Ubah kata kunci pencarian atau pilih filter &ldquo;Semua Unit&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setGroupFilter('all');
              setSearchQuery('');
            }}
            className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors cursor-pointer"
          >
            Tampilkan Semua Unit
          </button>
        </div>
      ) : (
        visibleGroups.map((group) => (
          <section key={group.title} className="space-y-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                {group.title}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">{group.subtitle}</p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                      <th className="py-3 px-4 w-24">Kode</th>
                      <th className="py-3 px-4">Unit / Program</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">
                        a. Data Umum
                      </th>
                      <th className="py-3 px-4 whitespace-nowrap w-48">
                        b. Capaian
                      </th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">
                        c. Link Laporan
                      </th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">
                        d. Link Data
                      </th>
                      <th className="py-3 px-4 text-right w-28">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-sm">
                    {group.items.map((unit) => {
                      const s = statsMap.get(unit.id);
                      const pct = s?.avgCapaianPct ?? 0;
                      const clampedPct = Math.min(Math.max(pct, 0), 100);
                      const pctColor =
                        pct >= 90
                          ? 'text-[#16A34A]'
                          : pct >= 75
                            ? 'text-[#D97706]'
                            : 'text-[#DC2626]';
                      const barColor =
                        pct >= 90
                          ? 'bg-[#16A34A]'
                          : pct >= 75
                            ? 'bg-[#D97706]'
                            : 'bg-[#DC2626]';

                      return (
                        <tr
                          key={unit.id}
                          onClick={() => onSelectUnit(unit.id)}
                          className="hover:bg-[#F0FDFA]/45 transition-colors cursor-pointer group"
                        >
                          <td className="py-3.5 px-4 font-mono-tabular text-xs font-semibold text-[#0F766E] whitespace-nowrap">
                            {unit.code}
                          </td>
                          <td
                            className={`py-3.5 px-4 ${
                              unit.parentUnitId ? 'pl-8' : ''
                            }`}
                          >
                            <p className="font-semibold text-[#0F172A] group-hover:text-[#0F766E] transition-colors">
                              {unit.parentUnitId
                                ? `↳ ${unit.shortName}`
                                : unit.name}
                            </p>
                            <p className="text-xs text-[#64748B] mt-0.5 line-clamp-1">
                              {unit.description}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-tabular text-[#0F172A]">
                            {s?.generalCount ?? 0}
                          </td>
                          <td className="py-3.5 px-4 font-mono-tabular">
                            <div className="flex items-center gap-2.5">
                              <div className="flex-1 h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden min-w-[52px]">
                                <div
                                  className={`h-full rounded-full ${barColor}`}
                                  style={{ width: `${clampedPct}%` }}
                                />
                              </div>
                              <span
                                className={`text-xs font-semibold ${pctColor} whitespace-nowrap`}
                              >
                                {pct.toFixed(1)}%
                              </span>
                              <span className="text-xs text-[#64748B] whitespace-nowrap">
                                ({s?.capaianCount ?? 0})
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-tabular text-[#0F172A]">
                            {s?.laporanCount ?? 0}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-tabular text-[#0F172A]">
                            {s?.dataLinkCount ?? 0}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectUnit(unit.id);
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] group-hover:bg-[#0F766E] group-hover:text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
                            >
                              Kelola
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        ))
      )}
    </div>
  );
}
