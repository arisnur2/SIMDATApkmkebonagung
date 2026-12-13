export type UnitGroupId = 'ilp' | 'bok' | 'ukm' | 'zi' | 'ombudsmen';

export type UnitId =
  | 'ilp-manajemen'
  | 'ilp-manajemen-mutu'
  | 'ilp-manajemen-audit'
  | 'ilp-kia'
  | 'ilp-dewasa-lansia'
  | 'ilp-pm-kesling'
  | 'ilp-lintas-kluster'
  | 'bok'
  | 'ukm'
  | 'zona-integritas'
  | 'ombudsmen';

export type SectionTabId =
  | 'data-umum'
  | 'capaian-program'
  | 'link-laporan'
  | 'link-data';

export interface UnitDefinition {
  id: UnitId;
  parentUnitId?: UnitId;
  group: UnitGroupId;
  groupLabel: string;
  code: string;
  name: string;
  shortName: string;
  description: string;
}

export type UserRole = 'employee' | 'admin';
export type AuthAccountType = 'employee' | 'portal' | 'admin';

export interface EmployeeUser {
  id: number;
  nip: string;
  userId?: string;
  nama: string;
  jabatan: string;
  role: UserRole;
  authType?: AuthAccountType;
  createdAt: string;
}

export interface PortalAccountSummary {
  id: number;
  userId: string;
  nama: string;
  jabatan: string;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAccountSummary {
  mode: 'env' | 'claimed';
  nip: string;
  userId: string;
  nama: string;
  updatedAt: string;
}

export type RecordTableType = 'general' | 'capaian' | 'links';
export type AttachmentKind = 'file' | 'photo' | 'url';

export interface RecordAttachment {
  id: number;
  unitId: UnitId;
  recordType: RecordTableType;
  recordId: number;
  kind: AttachmentKind;
  label: string;
  url: string;
  storedName: string;
  mimeType: string;
  fileSize: number;
  uploadedBy: string;
  createdAt: string;
}

export interface GeneralDataRecord {
  id: number;
  unitId: UnitId;
  kodeDokumen: string;
  judul: string;
  penanggungJawab: string;
  nipPj: string;
  periode: string;
  sasaran: string;
  ringkasan: string;
  status: 'Aktif' | 'Dalam Review' | 'Arsip';
  updatedBy: string;
  updatedAt: string;
  attachments?: RecordAttachment[];
}

export interface CapaianRecord {
  id: number;
  unitId: UnitId;
  indikator: string;
  periode: string;
  target: number;
  realisasi: number;
  satuan: string;
  penanggungJawab: string;
  catatan: string;
  updatedBy: string;
  updatedAt: string;
  attachments?: RecordAttachment[];
}

export interface LinkRecord {
  id: number;
  unitId: UnitId;
  kind: 'laporan' | 'data';
  judul: string;
  kategori: string;
  tanggal: string;
  url: string;
  pengunggah: string;
  keterangan: string;
  updatedAt: string;
  attachments?: RecordAttachment[];
}

export interface UnitSummaryStats {
  unitId: UnitId;
  generalCount: number;
  capaianCount: number;
  avgCapaianPct: number;
  laporanCount: number;
  dataLinkCount: number;
}

export interface UnitDetailPayload {
  unit: UnitDefinition;
  generalData: GeneralDataRecord[];
  capaianProgram: CapaianRecord[];
  laporanLinks: LinkRecord[];
  dataLinks: LinkRecord[];
}

export const PUSKESMAS_UNITS: UnitDefinition[] = [
  {
    id: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP',
    code: 'ILP-1',
    name: 'Kluster 1 · Manajemen',
    shortName: 'Kluster Manajemen',
    description:
      'Tata usaha, perencanaan tingkat puskesmas (PTP), manajemen SDM, pengelolaan keuangan, mutu layanan, dan sistem informasi kesehatan.',
  },
  {
    id: 'ilp-manajemen-mutu',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1A',
    name: 'Mutu (Kluster 1 · Manajemen)',
    shortName: 'Mutu',
    description:
      'Pengelolaan mutu layanan Puskesmas Kebonagung, Indikator Nasional Mutu (INM), keselamatan pasien, PPI, manajemen risiko, dan rapat tinjauan manajemen.',
  },
  {
    id: 'ilp-manajemen-audit',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1B',
    name: 'Audit Internal (Kluster 1 · Manajemen)',
    shortName: 'Audit Internal',
    description:
      'Perencanaan jadwal audit internal tahunan, instrumen pemeriksaan kluster/unit, catatan temuan ketidaksesuaian, dan pemantauan tindak lanjut audit.',
  },
  {
    id: 'ilp-kia',
    group: 'ilp',
    groupLabel: 'A. Data ILP',
    code: 'ILP-2',
    name: 'Kluster 2 · Kesehatan Ibu dan Anak',
    shortName: 'Kluster Ibu & Anak',
    description:
      'Pelayanan antenatal terpadu, persalinan, nifas, kesehatan bayi dan balita, imunisasi dasar, serta pemantauan tumbuh kembang dan remaja.',
  },
  {
    id: 'ilp-dewasa-lansia',
    group: 'ilp',
    groupLabel: 'A. Data ILP',
    code: 'ILP-3',
    name: 'Kluster 3 · Kesehatan Dewasa dan Lanjut Usia',
    shortName: 'Kluster Dewasa & Lansia',
    description:
      'Skrining penyakit tidak menular (hipertensi, diabetes melitus), kesehatan usia produktif, kesehatan kerja, serta pelayanan terpadu lansia.',
  },
  {
    id: 'ilp-pm-kesling',
    group: 'ilp',
    groupLabel: 'A. Data ILP',
    code: 'ILP-4',
    name: 'Kluster 4 · Penanggulangan Penyakit Menular & Kesling',
    shortName: 'Kluster PM & Kesling',
    description:
      'Surveilans epidemiologi, penanggulangan TB/HIV/DBD/ISPA, inspeksi kesehatan lingkungan, pengawasan kualitas air, dan sanitasi total berbasis masyarakat.',
  },
  {
    id: 'ilp-lintas-kluster',
    group: 'ilp',
    groupLabel: 'A. Data ILP',
    code: 'ILP-5',
    name: 'Kluster 5 · Lintas Kluster',
    shortName: 'Lintas Kluster',
    description:
      'Pelayanan gawat darurat, kesehatan gigi dan mulut, kefarmasian, laboratorium klinis, serta layanan rawat inap / persalinan 24 jam.',
  },
  {
    id: 'bok',
    group: 'bok',
    groupLabel: 'B. BOK',
    code: 'BOK',
    name: 'Bantuan Operasional Kesehatan (BOK)',
    shortName: 'Data BOK',
    description:
      'Perencanaan, realisasi penyerapan anggaran DAK Non-Fisik BOK Puskesmas Kebonagung, SPM operasional lapangan, dan pertanggungjawaban SPJ.',
  },
  {
    id: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM',
    code: 'UKM',
    name: 'Program Upaya Kesehatan Masyarakat (UKM)',
    shortName: 'Program UKM',
    description:
      'UKM Esensial dan UKM Pengembangan meliputi promosi kesehatan, perbaikan gizi masyarakat, keperawatan kesehatan masyarakat, dan pembinaan Posyandu.',
  },
  {
    id: 'zona-integritas',
    group: 'zi',
    groupLabel: 'D. Zona Integritas',
    code: 'ZI',
    name: 'Zona Integritas (WBK / WBBM)',
    shortName: 'Zona Integritas',
    description:
      'Pemantauan enam area perubahan pembangunan Zona Integritas menuju Wilayah Bebas dari Korupsi dan Wilayah Birokrasi Bersih Melayani.',
  },
  {
    id: 'ombudsmen',
    group: 'ombudsmen',
    groupLabel: 'E. Ombudsmen',
    code: 'OMB',
    name: 'Ombudsmen & Kepatuhan Pelayanan Publik',
    shortName: 'Ombudsmen',
    description:
      'Standar pelayanan publik, survei kepuasan masyarakat (SKM), pengelolaan pengaduan SP4N-LAPOR!, dan tindak lanjut saran Ombudsman RI.',
  },
];

export const UNIT_MAP: Record<UnitId, UnitDefinition> = PUSKESMAS_UNITS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<UnitId, UnitDefinition>,
);
