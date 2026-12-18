import { useState } from 'react';
import {
  Archive,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  PUSKESMAS_UNITS,
  type EmployeeUser,
  type RecordAttachment,
  type SectionTabId,
  type UnitDetailPayload,
  type UnitId,
} from '../types.ts';
import {
  AttachmentInlineList,
  PhotoLightboxModal,
} from './AttachmentViewer.tsx';
import { RecordModal, type ModalEditTarget } from './RecordModal.tsx';

interface UnitWorkspaceProps {
  token: string;
  detail: UnitDetailPayload | null;
  loading: boolean;
  currentUser: EmployeeUser;
  onRefresh: () => Promise<void>;
  onSelectUnit: (unitId: UnitId) => void;
  onOpenAnalysis: () => void;
  onCreateGeneral: (payload: {
    kodeDokumen: string;
    judul: string;
    penanggungJawab: string;
    nipPj: string;
    periode: string;
    sasaran: string;
    ringkasan: string;
    status: 'Aktif' | 'Dalam Review' | 'Arsip';
  }) => Promise<number>;
  onUpdateGeneral: (
    id: number,
    payload: {
      kodeDokumen: string;
      judul: string;
      penanggungJawab: string;
      nipPj: string;
      periode: string;
      sasaran: string;
      ringkasan: string;
      status: 'Aktif' | 'Dalam Review' | 'Arsip';
    },
  ) => Promise<number>;
  onDeleteGeneral: (id: number) => Promise<void>;
  onCreateCapaian: (payload: {
    indikator: string;
    periode: string;
    target: number;
    realisasi: number;
    satuan: string;
    penanggungJawab: string;
    catatan: string;
  }) => Promise<number>;
  onUpdateCapaian: (
    id: number,
    payload: {
      indikator: string;
      periode: string;
      target: number;
      realisasi: number;
      satuan: string;
      penanggungJawab: string;
      catatan: string;
    },
  ) => Promise<number>;
  onDeleteCapaian: (id: number) => Promise<void>;
  onCreateLink: (
    kind: 'laporan' | 'data',
    payload: {
      judul: string;
      kategori: string;
      tanggal: string;
      url: string;
      keterangan: string;
    },
  ) => Promise<number>;
  onUpdateLink: (
    id: number,
    payload: {
      judul: string;
      kategori: string;
      tanggal: string;
      url: string;
      keterangan: string;
    },
  ) => Promise<number>;
  onDeleteLink: (id: number) => Promise<void>;
}

const TABS: Array<{ id: SectionTabId; prefix: string; label: string }> = [
  { id: 'data-umum', prefix: 'a.', label: 'Data Umum' },
  { id: 'capaian-program', prefix: 'b.', label: 'Capaian Program' },
  { id: 'link-laporan', prefix: 'c.', label: 'Link Laporan Kegiatan' },
  { id: 'link-data', prefix: 'd.', label: 'Link Data Program' },
];

export function UnitWorkspace({
  token,
  detail,
  loading,
  currentUser,
  onRefresh,
  onSelectUnit,
  onOpenAnalysis,
  onCreateGeneral,
  onUpdateGeneral,
  onDeleteGeneral,
  onCreateCapaian,
  onUpdateCapaian,
  onDeleteCapaian,
  onCreateLink,
  onUpdateLink,
  onDeleteLink,
}: UnitWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<SectionTabId>('data-umum');
  const [query, setQuery] = useState('');
  const [modalTarget, setModalTarget] = useState<ModalEditTarget | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<RecordAttachment | null>(
    null,
  );
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'general' | 'capaian' | 'link';
    id: number;
    label: string;
  } | null>(null);

  if (loading || !detail) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-20 bg-[#E2E8F0]/60 rounded-lg" />
        <div className="h-12 bg-[#E2E8F0]/60 rounded-lg" />
        <div className="h-64 bg-[#E2E8F0]/60 rounded-lg" />
      </div>
    );
  }

  const { unit, generalData, capaianProgram, laporanLinks, dataLinks } = detail;
  const normalizedQuery = query.trim().toLowerCase();

  const filteredGeneral = generalData.filter(
    (g) =>
      !normalizedQuery ||
      g.judul.toLowerCase().includes(normalizedQuery) ||
      g.penanggungJawab.toLowerCase().includes(normalizedQuery) ||
      g.kodeDokumen.toLowerCase().includes(normalizedQuery) ||
      g.ringkasan.toLowerCase().includes(normalizedQuery),
  );

  const filteredCapaian = capaianProgram.filter(
    (c) =>
      !normalizedQuery ||
      c.indikator.toLowerCase().includes(normalizedQuery) ||
      c.penanggungJawab.toLowerCase().includes(normalizedQuery) ||
      c.periode.toLowerCase().includes(normalizedQuery),
  );

  const filteredLaporan = laporanLinks.filter(
    (l) =>
      !normalizedQuery ||
      l.judul.toLowerCase().includes(normalizedQuery) ||
      l.kategori.toLowerCase().includes(normalizedQuery) ||
      l.keterangan.toLowerCase().includes(normalizedQuery),
  );

  const filteredDataLinks = dataLinks.filter(
    (l) =>
      !normalizedQuery ||
      l.judul.toLowerCase().includes(normalizedQuery) ||
      l.kategori.toLowerCase().includes(normalizedQuery) ||
      l.keterangan.toLowerCase().includes(normalizedQuery),
  );

  function openAddModal() {
    if (activeTab === 'data-umum') setModalTarget({ type: 'general' });
    else if (activeTab === 'capaian-program') setModalTarget({ type: 'capaian' });
    else if (activeTab === 'link-laporan') setModalTarget({ type: 'laporan' });
    else setModalTarget({ type: 'data' });
  }

  function handleCopyUrl(id: number, url: string) {
    navigator.clipboard?.writeText(url).then(() => {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    });
  }

  function handleExportCsv() {
    const escapeCell = (val: string | number) =>
      `"${String(val).replace(/"/g, '""')}"`;

    let rows: string[] = [];
    if (activeTab === 'data-umum') {
      rows = [
        ['Kode', 'Judul', 'Penanggung Jawab', 'NIP PJ', 'Periode', 'Sasaran', 'Status', 'Ringkasan'].map(escapeCell).join(','),
        ...filteredGeneral.map((g) =>
          [g.kodeDokumen, g.judul, g.penanggungJawab, g.nipPj, g.periode, g.sasaran, g.status, g.ringkasan]
            .map(escapeCell)
            .join(','),
        ),
      ];
    } else if (activeTab === 'capaian-program') {
      rows = [
        ['Indikator', 'Periode', 'Target', 'Realisasi', 'Satuan', 'Capaian %', 'Penanggung Jawab', 'Catatan'].map(escapeCell).join(','),
        ...filteredCapaian.map((c) => {
          const pct = c.target > 0 ? ((c.realisasi / c.target) * 100).toFixed(1) : '0.0';
          return [c.indikator, c.periode, c.target, c.realisasi, c.satuan, pct, c.penanggungJawab, c.catatan]
            .map(escapeCell)
            .join(',');
        }),
      ];
    } else {
      const list = activeTab === 'link-laporan' ? filteredLaporan : filteredDataLinks;
      rows = [
        ['Judul', 'Kategori', 'Tanggal', 'URL', 'Pengunggah', 'Keterangan'].map(escapeCell).join(','),
        ...list.map((l) =>
          [l.judul, l.kategori, l.tanggal, l.url, l.pengunggah, l.keterangan]
            .map(escapeCell)
            .join(','),
        ),
      ];
    }

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `puskesmas-kebonagung-${unit.id}-${activeTab}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(downloadUrl);
  }

  return (
    <div className="space-y-6">
      {/* Unit Header Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start gap-4 min-w-0">
          <div className="hidden sm:flex w-12 h-12 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] items-center justify-center shrink-0">
            <span className="font-mono-tabular text-xs font-bold text-[#0F766E]">
              {unit.code}
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-[#64748B] mb-1">
              <span className="font-semibold text-[#0F766E]">{unit.groupLabel}</span>
              <span aria-hidden="true">/</span>
              <span className="font-mono-tabular">{unit.code}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight [text-wrap:balance]">
              {unit.name}
            </h1>
            <p className="mt-1.5 text-sm text-[#475569] max-w-3xl leading-relaxed">
              {unit.description}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#334155] bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={onOpenAnalysis}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] hover:bg-[#CCFBF1] border border-[#99F6E4] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Evaluasi AI Unit Ini
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Entri
          </button>
        </div>
      </div>

      {/* Sub-Menu Kluster (otomatis untuk Kluster yang memiliki sub-bidang) */}
      {(() => {
        const activeParentId =
          unit.parentUnitId ??
          (PUSKESMAS_UNITS.some((u) => u.parentUnitId === unit.id)
            ? unit.id
            : null);
        if (!activeParentId) return null;
        const clusterUnits = PUSKESMAS_UNITS.filter(
          (u) => u.id === activeParentId || u.parentUnitId === activeParentId,
        );
        const parentUnit = clusterUnits.find((u) => u.id === activeParentId);
        if (!parentUnit || clusterUnits.length <= 1) return null;
        const childUnits = clusterUnits.filter((u) => u.id !== activeParentId);
        const childCount = childUnits.length;
        const clusterLabel = parentUnit.shortName.replace(/^Kluster\s+/i, '');
        const hasSubGroups = childUnits.some((u) => Boolean(u.subGroup));

        const subGroupSections: Array<{ label: string; items: typeof childUnits }> = [];
        if (hasSubGroups) {
          for (const child of childUnits) {
            const grp = child.subGroup ?? 'Lainnya';
            let existing = subGroupSections.find((s) => s.label === grp);
            if (!existing) {
              existing = { label: grp, items: [] };
              subGroupSections.push(existing);
            }
            existing.items.push(child);
          }
        }

        return (
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-bold text-[#334155]">
                Menu {parentUnit.shortName}
              </span>
              <span className="text-[11px] font-medium text-[#64748B]">
                Utama + {childCount} Bidang {clusterLabel}
              </span>
            </div>
            {hasSubGroups ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectUnit(parentUnit.id)}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      unit.id === parentUnit.id
                        ? 'bg-[#0F766E] text-white shadow-xs'
                        : 'bg-white text-[#334155] border border-[#E2E8F0] hover:border-[#0F766E]/40 hover:text-[#0F766E]'
                    }`}
                  >
                    Utama · {parentUnit.shortName}
                  </button>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {subGroupSections.map((section) => (
                    <div
                      key={section.label}
                      className="p-2.5 bg-white/80 border border-[#E2E8F0] rounded-lg space-y-1.5"
                    >
                      <p className="text-[11px] font-bold text-[#0F766E] px-0.5">
                        {section.label}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {section.items.map((sub) => {
                          const active = unit.id === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => onSelectUnit(sub.id)}
                              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                active
                                  ? 'bg-[#0F766E] text-white shadow-xs'
                                  : 'bg-white text-[#334155] border border-[#E2E8F0] hover:border-[#0F766E]/40 hover:text-[#0F766E]'
                              }`}
                            >
                              {sub.shortName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {clusterUnits.map((sub) => {
                  const active = unit.id === sub.id;
                  const label =
                    sub.id === activeParentId
                      ? `Utama · ${parentUnit.shortName}`
                      : sub.shortName;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => onSelectUnit(sub.id)}
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#0F766E] text-white shadow-xs'
                          : 'bg-white text-[#334155] border border-[#E2E8F0] hover:border-[#0F766E]/40 hover:text-[#0F766E]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Sub-navigation Tabs + Search Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Bagian Data Unit"
          className="flex flex-wrap items-center gap-1 p-1 bg-white border border-[#E2E8F0] rounded-lg"
        >
          {TABS.map((tab) => {
            const count =
              tab.id === 'data-umum'
                ? generalData.length
                : tab.id === 'capaian-program'
                  ? capaianProgram.length
                  : tab.id === 'link-laporan'
                    ? laporanLinks.length
                    : dataLinks.length;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#0F766E] text-white'
                    : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
                }`}
              >
                <span
                  className={`font-mono-tabular ${
                    active ? 'text-teal-100' : 'text-[#0F766E]'
                  }`}
                >
                  {tab.prefix}
                </span>
                <span>{tab.label}</span>
                <span
                  className={`font-mono-tabular ${
                    active ? 'text-teal-100' : 'text-[#64748B]'
                  }`}
                >
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari di bagian ini..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
          />
        </div>
      </div>

      {/* Inline Delete Confirmation */}
      {confirmDelete && (
        <div
          role="alertdialog"
          aria-label="Konfirmasi penghapusan"
          className="p-4 bg-red-50 border border-red-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-sm text-red-900">
            Hapus entri <span className="font-semibold">&ldquo;{confirmDelete.label}&rdquo;</span>? Tindakan ini tidak dapat dibatalkan.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDelete(null)}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] text-[#334155] rounded-md cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={async () => {
                const target = confirmDelete;
                setConfirmDelete(null);
                if (target.kind === 'general') await onDeleteGeneral(target.id);
                else if (target.kind === 'capaian') await onDeleteCapaian(target.id);
                else await onDeleteLink(target.id);
              }}
              className="px-3 py-1.5 text-xs font-semibold bg-[#DC2626] hover:bg-red-700 text-white rounded-md cursor-pointer"
            >
              Ya, Hapus
            </button>
          </div>
        </div>
      )}

      {/* TAB a: Data Umum */}
      {activeTab === 'data-umum' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          {filteredGeneral.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-semibold text-[#0F172A]">
                Belum ada entri Data Umum yang sesuai
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Tambahkan profil dokumen, penanggung jawab, atau lampiran file, foto, dan tautan URL untuk unit ini.
              </p>
              <button
                type="button"
                onClick={openAddModal}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Data Umum
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {filteredGeneral.map((item) => (
                <div key={item.id} className="p-5 sm:p-6 hover:bg-[#F8FAFC]/60 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                        <span className="font-mono-tabular font-semibold text-[#0F766E]">
                          {item.kodeDokumen}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.periode}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-[#0F172A]">
                          {item.status === 'Aktif' && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                          )}
                          {item.status === 'Dalam Review' && (
                            <Clock className="w-3.5 h-3.5 text-[#D97706]" />
                          )}
                          {item.status === 'Arsip' && (
                            <Archive className="w-3.5 h-3.5 text-[#64748B]" />
                          )}
                          {item.status}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-[#0F172A]">
                        {item.judul}
                      </h3>
                      <p className="text-sm text-[#334155] leading-relaxed max-w-3xl">
                        {item.ringkasan || 'Tidak ada ringkasan tambahan.'}
                      </p>

                      <AttachmentInlineList
                        token={token}
                        attachments={item.attachments}
                        onPreviewPhoto={(photo) => setPreviewPhoto(photo)}
                      />
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setModalTarget({ type: 'general', record: item })
                        }
                        aria-label={`Edit ${item.judul}`}
                        className="p-2 text-[#475569] hover:text-[#0F766E] border border-[#E2E8F0] rounded-md bg-white cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDelete({
                            kind: 'general',
                            id: item.id,
                            label: item.judul,
                          })
                        }
                        aria-label={`Hapus ${item.judul}`}
                        className="p-2 text-[#475569] hover:text-[#DC2626] border border-[#E2E8F0] rounded-md bg-white cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#F1F5F9] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-[#64748B]">Penanggung Jawab:</span>{' '}
                      <span className="font-medium text-[#0F172A]">
                        {item.penanggungJawab}
                      </span>
                      {item.nipPj && (
                        <span className="font-mono-tabular text-[#64748B] ml-1">
                          ({item.nipPj})
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-[#64748B]">Sasaran:</span>{' '}
                      <span className="font-medium text-[#0F172A]">
                        {item.sasaran || '—'}
                      </span>
                    </div>
                    <div className="sm:text-right text-[#64748B]">
                      Diperbarui oleh {item.updatedBy}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB b: Capaian Program */}
      {activeTab === 'capaian-program' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          {filteredCapaian.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-semibold text-[#0F172A]">
                Belum ada indikator Capaian Program
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Catat target, realisasi indikator kinerja, serta lampiran file, foto, atau tautan pendukung.
              </p>
              <button
                type="button"
                onClick={openAddModal}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Indikator Capaian
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                    <th className="py-3 px-4">Indikator, Catatan &amp; Lampiran</th>
                    <th className="py-3 px-4 whitespace-nowrap">Periode</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">
                      Target
                    </th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">
                      Realisasi
                    </th>
                    <th className="py-3 px-4 w-44">Capaian</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 text-right w-24">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {filteredCapaian.map((c) => {
                    const pct =
                      c.target > 0 ? (c.realisasi / c.target) * 100 : 0;
                    const clamped = Math.min(Math.max(pct, 0), 100);
                    const statusLabel =
                      pct >= 95
                        ? 'Tercapai'
                        : pct >= 80
                          ? 'Mendekati'
                          : 'Perlu Perhatian';
                    const barColor =
                      pct >= 95
                        ? 'bg-[#16A34A]'
                        : pct >= 80
                          ? 'bg-[#D97706]'
                          : 'bg-[#DC2626]';
                    const textColor =
                      pct >= 95
                        ? 'text-[#16A34A]'
                        : pct >= 80
                          ? 'text-[#D97706]'
                          : 'text-[#DC2626]';

                    return (
                      <tr
                        key={c.id}
                        className="hover:bg-[#F8FAFC] transition-colors align-top"
                      >
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-[#0F172A]">
                            {c.indikator}
                          </p>
                          <p className="text-xs text-[#64748B] mt-0.5">
                            PJ: {c.penanggungJawab}
                            {c.catatan ? ` · ${c.catatan}` : ''}
                          </p>
                          <AttachmentInlineList
                            token={token}
                            attachments={c.attachments}
                            onPreviewPhoto={(photo) => setPreviewPhoto(photo)}
                          />
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#475569] whitespace-nowrap">
                          {c.periode}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular text-[#475569] whitespace-nowrap">
                          {c.target} {c.satuan}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-[#0F172A] whitespace-nowrap">
                          {c.realisasi} {c.satuan}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                              <div
                                className={`h-full ${barColor}`}
                                style={{ width: `${clamped}%` }}
                              />
                            </div>
                            <span className="font-mono-tabular text-xs font-semibold text-[#0F172A] w-12 text-right">
                              {pct.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`text-xs font-semibold ${textColor}`}>
                            {statusLabel}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setModalTarget({ type: 'capaian', record: c })
                              }
                              aria-label={`Edit ${c.indikator}`}
                              className="p-1.5 text-[#475569] hover:text-[#0F766E] rounded cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  kind: 'capaian',
                                  id: c.id,
                                  label: c.indikator,
                                })
                              }
                              aria-label={`Hapus ${c.indikator}`}
                              className="p-1.5 text-[#475569] hover:text-[#DC2626] rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB c & d: Link Laporan Kegiatan & Link Data Program */}
      {(activeTab === 'link-laporan' || activeTab === 'link-data') && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          {(() => {
            const list =
              activeTab === 'link-laporan' ? filteredLaporan : filteredDataLinks;
            const kind = activeTab === 'link-laporan' ? 'laporan' : 'data';

            if (list.length === 0) {
              return (
                <div className="p-12 text-center">
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {kind === 'laporan'
                      ? 'Belum ada Link Laporan Kegiatan'
                      : 'Belum ada Link Data Program'}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    {kind === 'laporan'
                      ? 'Simpan file laporan kegiatan, foto dokumentasi, atau tautan URL pada unit ini.'
                      : 'Simpan file dataset, foto dokumentasi, atau tautan URL repositori data program.'}
                  </p>
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Entri
                  </button>
                </div>
              );
            }

            return (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                      <th className="py-3 px-4">Judul, Keterangan &amp; Lampiran</th>
                      <th className="py-3 px-4 whitespace-nowrap">Kategori</th>
                      <th className="py-3 px-4 whitespace-nowrap">Tanggal</th>
                      <th className="py-3 px-4 whitespace-nowrap">Tautan Utama</th>
                      <th className="py-3 px-4 text-right w-24">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-sm">
                    {list.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-[#F8FAFC] transition-colors align-top"
                      >
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-[#0F172A]">
                            {item.judul}
                          </p>
                          <p className="text-xs text-[#64748B] mt-0.5">
                            {item.keterangan || 'Tidak ada keterangan tambahan'} · Pengunggah: {item.pengunggah}
                          </p>
                          <AttachmentInlineList
                            token={token}
                            attachments={item.attachments}
                            onPreviewPhoto={(photo) => setPreviewPhoto(photo)}
                          />
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#475569] whitespace-nowrap">
                          {item.kategori}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-xs text-[#475569] whitespace-nowrap">
                          {item.tanggal}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {item.url ? (
                            <div className="inline-flex items-center gap-2">
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
                              >
                                Buka Tautan
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={() => handleCopyUrl(item.id, item.url)}
                                aria-label="Salin URL"
                                className="p-1.5 text-[#64748B] hover:text-[#0F172A] border border-[#E2E8F0] rounded cursor-pointer"
                              >
                                {copiedId === item.id ? (
                                  <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-[#64748B]">
                              Lihat lampiran
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setModalTarget({ type: kind, record: item })
                              }
                              aria-label={`Edit ${item.judul}`}
                              className="p-1.5 text-[#475569] hover:text-[#0F766E] rounded cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  kind: 'link',
                                  id: item.id,
                                  label: item.judul,
                                })
                              }
                              aria-label={`Hapus ${item.judul}`}
                              className="p-1.5 text-[#475569] hover:text-[#DC2626] rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </div>
      )}

      {modalTarget && (
        <RecordModal
          token={token}
          unitId={unit.id}
          target={modalTarget}
          unitName={unit.name}
          defaultPjName={currentUser.nama}
          defaultPjNip={currentUser.nip}
          onClose={() => setModalTarget(null)}
          onAttachmentsUpdated={onRefresh}
          onSaveGeneral={async (payload, editId) => {
            if (editId) return await onUpdateGeneral(editId, payload);
            return await onCreateGeneral(payload);
          }}
          onSaveCapaian={async (payload, editId) => {
            if (editId) return await onUpdateCapaian(editId, payload);
            return await onCreateCapaian(payload);
          }}
          onSaveLink={async (kind, payload, editId) => {
            if (editId) return await onUpdateLink(editId, payload);
            return await onCreateLink(kind, payload);
          }}
        />
      )}

      {previewPhoto && (
        <PhotoLightboxModal
          token={token}
          photo={previewPhoto}
          onClose={() => setPreviewPhoto(null)}
        />
      )}
    </div>
  );
}
