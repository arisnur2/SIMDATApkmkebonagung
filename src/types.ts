export type UnitGroupId =
  | 'ilp'
  | 'bok'
  | 'ukm'
  | 'zi'
  | 'ombudsmen'
  | 'inovasi'
  | 'catatan-agenda';

export type UnitId =
  | 'ilp-manajemen'
  | 'ilp-manajemen-inti'
  | 'ilp-manajemen-arsip'
  | 'ilp-manajemen-sdm'
  | 'ilp-manajemen-sarpras'
  | 'ilp-manajemen-perbekalan'
  | 'ilp-manajemen-mutu'
  | 'ilp-manajemen-ppi'
  | 'ilp-manajemen-resiko'
  | 'ilp-manajemen-mfk'
  | 'ilp-manajemen-k3'
  | 'ilp-manajemen-audit'
  | 'ilp-manajemen-keselamatan-pasien'
  | 'ilp-manajemen-keuangan-aset'
  | 'ilp-manajemen-sistem-informasi'
  | 'ilp-manajemen-jejaring'
  | 'ilp-manajemen-pemberdayaan'
  | 'ilp-kia'
  | 'ilp-kia-ibu-hamil'
  | 'ilp-kia-bayi-balita'
  | 'ilp-kia-penyakit-menular'
  | 'ilp-kia-imunisasi'
  | 'ilp-kia-gizi'
  | 'ilp-kia-prasekolah'
  | 'ilp-kia-usia-sekolah'
  | 'ilp-kia-remaja'
  | 'ilp-dewasa-lansia'
  | 'ilp-dewasa-keswa'
  | 'ilp-dewasa-penyakit-menular'
  | 'ilp-dewasa-ptm'
  | 'ilp-dewasa-pkg'
  | 'ilp-dewasa-kespro'
  | 'ilp-lansia-keswa'
  | 'ilp-lansia-pkg'
  | 'ilp-lansia-layanan'
  | 'ilp-pm-kesling'
  | 'ilp-pm-klb'
  | 'ilp-pm-penyakit-menular'
  | 'ilp-pm-kesling-respons'
  | 'ilp-lintas-kluster'
  | 'ilp-lintas-gigi'
  | 'ilp-lintas-ugd'
  | 'ilp-lintas-farmasi'
  | 'ilp-lintas-lab'
  | 'ilp-lintas-ranap'
  | 'ilp-lintas-krisis'
  | 'ilp-lintas-rehab'
  | 'bok'
  | 'ukm'
  | 'ukm-promkes'
  | 'ukm-gizi'
  | 'ukm-gigi'
  | 'ukm-kia'
  | 'ukm-kb'
  | 'ukm-ausrem'
  | 'ukm-imunisasi'
  | 'ukm-kesling'
  | 'ukm-surveylens'
  | 'ukm-tb'
  | 'ukm-pm'
  | 'ukm-ptm'
  | 'ukm-jiwa'
  | 'ukm-mata-telinga'
  | 'ukm-kesehatan-kerja'
  | 'ukm-haji'
  | 'ukm-batra'
  | 'zona-integritas'
  | 'ombudsmen'
  | 'inovasi'
  | 'catatan-khusus'
  | 'agenda-kegiatan';

export type SectionTabId =
  | 'data-umum'
  | 'capaian-program'
  | 'link-laporan'
  | 'link-data';

export interface UnitDefinition {
  id: UnitId;
  parentUnitId?: UnitId;
  subGroup?: string;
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
    id: 'ilp-manajemen-inti',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.01',
    name: 'Manajemen Inti (Kluster 1 · Manajemen)',
    shortName: 'Manajemen Inti',
    description:
      'Perencanaan Tingkat Puskesmas (RUK/RPK), penggerakan pelaksanaan lokakarya mini bulanan & tribulanan, serta evaluasi kinerja puskesmas (PKP).',
  },
  {
    id: 'ilp-manajemen-arsip',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.02',
    name: 'Manajemen Arsip (Kluster 1 · Manajemen)',
    shortName: 'Manajemen Arsip',
    description:
      'Tata naskah dinas, registrasi surat masuk/keluar, pengkodean SK/SOP terpadu, retensi arsip aktif & inaktif, serta repositori dokumen puskesmas.',
  },
  {
    id: 'ilp-manajemen-sdm',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.03',
    name: 'Manajemen SDM (Kluster 1 · Manajemen)',
    shortName: 'Manajemen SDM',
    description:
      'Analisis beban kerja (ABK), daftar urut kepangkatan (DUK), pemantauan masa berlaku STR/SIP tenaga kesehatan, diklat, dan penilaian kinerja pegawai.',
  },
  {
    id: 'ilp-manajemen-sarpras',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.04',
    name: 'Manajemen Sarana dan Prasarana (Kluster 1 · Manajemen)',
    shortName: 'Manajemen Sarana dan Prasarana',
    description:
      'Pemeliharaan gedung, utilitas air/listrik/genset, pembaruan data ASPAK, kalibrasi alat kesehatan, dan kesiapan ruang layanan puskesmas maupun Pustu.',
  },
  {
    id: 'ilp-manajemen-perbekalan',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.05',
    name: 'Manajemen Perbekalan Kesehatan (Kluster 1 · Manajemen)',
    shortName: 'Manajemen Perbekalan Kesehatan',
    description:
      'Perencanaan kebutuhan obat, BMHP, reagen laboratorium, vaksin (cold chain), pelaporan LPLPO, serta pengawasan stok dan kedaluwarsa perbekalan.',
  },
  {
    id: 'ilp-manajemen-mutu',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.06',
    name: 'Manajemen Mutu (Kluster 1 · Manajemen)',
    shortName: 'Manajemen Mutu',
    description:
      'Pengelolaan mutu layanan Puskesmas Kebonagung, Indikator Nasional Mutu (INM), indikator mutu prioritas puskesmas, PDSA, dan Rapat Tinjauan Manajemen.',
  },
  {
    id: 'ilp-manajemen-ppi',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.07',
    name: 'Pencegahan Pengendalian Infeksi PPI (Kluster 1 · Manajemen)',
    shortName: 'Pencegahan Pengendalian Infeksi PPI',
    description:
      'Audit kepatuhan kebersihan tangan 5 momen, penggunaan APD, dekontaminasi/sterilisasi instrumen, pengelolaan limbah infeksius/B3, dan surveilans HAIs.',
  },
  {
    id: 'ilp-manajemen-resiko',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.08',
    name: 'Manajemen Resiko (Kluster 1 · Manajemen)',
    shortName: 'Manajemen Resiko',
    description:
      'Penyusunan register risiko klinis dan non-klinis, analisis gradasi risiko, FMEA tahunan, serta pemantauan rencana mitigasi risiko unit layanan.',
  },
  {
    id: 'ilp-manajemen-mfk',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.09',
    name: 'Manajemen Fasilitas Kesehatan MFK (Kluster 1 · Manajemen)',
    shortName: 'Manajemen Fasilitas Kesehatan MFK',
    description:
      'Keamanan fasilitas, proteksi kebakaran (APAR & jalur evakuasi), kesiapsiagaan bencana internal/eksternal, sistem utilitas kritis, dan inspeksi gedung.',
  },
  {
    id: 'ilp-manajemen-k3',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.10',
    name: 'Keselamatan Kesehatan Kerja K3 (Kluster 1 · Manajemen)',
    shortName: 'Keselamatan Kesehatan Kerja K3',
    description:
      'Pemeriksaan kesehatan berkala petugas, imunisasi hepatitis B nakes, pelaporan kecelakaan kerja/pajanan benda tajam, ergonomi, dan ergonomi lingkungan kerja.',
  },
  {
    id: 'ilp-manajemen-audit',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.11',
    name: 'Audit Internal (Kluster 1 · Manajemen)',
    shortName: 'Audit Internal',
    description:
      'Perencanaan jadwal audit internal tahunan, instrumen pemeriksaan kluster/unit, catatan temuan ketidaksesuaian, dan pemantauan tindak lanjut audit.',
  },
  {
    id: 'ilp-manajemen-keselamatan-pasien',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.12',
    name: 'Keselamatan Pasien (Kluster 1 · Manajemen)',
    shortName: 'Keselamatan Pasien',
    description:
      'Pemantauan 6 Sasaran Keselamatan Pasien (SKP), pelaporan dan investigasi Insiden Keselamatan Pasien (IKP/KTD/KNC/KTC), serta tindak lanjut perbaikan.',
  },
  {
    id: 'ilp-manajemen-keuangan-aset',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.13',
    name: 'Manajemen Keuangan dan Aset (Kluster 1 · Manajemen)',
    shortName: 'Manajemen Keuangan dan Aset',
    description:
      'Pengelolaan RBA/BLUD, penatausahaan SPJ operasional & kapitasi JKN, rekonsiliasi belanja, serta inventarisasi Kartu Inventaris Barang (KIB/KIR) aset.',
  },
  {
    id: 'ilp-manajemen-sistem-informasi',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.14',
    name: 'Sistem Informasi Digital (Kluster 1 · Manajemen)',
    shortName: 'Sistem Informasi Digital',
    description:
      'Pengelolaan Rekam Medis Elektronik (RME), integrasi SATUSEHAT, P-Care BPJS, ASIK, jaringan internet puskesmas, serta keamanan & backup data digital.',
  },
  {
    id: 'ilp-manajemen-jejaring',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.15',
    name: 'Manajemen Jejaring (Kluster 1 · Manajemen)',
    shortName: 'Manajemen Jejaring',
    description:
      'Pembinaan jaringan Pustu, Posyandu Prima, serta jejaring fasyankes wilayah kerja (klinik pratama, TPMD, apotek, dan bidan praktik mandiri).',
  },
  {
    id: 'ilp-manajemen-pemberdayaan',
    parentUnitId: 'ilp-manajemen',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 1 Manajemen',
    code: 'ILP-1.16',
    name: 'Manajemen Pemberdayaan (Kluster 1 · Manajemen)',
    shortName: 'Manajemen Pemberdayaan',
    description:
      'Pembinaan kader kesehatan, penggerakan UKBM/Posyandu siklus hidup, kemitraan lintas sektor desa/kecamatan, dan Musyawarah Masyarakat Desa (MMD).',
  },
  {
    id: 'ilp-kia',
    group: 'ilp',
    groupLabel: 'A. Data ILP',
    code: 'ILP-2',
    name: 'Kluster 2 · Kesehatan Ibu dan Anak',
    shortName: 'Kluster Ibu & Anak',
    description:
      'Pelayanan antenatal terpadu, persalinan, nifas, kesehatan bayi dan balita, imunisasi dasar, gizi, anak pra sekolah, usia sekolah, dan remaja.',
  },
  {
    id: 'ilp-kia-ibu-hamil',
    parentUnitId: 'ilp-kia',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 2 Ibu & Anak',
    code: 'ILP-2.01',
    name: 'Kesehatan Ibu hamil, bersalin, atau nifas (Kluster 2 · Ibu & Anak)',
    shortName: 'Kesehatan Ibu hamil, bersalin, atau nifas',
    description:
      'Pelayanan ANC terpadu K1–K6, skrining kehamilan risiko tinggi, persalinan aman di fasyankes, kelas ibu hamil, serta pemantauan masa nifas KF1–KF4.',
  },
  {
    id: 'ilp-kia-bayi-balita',
    parentUnitId: 'ilp-kia',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 2 Ibu & Anak',
    code: 'ILP-2.02',
    name: 'Kesehatan Bayi dan Anak Balita (Kluster 2 · Ibu & Anak)',
    shortName: 'Kesehatan Bayi dan Anak Balita',
    description:
      'Kunjungan neonatal KN1–KN3, skrining hipotiroid kongenital (SHK), MTBS/MTBM, pemantauan tumbuh kembang buku KIA, serta pelayanan anak balita di Posyandu.',
  },
  {
    id: 'ilp-kia-penyakit-menular',
    parentUnitId: 'ilp-kia',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 2 Ibu & Anak',
    code: 'ILP-2.03',
    name: 'Penyakit Menular (Kluster 2 · Ibu & Anak)',
    shortName: 'Penyakit Menular',
    description:
      'Triple eliminasi (HIV, Sifilis, Hepatitis B) pada ibu hamil, tata laksana ISPA/pneumonia dan diare balita, serta pelacakan kasus TB anak dan campak-rubella.',
  },
  {
    id: 'ilp-kia-imunisasi',
    parentUnitId: 'ilp-kia',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 2 Ibu & Anak',
    code: 'ILP-2.04',
    name: 'Imunisasi (Kluster 2 · Ibu & Anak)',
    shortName: 'Imunisasi',
    description:
      'Pelayanan imunisasi dasar lengkap (IDL), imunisasi lanjutan baduta (IBL), Bulan Imunisasi Anak Sekolah (BIAS), imunisasi TT ibu hamil, dan pemantauan KIPI/ASIK.',
  },
  {
    id: 'ilp-kia-gizi',
    parentUnitId: 'ilp-kia',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 2 Ibu & Anak',
    code: 'ILP-2.05',
    name: 'Gizi (Kluster 2 · Ibu & Anak)',
    shortName: 'Gizi',
    description:
      'Pemantauan status gizi e-PPGBM, intervensi balita stunting/wasting, pemberian PMT lokal ibu hamil KEK & balita gizi kurang, kapsul vitamin A, dan TTD.',
  },
  {
    id: 'ilp-kia-prasekolah',
    parentUnitId: 'ilp-kia',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 2 Ibu & Anak',
    code: 'ILP-2.06',
    name: 'Anak Pra Sekolah (Kluster 2 · Ibu & Anak)',
    shortName: 'Anak Pra Sekolah',
    description:
      'Stimulasi Deteksi dan Intervensi Dini Tumbuh Kembang (SDIDTK) anak usia 60–72 bulan, pemeriksaan kesehatan gigi, penglihatan, pendengaran di TK/PAUD/RA.',
  },
  {
    id: 'ilp-kia-usia-sekolah',
    parentUnitId: 'ilp-kia',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 2 Ibu & Anak',
    code: 'ILP-2.07',
    name: 'Anak Usia Sekolah (Kluster 2 · Ibu & Anak)',
    shortName: 'Anak Usia Sekolah',
    description:
      'Penjaringan kesehatan peserta didik kelas 1 SD/MI, pemeriksaan berkala UKS/UKGS, pembinaan dokter kecil, dan edukasi Perilaku Hidup Bersih dan Sehat (PHBS).',
  },
  {
    id: 'ilp-kia-remaja',
    parentUnitId: 'ilp-kia',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 2 Ibu & Anak',
    code: 'ILP-2.08',
    name: 'Remaja (Kluster 2 · Ibu & Anak)',
    shortName: 'Remaja',
    description:
      'Pelayanan Kesehatan Peduli Remaja (PKPR), Posyandu Remaja, skrining anemia & pemberian Tablet Tambah Darah (TTD) remaja putri SMP/SMA, serta konseling kesehatan reproduksi.',
  },
  {
    id: 'ilp-dewasa-lansia',
    group: 'ilp',
    groupLabel: 'A. Data ILP',
    code: 'ILP-3',
    name: 'Kluster 3 · Kesehatan Dewasa dan Lanjut Usia',
    shortName: 'Kluster Dewasa & Lansia',
    description:
      'Skrining penyakit tidak menular, kesehatan jiwa, Pemeriksaan Kesehatan Gratis (PKG), kesehatan reproduksi usia produktif, serta pelayanan terpadu lanjut usia.',
  },
  {
    id: 'ilp-dewasa-keswa',
    parentUnitId: 'ilp-dewasa-lansia',
    subGroup: 'a. Dewasa',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 3 Dewasa & Lansia (a. Dewasa)',
    code: 'ILP-3.01',
    name: 'Kesehatan Jiwa — Dewasa (Kluster 3 · Dewasa & Lansia)',
    shortName: 'Kesehatan Jiwa',
    description:
      'Skrining kesehatan jiwa usia produktif (SRQ-20), konseling psikososial, tata laksana gangguan cemas/depresi, serta pemantauan ODGJ berat usia dewasa.',
  },
  {
    id: 'ilp-dewasa-penyakit-menular',
    parentUnitId: 'ilp-dewasa-lansia',
    subGroup: 'a. Dewasa',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 3 Dewasa & Lansia (a. Dewasa)',
    code: 'ILP-3.02',
    name: 'Penyakit Menular — Dewasa (Kluster 3 · Dewasa & Lansia)',
    shortName: 'Penyakit Menular',
    description:
      'Skrining TB paru, HIV/IMS, hepatitis, serta pengendalian dan tindak lanjut penyakit menular pada kelompok usia produktif/dewasa.',
  },
  {
    id: 'ilp-dewasa-ptm',
    parentUnitId: 'ilp-dewasa-lansia',
    subGroup: 'a. Dewasa',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 3 Dewasa & Lansia (a. Dewasa)',
    code: 'ILP-3.03',
    name: 'Penyakit Tidak Menular — Dewasa (Kluster 3 · Dewasa & Lansia)',
    shortName: 'Penyakit Tidak Menular',
    description:
      'Deteksi dini & pengendalian hipertensi, diabetes melitus, obesitas, PPOK, kanker serviks/payudara (IVA/SADANIS), dan pemantauan Prolanis usia dewasa.',
  },
  {
    id: 'ilp-dewasa-pkg',
    parentUnitId: 'ilp-dewasa-lansia',
    subGroup: 'a. Dewasa',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 3 Dewasa & Lansia (a. Dewasa)',
    code: 'ILP-3.04',
    name: 'PKG — Dewasa (Kluster 3 · Dewasa & Lansia)',
    shortName: 'PKG',
    description:
      'Pemeriksaan Kesehatan Gratis (PKG) hari ulang tahun bagi penduduk usia dewasa (18–59 tahun), pencatatan SATUSEHAT Mobile, dan tindak lanjut hasil skrining.',
  },
  {
    id: 'ilp-dewasa-kespro',
    parentUnitId: 'ilp-dewasa-lansia',
    subGroup: 'a. Dewasa',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 3 Dewasa & Lansia (a. Dewasa)',
    code: 'ILP-3.05',
    name: 'Kesehatan Reproduksi — Dewasa (Kluster 3 · Dewasa & Lansia)',
    shortName: 'Kesehatan Reproduksi',
    description:
      'Pelayanan kesehatan calon pengantin (catin), skrining layak hamil, konseling dan pelayanan KB/MKJP, serta deteksi dini gangguan kesehatan reproduksi dewasa.',
  },
  {
    id: 'ilp-lansia-keswa',
    parentUnitId: 'ilp-dewasa-lansia',
    subGroup: 'b. Lanjut Usia',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 3 Dewasa & Lansia (b. Lanjut Usia)',
    code: 'ILP-3.06',
    name: 'Kesehatan Jiwa — Lanjut Usia (Kluster 3 · Dewasa & Lansia)',
    shortName: 'Kesehatan Jiwa',
    description:
      'Skrining geriatri depresi (GDS), deteksi dini demensia/penurunan kognitif (Mini-Cog/MMSE), serta dukungan kesehatan jiwa dan psikososial bagi lanjut usia.',
  },
  {
    id: 'ilp-lansia-pkg',
    parentUnitId: 'ilp-dewasa-lansia',
    subGroup: 'b. Lanjut Usia',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 3 Dewasa & Lansia (b. Lanjut Usia)',
    code: 'ILP-3.07',
    name: 'PKG — Lanjut Usia (Kluster 3 · Dewasa & Lansia)',
    shortName: 'PKG',
    description:
      'Pemeriksaan Kesehatan Gratis (PKG) bagi lanjut usia (≥60 tahun) meliputi skrining geriatri terpadu, PTM, fungsi indera, dan tindak lanjut rujukan klinis.',
  },
  {
    id: 'ilp-lansia-layanan',
    parentUnitId: 'ilp-dewasa-lansia',
    subGroup: 'b. Lanjut Usia',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 3 Dewasa & Lansia (b. Lanjut Usia)',
    code: 'ILP-3.08',
    name: 'Lansia — Lanjut Usia (Kluster 3 · Dewasa & Lansia)',
    shortName: 'Lansia',
    description:
      'Pelayanan kesehatan santun lansia (P3G), pengkajian kemandirian (ADL/IADL), Posyandu Lansia siklus hidup, serta kunjungan rumah (homecare) lansia risiko tinggi.',
  },
  {
    id: 'ilp-pm-kesling',
    group: 'ilp',
    groupLabel: 'A. Data ILP',
    code: 'ILP-4',
    name: 'Kluster 4 · Penanggulangan Penyakit Menular & Kesling',
    shortName: 'Kluster PM & Kesling',
    description:
      'Surveilans kewaspadaan dini dan penanggulangan KLB, surveilans dan respons penyakit menular, serta surveilans dan respons kesehatan lingkungan.',
  },
  {
    id: 'ilp-pm-klb',
    parentUnitId: 'ilp-pm-kesling',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 4 PM & Kesling',
    code: 'ILP-4.01',
    name: 'Surveilans Kewaspadaan Dini dan Penanggulangan KLB (Kluster 4 · PM & Kesling)',
    shortName: 'Surveilans Kewaspadaan Dini dan Penanggulangan KLB',
    description:
      'Pelaporan mingguan SKDR (Sistem Kewaspadaan Dini dan Respons), verifikasi sinyal alert, penyelidikan epidemiologi (PE) <24 jam, dan kesiapsiagaan tim gerak cepat (TGC) KLB.',
  },
  {
    id: 'ilp-pm-penyakit-menular',
    parentUnitId: 'ilp-pm-kesling',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 4 PM & Kesling',
    code: 'ILP-4.02',
    name: 'Surveilans dan Respons Penyakit Menular (Kluster 4 · PM & Kesling)',
    shortName: 'Surveilans dan Respons Penyakit Menular',
    description:
      'Surveilans epidemiologi & pengendalian DBD/PSN/ABJ, malaria, TB/HIV/IMS, PD3I (campak, difteri, polio), rabies/zoonosis, serta pelacakan kontak erat.',
  },
  {
    id: 'ilp-pm-kesling-respons',
    parentUnitId: 'ilp-pm-kesling',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 4 PM & Kesling',
    code: 'ILP-4.03',
    name: 'Surveilans dan Respons Kesehatan Lingkungan (Kluster 4 · PM & Kesling)',
    shortName: 'Surveilans dan Respons Kesehatan Lingkungan',
    description:
      'Inspeksi Kesehatan Lingkungan (IKL) sarana air minum, TPP/TFU, pengendalian vektor & binatang pembawa penyakit, STBM 5 pilar, serta pengelolaan limbah medis.',
  },
  {
    id: 'ilp-lintas-kluster',
    group: 'ilp',
    groupLabel: 'A. Data ILP',
    code: 'ILP-5',
    name: 'Kluster 5 · Lintas Kluster',
    shortName: 'Lintas Kluster',
    description:
      'Pelayanan kesehatan gigi dan mulut, gawat darurat, kefarmasian, laboratorium kesehatan masyarakat, rawat inap, krisis kesehatan, dan rehabilitasi medik dasar.',
  },
  {
    id: 'ilp-lintas-gigi',
    parentUnitId: 'ilp-lintas-kluster',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 5 Lintas Kluster',
    code: 'ILP-5.01',
    name: 'Kesehatan Gigi dan Mulut (Kluster 5 · Lintas Kluster)',
    shortName: 'Kesehatan Gigi dan Mulut',
    description:
      'Pelayanan poli gigi dan mulut untuk seluruh siklus hidup, tindakan konservasi/ekstraksi/scaling, sterilisasi alat gigi, dan pembinaan UKGS/UKGMD.',
  },
  {
    id: 'ilp-lintas-ugd',
    parentUnitId: 'ilp-lintas-kluster',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 5 Lintas Kluster',
    code: 'ILP-5.02',
    name: 'Pelayanan Gawat Darurat (Kluster 5 · Lintas Kluster)',
    shortName: 'Pelayanan Gawat Darurat',
    description:
      'Triase kegawatdaruratan 24 jam, stabilisasi pasien kritis, tindakan bedah minor/resusitasi, rujukan SPGDT terpadu, serta kesiapan ambulans siaga.',
  },
  {
    id: 'ilp-lintas-farmasi',
    parentUnitId: 'ilp-lintas-kluster',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 5 Lintas Kluster',
    code: 'ILP-5.03',
    name: 'Pelayanan Kefarmasian (Kluster 5 · Lintas Kluster)',
    shortName: 'Pelayanan Kefarmasian',
    description:
      'Pengkajian & pelayanan resep racikan/non-racikan, Pemberian Informasi Obat (PIO), konseling farmasi, pemantauan POR, serta pengendalian stok obat/BMHP unit.',
  },
  {
    id: 'ilp-lintas-lab',
    parentUnitId: 'ilp-lintas-kluster',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 5 Lintas Kluster',
    code: 'ILP-5.04',
    name: 'Pelayanan Laboratorium KesMas (Kluster 5 · Lintas Kluster)',
    shortName: 'Pelayanan Laboratorium KesMas',
    description:
      'Pemeriksaan hematologi, kimia klinik, urinalisis, TCM/BTA TB, triple eliminasi, pemeriksaan kualitas air & pangan, serta pemantapan mutu internal/eksternal.',
  },
  {
    id: 'ilp-lintas-ranap',
    parentUnitId: 'ilp-lintas-kluster',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 5 Lintas Kluster',
    code: 'ILP-5.05',
    name: 'Pelayanan Rawat Inap (Kluster 5 · Lintas Kluster)',
    shortName: 'Pelayanan Rawat Inap',
    description:
      'Perawatan rawat inap tingkat pertama & ruang persalinan (PONED) 24 jam, pemantauan indikator BOR/ALOS/TOI, asuhan keperawatan, serta pemenuhan gizi pasien.',
  },
  {
    id: 'ilp-lintas-krisis',
    parentUnitId: 'ilp-lintas-kluster',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 5 Lintas Kluster',
    code: 'ILP-5.06',
    name: 'Penanggulangan Krisis Kesehatan (Kluster 5 · Lintas Kluster)',
    shortName: 'Penanggulangan Krisis Kesehatan',
    description:
      'Kesiapsiagaan bencana alam/non-alam, peta daerah rawan krisis wilayah Kebonagung, tim reaksi cepat (TRC), logistik kesehatan darurat, dan simulasi tanggap bencana.',
  },
  {
    id: 'ilp-lintas-rehab',
    parentUnitId: 'ilp-lintas-kluster',
    group: 'ilp',
    groupLabel: 'A. Data ILP · Kluster 5 Lintas Kluster',
    code: 'ILP-5.07',
    name: 'Pelayanan Rehabilitasi Medik Dasar (Kluster 5 · Lintas Kluster)',
    shortName: 'Pelayanan Rehabilitasi Medik Dasar',
    description:
      'Pelayanan fisioterapi dasar, latihan mobilisasi pasca-stroke/cedera, stimulasi fungsi gerak lansia & disabilitas, serta edukasi latihan mandiri di rumah.',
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
      'UKM Esensial dan UKM Pengembangan meliputi promosi kesehatan, gizi, gigi, KIA/KB, AUSREM, imunisasi, kesling, surveylens, TB, PM/PTM, jiwa, mata/telinga, kesja, haji, dan batra.',
  },
  {
    id: 'ukm-promkes',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · Promkes',
    code: 'UKM-01',
    name: 'Promkes (C. Program UKM)',
    shortName: 'Promkes',
    description:
      'Promosi kesehatan, pembinaan PHBS rumah tangga/sekolah/tempat kerja, penggerakan Posyandu & UKBM, penyuluhan kelompok, dan media KIE kesehatan.',
  },
  {
    id: 'ukm-gizi',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · Gizi',
    code: 'UKM-02',
    name: 'Gizi (C. Program UKM)',
    shortName: 'Gizi',
    description:
      'Perbaikan gizi masyarakat, pemantauan pertumbuhan balita e-PPGBM, kampanye ASI eksklusif, distribusi Vitamin A/TTD, dan penanganan stunting/gizi kurang.',
  },
  {
    id: 'ukm-gigi',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · Gigi',
    code: 'UKM-03',
    name: 'Gigi (C. Program UKM)',
    shortName: 'Gigi',
    description:
      'Upaya kesehatan gigi masyarakat desa (UKGMD) dan UKGS di sekolah/PAUD, penyuluhan kesehatan gigi & mulut, serta skrining karies masyarakat.',
  },
  {
    id: 'ukm-kia',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · KIA',
    code: 'UKM-04',
    name: 'KIA (C. Program UKM)',
    shortName: 'KIA',
    description:
      'Kegiatan UKM Kesehatan Ibu dan Anak meliputi kelas ibu hamil, kelas ibu balita, P4K desa, pendampingan ibu hamil risti, dan pembinaan Posyandu.',
  },
  {
    id: 'ukm-kb',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · KB',
    code: 'UKM-05',
    name: 'KB (C. Program UKM)',
    shortName: 'KB',
    description:
      'Penyuluhan Keluarga Berencana (KB) masyarakat, penggerakan akseptor MKJP, edukasi calon pengantin bersama KUA/PLKB, dan pelayanan KB lapangan.',
  },
  {
    id: 'ukm-ausrem',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · AUSREM',
    code: 'UKM-06',
    name: 'AUSREM (C. Program UKM)',
    shortName: 'AUSREM',
    description:
      'Program Anak Usia Sekolah dan Remaja (AUSREM), pembinaan UKS/M, Posyandu Remaja, Aksi Bergizi sekolah, konseling sebaya, dan pemberian TTD rematri.',
  },
  {
    id: 'ukm-imunisasi',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · Imunisasi',
    code: 'UKM-07',
    name: 'Imunisasi (C. Program UKM)',
    shortName: 'Imunisasi',
    description:
      'Pelayanan imunisasi lapangan di Posyandu, sweeping sasaran DOFU, pelaksanaan Bulan Imunisasi Anak Sekolah (BIAS), dan edukasi imunisasi rutin.',
  },
  {
    id: 'ukm-kesling',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · Kesling',
    code: 'UKM-08',
    name: 'Kesling (C. Program UKM)',
    shortName: 'Kesling',
    description:
      'Penyehatan lingkungan permukiman, pemicuan 5 pilar STBM desa, inspeksi sanitasi sarana air minum/TPP/TFU, dan pemberdayaan kader kesling.',
  },
  {
    id: 'ukm-surveylens',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · Surveylens',
    code: 'UKM-09',
    name: 'Surveylens (C. Program UKM)',
    shortName: 'Surveylens',
    description:
      'Surveilans epidemiologi masyarakat berbasis wilayah, pemantauan SKDR mingguan, penyelidikan epidemiologi kasus potensial KLB, dan pemetaan faktor risiko.',
  },
  {
    id: 'ukm-tb',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · TB',
    code: 'UKM-10',
    name: 'TB (C. Program UKM)',
    shortName: 'TB',
    description:
      'Penanggulangan Tuberkulosis (TB) masyarakat, penemuan kasus aktif (ACF), investigasi kontak erat, pendampingan PMO, pelaporan SITB, dan Terapi Pencegahan TB (TPT).',
  },
  {
    id: 'ukm-pm',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · PM',
    code: 'UKM-11',
    name: 'PM (C. Program UKM)',
    shortName: 'PM',
    description:
      'Penanggulangan Penyakit Menular (HIV, DBD/PSN, malaria, kusta, diare, ISPA) melalui pelacakan kontak, penyuluhan desa, dan pembinaan kader jumantik.',
  },
  {
    id: 'ukm-ptm',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · PTM',
    code: 'UKM-12',
    name: 'PTM (C. Program UKM)',
    shortName: 'PTM',
    description:
      'Pengendalian Penyakit Tidak Menular berbasis komunitas melalui Posbindu PTM desa/instansi, skrining faktor risiko CERDIK, dan edukasi gaya hidup sehat.',
  },
  {
    id: 'ukm-jiwa',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · Jiwa',
    code: 'UKM-13',
    name: 'Jiwa (C. Program UKM)',
    shortName: 'Jiwa',
    description:
      'Kesehatan jiwa masyarakat, deteksi dini masalah psikososial warga, kunjungan rumah ODGJ berat, pemberdayaan kader keswa, dan edukasi bebas pasung.',
  },
  {
    id: 'ukm-mata-telinga',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · Mata / Telinga',
    code: 'UKM-14',
    name: 'Mata / Telinga (C. Program UKM)',
    shortName: 'Mata / Telinga',
    description:
      'Program indera penglihatan dan pendengaran masyarakat meliputi skrining katarak lansia, deteksi gangguan refraksi anak sekolah, dan pencegahan ketulian.',
  },
  {
    id: 'ukm-kesehatan-kerja',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · Kesehatan Kerja',
    code: 'UKM-15',
    name: 'Kesehatan Kerja (C. Program UKM)',
    shortName: 'Kesehatan Kerja',
    description:
      'Pembinaan Pos Upaya Kesehatan Kerja (Pos UKK) sektor informal (petani, pengrajin, pedagang pasar), skrining kesehatan pekerja, dan edukasi K3 lapangan.',
  },
  {
    id: 'ukm-haji',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · Haji',
    code: 'UKM-16',
    name: 'Haji (C. Program UKM)',
    shortName: 'Haji',
    description:
      'Pemeriksaan kesehatan & pembinaan kebugaran jemaah calon haji (istithaah kesehatan), vaksinasi meningitis, serta pemantauan kesehatan pasca-pulang haji.',
  },
  {
    id: 'ukm-batra',
    parentUnitId: 'ukm',
    group: 'ukm',
    groupLabel: 'C. Program UKM · Batra',
    code: 'UKM-17',
    name: 'Batra (C. Program UKM)',
    shortName: 'Batra',
    description:
      'Pelayanan kesehatan tradisional (Batra) komplementer, pembinaan Kelompok Asuhan Mandiri TOGA & Akupresur di desa, serta pendataan penyehat tradisional.',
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
  {
    id: 'inovasi',
    group: 'inovasi',
    groupLabel: 'F. Inovasi',
    code: 'INV',
    name: 'Inovasi Layanan & Program Puskesmas',
    shortName: 'Inovasi',
    description:
      'Dokumentasi inovasi pelayanan publik dan program kesehatan Puskesmas Kebonagung, proposal/SOP inovasi, evaluasi dampak, dan replikasi layanan.',
  },
  {
    id: 'catatan-khusus',
    group: 'catatan-agenda',
    groupLabel: 'Catatan Khusus',
    code: 'CTN',
    name: 'Catatan Khusus Puskesmas',
    shortName: 'Catatan Khusus',
    description:
      'Catatan penting pimpinan, arahan rapat koordinasi, memo tindak lanjut lintas kluster, kendala lapangan, dan pengingat prioritas Puskesmas Kebonagung.',
  },
  {
    id: 'agenda-kegiatan',
    group: 'catatan-agenda',
    groupLabel: 'Agenda Kegiatan',
    code: 'AGD',
    name: 'Agenda Kegiatan Puskesmas',
    shortName: 'Agenda Kegiatan',
    description:
      'Jadwal kegiatan harian/mingguan/bulanan puskesmas, jadwal Posyandu, lokakarya mini, kunjungan pembinaan dinas, serta agenda lintas sektor.',
  },
];

export const UNIT_MAP: Record<UnitId, UnitDefinition> = PUSKESMAS_UNITS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<UnitId, UnitDefinition>,
);
