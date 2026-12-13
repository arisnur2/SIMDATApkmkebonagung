import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  ImagePlus,
  Link2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  addAttachmentUrl,
  deleteAttachment,
  uploadAttachmentFile,
} from '../lib/api.ts';
import type {
  CapaianRecord,
  GeneralDataRecord,
  LinkRecord,
  RecordAttachment,
  RecordTableType,
  SectionTabId,
  UnitId,
} from '../types.ts';
import {
  AuthImage,
  formatFileSize,
  triggerAttachmentDownload,
} from './AttachmentViewer.tsx';

export type ModalEditTarget =
  | { type: 'general'; record?: GeneralDataRecord }
  | { type: 'capaian'; record?: CapaianRecord }
  | { type: 'laporan'; record?: LinkRecord }
  | { type: 'data'; record?: LinkRecord };

type UploadMenuTab = 'file' | 'photo' | 'url';

interface QueuedFileItem {
  tempId: string;
  kind: 'file' | 'photo';
  file: File;
  previewUrl?: string;
}

interface QueuedUrlItem {
  tempId: string;
  label: string;
  url: string;
}

interface RecordModalProps {
  token: string;
  unitId: UnitId;
  target: ModalEditTarget;
  unitName: string;
  defaultPjName: string;
  defaultPjNip: string;
  onClose: () => void;
  onSaveGeneral: (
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
    editId?: number,
  ) => Promise<number>;
  onSaveCapaian: (
    payload: {
      indikator: string;
      periode: string;
      target: number;
      realisasi: number;
      satuan: string;
      penanggungJawab: string;
      catatan: string;
    },
    editId?: number,
  ) => Promise<number>;
  onSaveLink: (
    kind: 'laporan' | 'data',
    payload: {
      judul: string;
      kategori: string;
      tanggal: string;
      url: string;
      keterangan: string;
    },
    editId?: number,
  ) => Promise<number>;
  onAttachmentsUpdated: () => Promise<void>;
}

const MODAL_TITLES: Record<SectionTabId, string> = {
  'data-umum': 'Data Umum',
  'capaian-program': 'Capaian Program',
  'link-laporan': 'Link Laporan Kegiatan',
  'link-data': 'Link Data Program',
};

export function RecordModal({
  token,
  unitId,
  target,
  unitName,
  defaultPjName,
  defaultPjNip,
  onClose,
  onSaveGeneral,
  onSaveCapaian,
  onSaveLink,
  onAttachmentsUpdated,
}: RecordModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // General fields
  const gen = target.type === 'general' ? target.record : undefined;
  const [kodeDokumen, setKodeDokumen] = useState(gen?.kodeDokumen ?? '');
  const [judulGen, setJudulGen] = useState(gen?.judul ?? '');
  const [pjGen, setPjGen] = useState(gen?.penanggungJawab ?? defaultPjName);
  const [nipPj, setNipPj] = useState(gen?.nipPj ?? defaultPjNip);
  const [periodeGen, setPeriodeGen] = useState(gen?.periode ?? 'Tahun 2026');
  const [sasaran, setSasaran] = useState(gen?.sasaran ?? '');
  const [ringkasan, setRingkasan] = useState(gen?.ringkasan ?? '');
  const [statusGen, setStatusGen] = useState<'Aktif' | 'Dalam Review' | 'Arsip'>(
    gen?.status ?? 'Aktif',
  );

  // Capaian fields
  const cap = target.type === 'capaian' ? target.record : undefined;
  const [indikator, setIndikator] = useState(cap?.indikator ?? '');
  const [periodeCap, setPeriodeCap] = useState(cap?.periode ?? 'Des 2026');
  const [targetVal, setTargetVal] = useState(
    cap ? String(cap.target) : '100',
  );
  const [realisasiVal, setRealisasiVal] = useState(
    cap ? String(cap.realisasi) : '',
  );
  const [satuan, setSatuan] = useState(cap?.satuan ?? '%');
  const [pjCap, setPjCap] = useState(cap?.penanggungJawab ?? defaultPjName);
  const [catatan, setCatatan] = useState(cap?.catatan ?? '');

  // Link fields
  const lnk =
    target.type === 'laporan' || target.type === 'data'
      ? target.record
      : undefined;
  const [judulLink, setJudulLink] = useState(lnk?.judul ?? '');
  const [kategoriLink, setKategoriLink] = useState(
    lnk?.kategori ??
      (target.type === 'laporan' ? 'Laporan Kegiatan' : 'Spreadsheet Terpadu'),
  );
  const [tanggalLink, setTanggalLink] = useState(
    lnk?.tanggal ?? new Date().toISOString().slice(0, 10),
  );
  const [urlLink, setUrlLink] = useState(lnk?.url ?? '');
  const [keteranganLink, setKeteranganLink] = useState(lnk?.keterangan ?? '');

  // 3-Menu Upload & Attachment State (File, Foto, Tautan URL)
  const [uploadMenuTab, setUploadMenuTab] = useState<UploadMenuTab>('file');
  const [existingAttachments, setExistingAttachments] = useState<
    RecordAttachment[]
  >(target.record?.attachments ?? []);
  const [queuedFiles, setQueuedFiles] = useState<QueuedFileItem[]>([]);
  const [queuedUrls, setQueuedUrls] = useState<QueuedUrlItem[]>([]);
  const [pendingUrlInput, setPendingUrlInput] = useState('https://');
  const [pendingUrlLabel, setPendingUrlLabel] = useState('');

  useEffect(() => {
    return () => {
      for (const item of queuedFiles) {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      }
    };
  }, [queuedFiles]);

  const isEdit = Boolean(target.record);
  const sectionKey: SectionTabId =
    target.type === 'general'
      ? 'data-umum'
      : target.type === 'capaian'
        ? 'capaian-program'
        : target.type === 'laporan'
          ? 'link-laporan'
          : 'link-data';

  const recordType: RecordTableType =
    target.type === 'general'
      ? 'general'
      : target.type === 'capaian'
        ? 'capaian'
        : 'links';

  function handleSelectFiles(
    e: ChangeEvent<HTMLInputElement>,
    kind: 'file' | 'photo',
  ) {
    const selected = e.target.files;
    if (!selected || selected.length === 0) return;

    const nextItems: QueuedFileItem[] = [];
    for (let i = 0; i < selected.length; i++) {
      const file = selected[i];
      if (file.size > 15 * 1024 * 1024) {
        setError(`Ukuran berkas "${file.name}" melebihi batas 15 MB.`);
        continue;
      }
      nextItems.push({
        tempId: `${Date.now()}-${i}-${file.name}`,
        kind,
        file,
        previewUrl: kind === 'photo' ? URL.createObjectURL(file) : undefined,
      });
    }
    setQueuedFiles((prev) => [...prev, ...nextItems]);
    e.target.value = '';
  }

  function removeQueuedFile(tempId: string) {
    setQueuedFiles((prev) => {
      const removed = prev.find((f) => f.tempId === tempId);
      if (removed?.previewUrl) {
        URL.revokeObjectURL(removed.previewUrl);
      }
      return prev.filter((f) => f.tempId !== tempId);
    });
  }

  function handleQueueUrl() {
    const raw = pendingUrlInput.trim();
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Protokol tidak valid');
      }
      setQueuedUrls((prev) => [
        ...prev,
        {
          tempId: `${Date.now()}-${prev.length}`,
          label: pendingUrlLabel.trim() || parsed.hostname,
          url: parsed.toString(),
        },
      ]);
      setPendingUrlInput('https://');
      setPendingUrlLabel('');
      setError(null);
    } catch {
      setError(
        'Masukkan Tautan URL yang valid diawali dengan https:// atau http://',
      );
    }
  }

  async function handleRemoveExistingAttachment(attId: number) {
    try {
      await deleteAttachment(token, attId);
      setExistingAttachments((prev) => prev.filter((a) => a.id !== attId));
      await onAttachmentsUpdated();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal menghapus lampiran.',
      );
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      let savedRecordId: number;

      if (target.type === 'general') {
        savedRecordId = await onSaveGeneral(
          {
            kodeDokumen,
            judul: judulGen,
            penanggungJawab: pjGen,
            nipPj,
            periode: periodeGen,
            sasaran,
            ringkasan,
            status: statusGen,
          },
          target.record?.id,
        );
      } else if (target.type === 'capaian') {
        const parsedTarget = Number(targetVal);
        const parsedRealisasi = Number(realisasiVal);
        if (
          !Number.isFinite(parsedTarget) ||
          !Number.isFinite(parsedRealisasi)
        ) {
          setError('Target dan Realisasi harus berupa angka yang valid.');
          setSubmitting(false);
          return;
        }
        savedRecordId = await onSaveCapaian(
          {
            indikator,
            periode: periodeCap,
            target: parsedTarget,
            realisasi: parsedRealisasi,
            satuan,
            penanggungJawab: pjCap,
            catatan,
          },
          target.record?.id,
        );
      } else {
        const trimmedMainUrl = urlLink.trim();
        if (trimmedMainUrl) {
          try {
            const parsedUrl = new URL(trimmedMainUrl);
            if (
              parsedUrl.protocol !== 'http:' &&
              parsedUrl.protocol !== 'https:'
            ) {
              throw new Error('Protokol harus http:// atau https://');
            }
          } catch {
            setError(
              'Tautan URL utama harus valid dan diawali https:// atau http://',
            );
            setSubmitting(false);
            return;
          }
        }
        savedRecordId = await onSaveLink(
          target.type,
          {
            judul: judulLink,
            kategori: kategoriLink,
            tanggal: tanggalLink,
            url: trimmedMainUrl,
            keterangan: keteranganLink,
          },
          target.record?.id,
        );
      }

      // Upload queued files, photos, and URLs to the saved record
      for (const item of queuedFiles) {
        await uploadAttachmentFile(token, unitId, {
          recordType,
          recordId: savedRecordId,
          kind: item.kind,
          file: item.file,
          label: item.file.name,
        });
      }

      for (const urlItem of queuedUrls) {
        await addAttachmentUrl(token, unitId, {
          recordType,
          recordId: savedRecordId,
          url: urlItem.url,
          label: urlItem.label,
        });
      }

      if (queuedFiles.length > 0 || queuedUrls.length > 0) {
        await onAttachmentsUpdated();
      }

      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan data ke server.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-2xl bg-white border border-[#E2E8F0] rounded-lg overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div>
            <p className="text-xs text-[#0F766E] font-medium">{unitName}</p>
            <h2
              id="modal-title"
              className="font-display text-lg font-bold text-[#0F172A]"
            >
              {isEdit ? 'Perbarui' : 'Tambah'} {MODAL_TITLES[sectionKey]}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="p-2 text-[#64748B] hover:text-[#0F172A] rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {target.type === 'general' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Kode Dokumen
                  </label>
                  <input
                    type="text"
                    value={kodeDokumen}
                    onChange={(e) => setKodeDokumen(e.target.value)}
                    placeholder="Contoh: DOC-ILP2-02"
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Periode / Tahun
                  </label>
                  <input
                    type="text"
                    required
                    value={periodeGen}
                    onChange={(e) => setPeriodeGen(e.target.value)}
                    placeholder="Tahun 2026"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Judul Data Umum
                </label>
                <input
                  type="text"
                  required
                  value={judulGen}
                  onChange={(e) => setJudulGen(e.target.value)}
                  placeholder="Nama dokumen atau profil data umum"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Penanggung Jawab
                  </label>
                  <input
                    type="text"
                    required
                    value={pjGen}
                    onChange={(e) => setPjGen(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    NIP / ID PJ
                  </label>
                  <input
                    type="text"
                    value={nipPj}
                    onChange={(e) => setNipPj(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Sasaran / Ruang Lingkup
                  </label>
                  <input
                    type="text"
                    value={sasaran}
                    onChange={(e) => setSasaran(e.target.value)}
                    placeholder="Contoh: 28 Posyandu & 11 Desa"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Status Dokumen
                  </label>
                  <select
                    value={statusGen}
                    onChange={(e) =>
                      setStatusGen(
                        e.target.value as 'Aktif' | 'Dalam Review' | 'Arsip',
                      )
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Dalam Review">Dalam Review</option>
                    <option value="Arsip">Arsip</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Ringkasan / Keterangan Umum
                </label>
                <textarea
                  rows={2}
                  value={ringkasan}
                  onChange={(e) => setRingkasan(e.target.value)}
                  placeholder="Deskripsi ringkas cakupan layanan atau data pokok unit"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                />
              </div>
            </div>
          )}

          {target.type === 'capaian' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Nama Indikator Program
                </label>
                <input
                  type="text"
                  required
                  value={indikator}
                  onChange={(e) => setIndikator(e.target.value)}
                  placeholder="Contoh: Cakupan Kunjungan Antenatal K6"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Periode Penilaian
                  </label>
                  <input
                    type="text"
                    required
                    value={periodeCap}
                    onChange={(e) => setPeriodeCap(e.target.value)}
                    placeholder="Nov 2026 / Triwulan IV"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Penanggung Jawab
                  </label>
                  <input
                    type="text"
                    required
                    value={pjCap}
                    onChange={(e) => setPjCap(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Target
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    required
                    value={targetVal}
                    onChange={(e) => setTargetVal(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Realisasi
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    required
                    value={realisasiVal}
                    onChange={(e) => setRealisasiVal(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Satuan
                  </label>
                  <input
                    type="text"
                    required
                    value={satuan}
                    onChange={(e) => setSatuan(e.target.value)}
                    placeholder="%, Kasus, Orang"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Catatan Evaluasi &amp; Tindak Lanjut
                </label>
                <textarea
                  rows={2}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Kendala lapangan atau rencana percepatan target"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                />
              </div>
            </div>
          )}

          {(target.type === 'laporan' || target.type === 'data') && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {target.type === 'laporan'
                    ? 'Judul Laporan Kegiatan'
                    : 'Nama Dataset / Repositori Data Program'}
                </label>
                <input
                  type="text"
                  required
                  value={judulLink}
                  onChange={(e) => setJudulLink(e.target.value)}
                  placeholder={
                    target.type === 'laporan'
                      ? 'Contoh: Laporan Pelaksanaan Lokakarya Mini Bulanan'
                      : 'Contoh: Master Kohort KIA & e-PPGBM'
                  }
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Kategori / Sumber
                  </label>
                  <input
                    type="text"
                    required
                    value={kategoriLink}
                    onChange={(e) => setKategoriLink(e.target.value)}
                    placeholder="Google Drive / Spreadsheet / e-Puskesmas"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Tanggal Pembaruan
                  </label>
                  <input
                    type="date"
                    required
                    value={tanggalLink}
                    onChange={(e) => setTanggalLink(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Tautan URL Utama{' '}
                  <span className="text-[#64748B] font-normal">
                    (opsional jika mengunggah File/Foto di bawah)
                  </span>
                </label>
                <input
                  type="url"
                  value={urlLink}
                  onChange={(e) => setUrlLink(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Keterangan
                </label>
                <textarea
                  rows={2}
                  value={keteranganLink}
                  onChange={(e) => setKeteranganLink(e.target.value)}
                  placeholder="Isi ringkas dokumen atau hak akses yang diperlukan"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                />
              </div>
            </div>
          )}

          {/* 3-Menu Lampiran: Upload Data (File), Upload Foto, Upload Tautan URL (https://) */}
          <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
            <div>
              <p className="text-xs font-bold text-[#0F172A]">
                Unggah Lampiran Entri
              </p>
              <p className="text-xs text-[#64748B] mt-0.5">
                Lampirkan berkas data, dokumentasi foto, atau tautan URL tambahan untuk entri ini.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Menu Unggah Lampiran"
              className="grid grid-cols-3 gap-1 p-1 bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={uploadMenuTab === 'file'}
                onClick={() => setUploadMenuTab('file')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  uploadMenuTab === 'file'
                    ? 'bg-white text-[#0F766E] border border-[#E2E8F0]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <FileUp className="w-3.5 h-3.5 shrink-0" />
                <span>Upload Data (File)</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={uploadMenuTab === 'photo'}
                onClick={() => setUploadMenuTab('photo')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  uploadMenuTab === 'photo'
                    ? 'bg-white text-[#0F766E] border border-[#E2E8F0]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                <span>Upload Foto</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={uploadMenuTab === 'url'}
                onClick={() => setUploadMenuTab('url')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  uploadMenuTab === 'url'
                    ? 'bg-white text-[#0F766E] border border-[#E2E8F0]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                <span>Upload Tautan URL</span>
              </button>
            </div>

            {/* Active Upload Panel */}
            {uploadMenuTab === 'file' && (
              <div className="p-4 bg-[#F8FAFC] border border-dashed border-[#CBD5E1] rounded-lg">
                <label className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#0F172A]">
                      Pilih File Data (PDF, Word, Excel, CSV, PPT, ZIP)
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      Maksimal 15 MB per berkas. Bisa memilih lebih dari satu file.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F766E] bg-white border border-[#99F6E4] rounded-md shrink-0">
                    <FileUp className="w-3.5 h-3.5" />
                    Pilih File
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.zip,.json"
                    onChange={(e) => handleSelectFiles(e, 'file')}
                    className="sr-only"
                  />
                </label>
              </div>
            )}

            {uploadMenuTab === 'photo' && (
              <div className="p-4 bg-[#F8FAFC] border border-dashed border-[#CBD5E1] rounded-lg">
                <label className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#0F172A]">
                      Pilih Foto Dokumentasi (JPG, PNG, WEBP, GIF)
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      Maksimal 15 MB per foto. Pratinjau tampil otomatis.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F766E] bg-white border border-[#99F6E4] rounded-md shrink-0">
                    <ImagePlus className="w-3.5 h-3.5" />
                    Pilih Foto
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => handleSelectFiles(e, 'photo')}
                    className="sr-only"
                  />
                </label>
              </div>
            )}

            {uploadMenuTab === 'url' && (
              <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={pendingUrlLabel}
                    onChange={(e) => setPendingUrlLabel(e.target.value)}
                    placeholder="Label tautan (opsional)"
                    className="px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                  <div className="sm:col-span-2 flex gap-2">
                    <input
                      type="url"
                      value={pendingUrlInput}
                      onChange={(e) => setPendingUrlInput(e.target.value)}
                      placeholder="https://drive.google.com/..."
                      className="flex-1 px-3 py-2 text-xs font-mono-tabular bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                    />
                    <button
                      type="button"
                      onClick={handleQueueUrl}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah URL
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Existing + Queued Attachments List */}
            {(existingAttachments.length > 0 ||
              queuedFiles.length > 0 ||
              queuedUrls.length > 0) && (
              <div className="space-y-2 pt-1">
                {existingAttachments.map((att) => (
                  <div
                    key={`existing-${att.id}`}
                    className="flex items-center justify-between gap-3 px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {att.kind === 'photo' ? (
                        <AuthImage
                          token={token}
                          attachmentId={att.id}
                          alt={att.label}
                          className="w-8 h-8 rounded object-cover border border-[#CBD5E1] shrink-0"
                        />
                      ) : att.kind === 'file' ? (
                        <FileText className="w-4 h-4 text-[#0F766E] shrink-0" />
                      ) : (
                        <Link2 className="w-4 h-4 text-[#0F766E] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-[#0F172A] truncate">
                          {att.label}
                        </p>
                        <p className="text-[11px] text-[#64748B] truncate">
                          {att.kind === 'url'
                            ? att.url
                            : formatFileSize(att.fileSize)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {att.kind === 'url' ? (
                        <a
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Buka URL"
                          className="p-1.5 text-[#0F766E] hover:bg-[#F0FDFA] rounded"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => triggerAttachmentDownload(token, att)}
                          aria-label={`Unduh ${att.label}`}
                          className="p-1.5 text-[#475569] hover:text-[#0F766E] rounded cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveExistingAttachment(att.id)}
                        aria-label={`Hapus ${att.label}`}
                        className="p-1.5 text-[#475569] hover:text-[#DC2626] rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                {queuedFiles.map((q) => (
                  <div
                    key={q.tempId}
                    className="flex items-center justify-between gap-3 px-3 py-2 bg-[#F0FDFA] border border-[#99F6E4] rounded-lg text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {q.kind === 'photo' && q.previewUrl ? (
                        <img
                          src={q.previewUrl}
                          alt={q.file.name}
                          className="w-8 h-8 rounded object-cover border border-[#99F6E4] shrink-0"
                        />
                      ) : (
                        <FileUp className="w-4 h-4 text-[#0F766E] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-[#0F172A] truncate">
                          {q.file.name}
                        </p>
                        <p className="text-[11px] text-[#0F766E]">
                          Siap diunggah · {formatFileSize(q.file.size)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeQueuedFile(q.tempId)}
                      aria-label={`Batalkan ${q.file.name}`}
                      className="p-1.5 text-[#475569] hover:text-[#DC2626] rounded cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                {queuedUrls.map((u) => (
                  <div
                    key={u.tempId}
                    className="flex items-center justify-between gap-3 px-3 py-2 bg-[#F0FDFA] border border-[#99F6E4] rounded-lg text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Link2 className="w-4 h-4 text-[#0F766E] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-medium text-[#0F172A] truncate">
                          {u.label}
                        </p>
                        <p className="text-[11px] font-mono-tabular text-[#0F766E] truncate">
                          {u.url}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setQueuedUrls((prev) =>
                          prev.filter((item) => item.tempId !== u.tempId),
                        )
                      }
                      aria-label={`Batalkan ${u.label}`}
                      className="p-1.5 text-[#475569] hover:text-[#DC2626] rounded cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] border border-[#CBD5E1] rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {submitting ? 'Menyimpan & Mengunggah...' : 'Simpan Data'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
