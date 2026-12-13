import type {
  AttachmentKind,
  CapaianRecord,
  EmployeeUser,
  GeneralDataRecord,
  LinkRecord,
  PortalAccountSummary,
  RecordAttachment,
  RecordTableType,
  UnitId,
  UnitSummaryStats,
} from '../src/types.ts';
import { PUSKESMAS_UNITS } from '../src/types.ts';
import { hashPasswordPbkdf2 } from './crypto.ts';
import type { D1Database, D1PreparedStatement, WorkerEnv } from './types.ts';

const INITIAL_PORTAL_PBKDF2_HASH =
  'pbkdf2$100000$2804b7b733ae1352258fdcb68cd2b933$11510ff607ac2bdf1df0ed72383b8067ec82fade467b86e5053e87ce8cde2c0d';

export function normalizeNip(input: string): string {
  return input.trim().replace(/\s+/g, '').toUpperCase();
}

export function normalizeUserId(input: string): string {
  return input.trim().replace(/\s+/g, '').toLowerCase();
}

export function normalizeName(input: string): string {
  return input.trim().replace(/\s+/g, ' ').toLowerCase();
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS employees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nip TEXT NOT NULL UNIQUE,
    nama TEXT NOT NULL,
    nama_normalized TEXT NOT NULL,
    jabatan TEXT NOT NULL DEFAULT 'Staf Puskesmas Kebonagung',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admin_credentials (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    nip TEXT NOT NULL,
    user_id TEXT NOT NULL DEFAULT '',
    nama TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS portal_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL UNIQUE,
    nama TEXT NOT NULL,
    jabatan TEXT NOT NULL DEFAULT 'Tata Usaha Puskesmas Kebonagung',
    password_hash TEXT NOT NULL,
    is_primary INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS unit_general_data (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    unit_id TEXT NOT NULL,
    kode_dokumen TEXT NOT NULL,
    judul TEXT NOT NULL,
    penanggung_jawab TEXT NOT NULL,
    nip_pj TEXT NOT NULL,
    periode TEXT NOT NULL,
    sasaran TEXT NOT NULL,
    ringkasan TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Aktif',
    updated_by TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS unit_capaian_program (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    unit_id TEXT NOT NULL,
    indikator TEXT NOT NULL,
    periode TEXT NOT NULL,
    target REAL NOT NULL,
    realisasi REAL NOT NULL,
    satuan TEXT NOT NULL DEFAULT '%',
    penanggung_jawab TEXT NOT NULL,
    catatan TEXT NOT NULL DEFAULT '',
    updated_by TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS unit_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    unit_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('laporan', 'data')),
    judul TEXT NOT NULL,
    kategori TEXT NOT NULL,
    tanggal TEXT NOT NULL,
    url TEXT NOT NULL,
    pengunggah TEXT NOT NULL,
    keterangan TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS record_attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    unit_id TEXT NOT NULL,
    record_type TEXT NOT NULL CHECK(record_type IN ('general', 'capaian', 'links')),
    record_id INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('file', 'photo', 'url')),
    label TEXT NOT NULL,
    url TEXT NOT NULL DEFAULT '',
    stored_name TEXT NOT NULL DEFAULT '',
    mime_type TEXT NOT NULL DEFAULT '',
    file_size INTEGER NOT NULL DEFAULT 0,
    uploaded_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS seeded_units (
    unit_id TEXT PRIMARY KEY
  )`,
  `CREATE TABLE IF NOT EXISTS system_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS record_attachment_chunks (
    attachment_id INTEGER NOT NULL,
    chunk_index INTEGER NOT NULL,
    data TEXT NOT NULL,
    PRIMARY KEY (attachment_id, chunk_index)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_general_unit ON unit_general_data(unit_id)`,
  `CREATE INDEX IF NOT EXISTS idx_capaian_unit ON unit_capaian_program(unit_id)`,
  `CREATE INDEX IF NOT EXISTS idx_links_unit_kind ON unit_links(unit_id, kind)`,
  `CREATE INDEX IF NOT EXISTS idx_attachments_record ON record_attachments(unit_id, record_type, record_id)`,
];

const INITIAL_UNIT_SEEDS: Array<{
  unitId: UnitId;
  general: [string, string, string, string, string, string, string, string];
  capaian: Array<[string, string, number, number, string, string, string]>;
  laporan: [string, string, string, string, string, string];
  dataLink: [string, string, string, string, string, string];
}> = [
  {
    unitId: 'ilp-manajemen',
    general: [
      'DOC-ILP1-01',
      'Profil Manajemen & Tata Kelola Puskesmas Kebonagung',
      'dr. Ratna Kusuma Wardani',
      '198204152010012014',
      'Tahun 2026',
      '52 Pegawai & 8 Pustu/Posyandu Prima',
      'Dokumen induk perencanaan RUK/RPK, struktur organisasi ILP, dan jadwal lokakarya mini bulanan.',
      'Aktif',
    ],
    capaian: [
      [
        'Ketepatan Waktu Lokakarya Mini Bulanan',
        'Triwulan IV 2026',
        100,
        100,
        '%',
        'Kasubbag Tata Usaha',
        '12 kali terlaksana sesuai jadwal setiap minggu pertama.',
      ],
      [
        'Kelengkapan Dokumen RPK & PTP Terpadu',
        'Tahun 2026',
        100,
        96,
        '%',
        'Tim Perencana',
        'Finalisasi revisi pergeseran anggaran triwulan IV sedang diunggah.',
      ],
    ],
    laporan: [
      'Laporan Lokakarya Mini Bulanan & Audit Internal Mutu 2026',
      'Laporan Bulanan',
      '2026-11-30',
      'https://drive.google.com/drive/folders/puskesmas-kebonagung-ilp1-laporan',
      'Kasubbag TU',
      'Notulensi, daftar hadir, dan tindak lanjut perbaikan mutu.',
    ],
    dataLink: [
      'Master Database Kepegawaian, Aset & RPK Puskesmas Kebonagung',
      'Spreadsheet Terpadu',
      '2026-12-01',
      'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ilp1-data',
      'Tim SIKDA',
      'Rekapitulasi DUK, STR/SIP tenaga kesehatan, dan inventaris ASPAK.',
    ],
  },
  {
    unitId: 'ilp-manajemen-mutu',
    general: [
      'DOC-ILP1A-01',
      'Pedoman Mutu, Keselamatan Pasien & Struktur Tim Mutu 2026',
      'drg. Maya Puspitasari',
      '199001182015032005',
      'Tahun 2026',
      'Seluruh Unit Layanan Klinis & UKM Puskesmas Kebonagung',
      'Penetapan SK Tim Mutu, profil Indikator Nasional Mutu (INM), register manajemen risiko, serta jadwal Rapat Tinjauan Manajemen (RTM).',
      'Aktif',
    ],
    capaian: [
      [
        'Kepatuhan Kebersihan Tangan Petugas (INM)',
        'Nov 2026',
        85,
        94.2,
        '%',
        'Ketua Tim PPI & Mutu',
        'Observasi 5 momen cuci tangan pada poli umum, KIA, UGD, dan lab.',
      ],
      [
        'Kepatuhan Identifikasi Pasien Sebelum Tindakan (INM)',
        'Nov 2026',
        100,
        98.5,
        '%',
        'Tim Keselamatan Pasien',
        'Sosialisasi ulang verifikasi dua identitas di loket farmasi dan lab.',
      ],
    ],
    laporan: [
      'Laporan Capaian Indikator Nasional Mutu (INM) & Keselamatan Pasien 2026',
      'Laporan Mutu',
      '2026-11-30',
      'https://drive.google.com/drive/folders/puskesmas-kebonagung-mutu-laporan',
      'drg. Maya Puspitasari',
      'Rekapitulasi insiden keselamatan pasien, PPI, dan notulensi RTM Triwulan IV.',
    ],
    dataLink: [
      'Register Indikator Mutu Prioritas, Manajemen Risiko & INM Puskesmas',
      'Spreadsheet Mutu',
      '2026-12-05',
      'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-mutu-data',
      'Tim Mutu Kebonagung',
      'Data monitoring bulanan seluruh unit layanan dan profil risiko.',
    ],
  },
  {
    unitId: 'ilp-manajemen-audit',
    general: [
      'DOC-ILP1B-01',
      'Program Kerja & Jadwal Audit Internal Puskesmas Kebonagung 2026',
      'Arif Budiman, S.KM',
      '198706102012121002',
      'Tahun 2026',
      'Kluster 1–5, BOK, UKM, Farmasi & Laboratorium',
      'Penetapan tim auditor internal terlatih, kerangka acuan audit tahunan, daftar tilik instrumen audit, dan mekanisme verifikasi tindak lanjut.',
      'Aktif',
    ],
    capaian: [
      [
        'Pelaksanaan Audit Internal Sesuai Jadwal Tahunan',
        'Triwulan IV 2026',
        100,
        100,
        '%',
        'Ketua Tim Audit Internal',
        'Seluruh jadwal audit siklus I dan II telah dilaksanakan tepat waktu.',
      ],
      [
        'Penyelesaian Tindak Lanjut Temuan Audit (PTK)',
        'Nov 2026',
        100,
        92.0,
        '%',
        'Tim Audit Internal',
        '23 dari 25 temuan minor telah ditutup dan diverifikasi auditor.',
      ],
    ],
    laporan: [
      'Laporan Hasil Audit Internal Siklus II & Verifikasi PTK 2026',
      'Laporan Audit Internal',
      '2026-11-29',
      'https://drive.google.com/drive/folders/puskesmas-kebonagung-audit-laporan',
      'Arif Budiman, S.KM',
      'Ringkasan temuan ketidaksesuaian, akar penyebab, dan status penutupan.',
    ],
    dataLink: [
      'Instrumen Daftar Tilik, Kertas Kerja & Log Temuan Audit Internal',
      'Spreadsheet Audit',
      '2026-12-04',
      'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-audit-data',
      'Tim Audit Internal',
      'Database terpadu status permintaan tindakan korektif (PTK) per kluster.',
    ],
  },
  {
    unitId: 'ilp-kia',
    general: [
      'DOC-ILP2-01',
      'Data Umum Kluster Kesehatan Ibu, Anak & Remaja',
      'Bdn. Siti Aminah, S.Tr.Keb',
      '198509122011012008',
      'Tahun 2026',
      '412 Ibu Hamil & 1.840 Balita Wilayah Kebonagung',
      'Pemetaan kohort ibu hamil K1-K6, deteksi dini risiko tinggi, pemantauan balita di 28 Posyandu siklus hidup.',
      'Aktif',
    ],
    capaian: [
      [
        'Cakupan Kunjungan Antenatal K6 Sesuai Standar',
        'Nov 2026',
        95,
        91.4,
        '%',
        'Bdn. Siti Aminah',
        'Perlu percepatan sweeping pada 2 desa wilayah pinggiran.',
      ],
      [
        'Cakupan Imunisasi Dasar Lengkap (IDL) Bayi',
        'Nov 2026',
        95,
        93.8,
        '%',
        'Koordinator Imunisasi',
        'Peningkatan 4,2% dibanding triwulan III melalui sweeping kader.',
      ],
    ],
    laporan: [
      'Laporan Pelaksanaan Kelas Ibu Hamil & Pemantauan Stunting',
      'Laporan Kegiatan',
      '2026-11-28',
      'https://drive.google.com/drive/folders/puskesmas-kebonagung-ilp2-laporan',
      'Bdn. Siti Aminah',
      'Dokumentasi PMT lokal balita gizi kurang dan audit maternal.',
    ],
    dataLink: [
      'Kohort Elektronik KIA & Rekapitulasi e-PPGBM',
      'Database Program',
      '2026-12-03',
      'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ilp2-data',
      'Tim Gizi & KIA',
      'Data berat/tinggi badan balita dan status imunisasi per desa.',
    ],
  },
  {
    unitId: 'ilp-dewasa-lansia',
    general: [
      'DOC-ILP3-01',
      'Data Umum Kluster Usia Produktif dan Lanjut Usia',
      'Ns. Hendra Wijaya, S.Kep',
      '198803222014021003',
      'Tahun 2026',
      '14.250 Penduduk Usia 15-59 Th & 3.120 Lansia',
      'Layanan skrining PTM terintegrasi (hipertensi, DM, obesitas, skrining jiwa) di Puskesmas dan Posbindu PTM.',
      'Aktif',
    ],
    capaian: [
      [
        'Skrining Kesehatan Usia Produktif (15-59 Tahun)',
        'Nov 2026',
        85,
        79.5,
        '%',
        'Ns. Hendra Wijaya',
        'Jadwal skrining perkantoran desa dan pabrik dijadwalkan ulang.',
      ],
      [
        'Pelayanan Kesehatan Lansia Sesuai Standar SPM',
        'Nov 2026',
        90,
        88.2,
        '%',
        'PJ Program Lansia',
        'Kunjungan homecare lansia risti berjalan di 7 desa binaan.',
      ],
    ],
    laporan: [
      'Laporan Skrining PTM & Prolanis Triwulan IV 2026',
      'Laporan Triwulan',
      '2026-11-25',
      'https://drive.google.com/drive/folders/puskesmas-kebonagung-ilp3-laporan',
      'Ns. Hendra Wijaya',
      'Hasil pemeriksaan tekanan darah, GDS, dan kepatuhan minum obat.',
    ],
    dataLink: [
      'Rekapitulasi ASIK PTM & Register Lansia Wilayah Kebonagung',
      'Dataset ASIK',
      '2026-12-02',
      'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ilp3-data',
      'Tim PTM',
      'Sinkronisasi data peserta Prolanis BPJS dan skrining mandiri.',
    ],
  },
  {
    unitId: 'ilp-pm-kesling',
    general: [
      'DOC-ILP4-01',
      'Data Umum Kluster Penanggulangan Penyakit Menular & Kesling',
      'Arif Budiman, S.KM',
      '198706102012121002',
      'Tahun 2026',
      '11 Desa Wilayah Kerja Puskesmas Kebonagung',
      'Penyelidikan epidemiologi kasus potensial KLB, investigasi kontak TB, pemberantasan sarang nyamuk (PSN), dan pengawasan kualitas air.',
      'Aktif',
    ],
    capaian: [
      [
        'Angka Keberhasilan Pengobatan TB (Treatment Success Rate)',
        'Nov 2026',
        90,
        92.5,
        '%',
        'PJ Program TB',
        'Pendampingan PMO aktif menurunkan angka putus berobat.',
      ],
      [
        'Inspeksi Kesehatan Lingkungan Sarana Air Minum & TPM',
        'Nov 2026',
        85,
        86.0,
        '%',
        'Arif Budiman, S.KM',
        'Seluruh depot air minum isi ulang telah diuji sampel bakteriologis.',
      ],
    ],
    laporan: [
      'Laporan Penyelidikan Epidemiologi DBD & Pemantauan Jentik Berkala',
      'Laporan Surveilans',
      '2026-11-29',
      'https://drive.google.com/drive/folders/puskesmas-kebonagung-ilp4-laporan',
      'Arif Budiman, S.KM',
      'Pemetaan ABJ (Angka Bebas Jentik) 11 desa dan kegiatan fogging fokus.',
    ],
    dataLink: [
      'Database SITB, SKDR Mingguan & E-Monev STBM',
      'Sistem Pelaporan',
      '2026-12-04',
      'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ilp4-data',
      'Tim Surveilans',
      'Log mingguan SKDR W1-W48 dan inspeksi sanitasi sekolah.',
    ],
  },
  {
    unitId: 'ilp-lintas-kluster',
    general: [
      'DOC-ILP5-01',
      'Data Umum Lintas Kluster (UGD, Lab, Farmasi & Gigi)',
      'drg. Maya Puspitasari',
      '199001182015032005',
      'Tahun 2026',
      'Seluruh Pasien Rawat Jalan, UGD & Rujukan Kluster 2-4',
      'Dukungan pemeriksaan laboratorium hematologi/kimia darah, pelayanan kefarmasian rasional, serta kegawatdaruratan 24 jam.',
      'Aktif',
    ],
    capaian: [
      [
        'Ketersediaan Obat Esensial & Vaksin (40 Item Indikator)',
        'Nov 2026',
        100,
        97.5,
        '%',
        'Apt. Rina Lestari, S.Farm',
        '1 item dalam proses pengiriman LPLPO dari Instalasi Farmasi Kab.',
      ],
      [
        'Waktu Tanggap Pelayanan Gawat Darurat (<= 5 Menit)',
        'Nov 2026',
        100,
        98.6,
        '%',
        'PJ UGD 24 Jam',
        'Audit triase bulanan menunjukkan kepatuhan tinggi.',
      ],
    ],
    laporan: [
      'Laporan Mutu Pelayanan Laboratorium, Farmasi & UGD Nov 2026',
      'Laporan Pelayanan',
      '2026-11-30',
      'https://drive.google.com/drive/folders/puskesmas-kebonagung-ilp5-laporan',
      'drg. Maya Puspitasari',
      'Evaluasi waktu tunggu resep racikan/non-racikan dan kalibrasi alat.',
    ],
    dataLink: [
      'Data Stok LPLPO Farmasi & Register Pemeriksaan Laboratorium',
      'Spreadsheet Terpadu',
      '2026-12-05',
      'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ilp5-data',
      'Instalasi Farmasi & Lab',
      'Rekapitulasi pemakaian obat harian dan jumlah pemeriksaan BTA/HbA1c.',
    ],
  },
  {
    unitId: 'bok',
    general: [
      'DOC-BOK-01',
      'Data Umum Anggaran BOK Puskesmas Kebonagung TA 2026',
      'Dian Permatasari, S.E',
      '198611042011012011',
      'TA 2026',
      'Pagu BOK Puskesmas Rp 985.400.000',
      'Pengelolaan dana DAK Non-Fisik BOK untuk kegiatan UKM esensial, PMT lokal, sweeping imunisasi, dan operasional Pustu.',
      'Aktif',
    ],
    capaian: [
      [
        'Realisasi Penyerapan Anggaran BOK Triwulan IV',
        'Des 2026',
        95,
        87.4,
        '%',
        'Bendahara BOK',
        'Proses verifikasi SPJ kegiatan bulan November dan Desember.',
      ],
      [
        'Ketepatan Waktu Pelaporan e-Renggar & OM-SPAN',
        'Nov 2026',
        100,
        100,
        '%',
        'Dian Permatasari, S.E',
        'Laporan realisasi disetujui Dinas Kesehatan tepat sebelum tanggal 10.',
      ],
    ],
    laporan: [
      'Laporan Pertanggungjawaban (LPJ) & SPJ BOK Tahap III 2026',
      'Laporan Keuangan',
      '2026-11-27',
      'https://drive.google.com/drive/folders/puskesmas-kebonagung-bok-laporan',
      'Bendahara BOK',
      'Bundel kuitansi, surat tugas, daftar hadir, dan notulensi lapangan.',
    ],
    dataLink: [
      'RKA, DPA & Matriks Monitoring Realisasi BOK TA 2026',
      'Spreadsheet Anggaran',
      '2026-12-05',
      'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-bok-data',
      'Tim Keuangan BOK',
      'Rincian pagu per sub-komponen kegiatan dan sisa anggaran aktif.',
    ],
  },
  {
    unitId: 'ukm',
    general: [
      'DOC-UKM-01',
      'Data Umum Program Upaya Kesehatan Masyarakat (UKM)',
      'Eko Prasetyo, S.KM',
      '198407192009021004',
      'Tahun 2026',
      '28 Posyandu Siklus Hidup & 14 Sekolah Binaan',
      'Koordinasi UKM Esensial (Promkes, Kesling, KIA-KB, Gizi, P2P) dan UKM Pengembangan (Kesehatan Tradisional, UKS, Kesehatan Kerja).',
      'Aktif',
    ],
    capaian: [
      [
        'Persentase Posyandu Aktif Siklus Hidup',
        'Nov 2026',
        90,
        92.9,
        '%',
        'Eko Prasetyo, S.KM',
        '26 dari 28 Posyandu telah menerapkan layanan 5 langkah terpadu.',
      ],
      [
        'Cakupan Penjaringan Kesehatan Anak Sekolah (UKS)',
        'Nov 2026',
        100,
        96.5,
        '%',
        'Tim Promkes & UKS',
        '14 SD/SMP/SMA sudah terskrining berkala pada semester ganjil.',
      ],
    ],
    laporan: [
      'Laporan Pembinaan Kader Posyandu & Kampanye Germas Kebonagung',
      'Laporan UKM',
      '2026-11-24',
      'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-laporan',
      'Eko Prasetyo, S.KM',
      'Dokumentasi penyuluhan PHBS tatanan rumah tangga dan sekolah.',
    ],
    dataLink: [
      'Database Strata Posyandu, PHBS & Penilaian Kinerja Puskesmas (PKP) UKM',
      'Database Program',
      '2026-12-01',
      'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-data',
      'Penanggung Jawab UKM',
      'Skor PKP bulanan per sub-program UKM Esensial dan Pengembangan.',
    ],
  },
  {
    unitId: 'zona-integritas',
    general: [
      'DOC-ZI-01',
      'Dokumen Induk Pembangunan Zona Integritas (WBK/WBBM)',
      'dr. Ratna Kusuma Wardani',
      '198204152010012014',
      'Tahun 2026',
      '6 Area Perubahan Reformasi Birokrasi',
      'Manajemen perubahan, penataan tatalaksana, penataan sistem manajemen SDM, penguatan akuntabilitas, penguatan pengawasan, dan peningkatan kualitas pelayanan publik.',
      'Aktif',
    ],
    capaian: [
      [
        'Kelengkapan LKE (Lembar Kerja Evaluasi) 6 Area Perubahan',
        'Triwulan IV 2026',
        100,
        91.0,
        '%',
        'Tim Kerja ZI',
        'Area Penguatan Pengawasan (WBS & Gratifikasi) sedang dilengkapi.',
      ],
      [
        'Indeks Persepsi Anti Korupsi (IPAK) Puskesmas',
        'Semester II 2026',
        90,
        94.2,
        '%',
        'Pokja Pelayanan Publik',
        'Survei responden pasien rawat jalan melebihi target minimal.',
      ],
    ],
    laporan: [
      'Laporan Monev Agen Perubahan, Pakta Integritas & Pengendalian Gratifikasi',
      'Laporan ZI',
      '2026-11-22',
      'https://drive.google.com/drive/folders/puskesmas-kebonagung-zi-laporan',
      'Ketua Tim ZI',
      'Bukti dukung inovasi layanan antrean cepat dan deklarasi bebas pungli.',
    ],
    dataLink: [
      'Repositori Bukti Dukung LKE PMPZI 6 Area Perubahan',
      'Repositori ZI',
      '2026-12-03',
      'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-zi-data',
      'Sekretariat ZI',
      'Daftar tautan SK, SOP pelayanan, dan dokumentasi sosialisasi UPG.',
    ],
  },
  {
    unitId: 'ombudsmen',
    general: [
      'DOC-OMB-01',
      'Data Umum Kepatuhan Standar Pelayanan Publik & Pengaduan',
      'Lestari Handayani, S.Sos',
      '198905142014032006',
      'Tahun 2026',
      'Seluruh Unit Layanan Publik Puskesmas Kebonagung',
      'Pengelolaan kanal pengaduan SP4N-LAPOR!, kotak saran, WhatsApp center, maklumat pelayanan, serta evaluasi kepatuhan standar pelayanan Ombudsman RI.',
      'Aktif',
    ],
    capaian: [
      [
        'Penyelesaian Tindak Lanjut Pengaduan Masyarakat (<= 3 Hari Kerja)',
        'Nov 2026',
        100,
        100,
        '%',
        'Lestari Handayani, S.Sos',
        '18 dari 18 aduan masuk triwulan IV tuntas ditindaklanjuti.',
      ],
      [
        'Nilai Survei Kepuasan Masyarakat (SKM) Pelayanan Publik',
        'Semester II 2026',
        88,
        91.6,
        '%',
        'Tim Pengaduan & SKM',
        'Kategori Mutu Pelayanan A (Sangat Baik) dari 450 responden.',
      ],
    ],
    laporan: [
      'Laporan Rekapitulasi Pengaduan Masyarakat & Hasil SKM Semester II',
      'Laporan Pelayanan Publik',
      '2026-11-30',
      'https://drive.google.com/drive/folders/puskesmas-kebonagung-ombudsmen-laporan',
      'Lestari Handayani, S.Sos',
      'Analisis keluhan waktu tunggu loket dan langkah perbaikan alur pendaftaran.',
    ],
    dataLink: [
      'Register SP4N-LAPOR!, Maklumat Pelayanan & Standar Pelayanan (14 Komponen)',
      'Repositori Publik',
      '2026-12-04',
      'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ombudsmen-data',
      'Tim Kepatuhan Layanan',
      'Checklist 14 komponen standar pelayanan sesuai UU 25/2009.',
    ],
  },
];

let dbInitPromise: Promise<void> | null = null;

export function ensureDatabaseReady(env: WorkerEnv): Promise<void> {
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      await env.DB.batch(SCHEMA_STATEMENTS.map((sql) => env.DB.prepare(sql)));

      // Seed default portal account once
      const sentinel = 'portal-default-account';
      const portalSeeded = await env.DB.prepare(
        'SELECT unit_id FROM seeded_units WHERE unit_id = ?',
      )
        .bind(sentinel)
        .first<{ unit_id: string }>();
      const portalCount = await env.DB.prepare(
        'SELECT COUNT(*) as total FROM portal_accounts',
      ).first<{ total: number }>();

      const batchStatements: D1PreparedStatement[] = [];
      const now = new Date().toISOString();

      if (!portalSeeded && (portalCount?.total ?? 0) === 0) {
        const defaultUserId = normalizeUserId(
          env.DEFAULT_PORTAL_USER_ID || 'kebonagung.tu@gmail.com',
        );
        const envPassword = (env.DEFAULT_PORTAL_PASSWORD ?? '').trim();
        const passwordHash = envPassword
          ? await hashPasswordPbkdf2(envPassword)
          : INITIAL_PORTAL_PBKDF2_HASH;

        batchStatements.push(
          env.DB.prepare(
            `INSERT INTO portal_accounts
             (user_id, nama, jabatan, password_hash, is_primary, created_at, updated_at)
             VALUES (?, ?, ?, ?, 1, ?, ?)`,
          ).bind(
            defaultUserId,
            'Tata Usaha Puskesmas Kebonagung',
            'Akses Portal Puskesmas Kebonagung',
            passwordHash,
            now,
            now,
          ),
          env.DB.prepare(
            'INSERT OR IGNORE INTO seeded_units (unit_id) VALUES (?)',
          ).bind(sentinel),
        );
      } else if (!portalSeeded) {
        batchStatements.push(
          env.DB.prepare(
            'INSERT OR IGNORE INTO seeded_units (unit_id) VALUES (?)',
          ).bind(sentinel),
        );
      }

      // Seed initial units idempotently
      const seededRows = await env.DB.prepare(
        'SELECT unit_id FROM seeded_units',
      ).all<{ unit_id: string }>();
      const seededSet = new Set(seededRows.results.map((r) => r.unit_id));

      const existingUnitsRows = await env.DB.prepare(
        'SELECT DISTINCT unit_id FROM unit_general_data',
      ).all<{ unit_id: string }>();
      const existingSet = new Set(
        existingUnitsRows.results.map((r) => r.unit_id),
      );

      const seedTime = '2026-12-07T08:00:00.000Z';
      for (const item of INITIAL_UNIT_SEEDS) {
        if (seededSet.has(item.unitId) || existingSet.has(item.unitId)) {
          if (!seededSet.has(item.unitId)) {
            batchStatements.push(
              env.DB.prepare(
                'INSERT OR IGNORE INTO seeded_units (unit_id) VALUES (?)',
              ).bind(item.unitId),
            );
          }
          continue;
        }

        batchStatements.push(
          env.DB.prepare(
            `INSERT INTO unit_general_data
             (unit_id, kode_dokumen, judul, penanggung_jawab, nip_pj, periode, sasaran, ringkasan, status, updated_by, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(item.unitId, ...item.general, 'Sistem Awal', seedTime),
        );

        for (const cap of item.capaian) {
          batchStatements.push(
            env.DB.prepare(
              `INSERT INTO unit_capaian_program
               (unit_id, indikator, periode, target, realisasi, satuan, penanggung_jawab, catatan, updated_by, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ).bind(item.unitId, ...cap, 'Sistem Awal', seedTime),
          );
        }

        batchStatements.push(
          env.DB.prepare(
            `INSERT INTO unit_links
             (unit_id, kind, judul, kategori, tanggal, url, pengunggah, keterangan, updated_at)
             VALUES (?, 'laporan', ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(item.unitId, ...item.laporan, seedTime),
          env.DB.prepare(
            `INSERT INTO unit_links
             (unit_id, kind, judul, kategori, tanggal, url, pengunggah, keterangan, updated_at)
             VALUES (?, 'data', ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(item.unitId, ...item.dataLink, seedTime),
          env.DB.prepare(
            'INSERT OR IGNORE INTO seeded_units (unit_id) VALUES (?)',
          ).bind(item.unitId),
        );
      }

      if (batchStatements.length > 0) {
        await env.DB.batch(batchStatements);
      }
    })().catch((err) => {
      dbInitPromise = null;
      throw err;
    });
  }
  return dbInitPromise;
}

export async function getUnitSummaryStats(
  db: D1Database,
): Promise<UnitSummaryStats[]> {
  const [generalRes, capaianRes, linkRes] = await Promise.all([
    db
      .prepare(
        'SELECT unit_id, COUNT(*) as cnt FROM unit_general_data GROUP BY unit_id',
      )
      .all<{ unit_id: string; cnt: number }>(),
    db
      .prepare(
        `SELECT unit_id, COUNT(*) as cnt,
         AVG(CASE WHEN target > 0 THEN MIN((realisasi / target) * 100.0, 120.0) ELSE 0 END) as avg_pct
         FROM unit_capaian_program GROUP BY unit_id`,
      )
      .all<{ unit_id: string; cnt: number; avg_pct: number | null }>(),
    db
      .prepare(
        'SELECT unit_id, kind, COUNT(*) as cnt FROM unit_links GROUP BY unit_id, kind',
      )
      .all<{ unit_id: string; kind: 'laporan' | 'data'; cnt: number }>(),
  ]);

  const gMap = new Map(generalRes.results.map((r) => [r.unit_id, r.cnt]));
  const cMap = new Map(
    capaianRes.results.map((r) => [
      r.unit_id,
      { cnt: r.cnt, avg: r.avg_pct ?? 0 },
    ]),
  );
  const lMap = new Map<string, { laporan: number; data: number }>();
  for (const row of linkRes.results) {
    const cur = lMap.get(row.unit_id) ?? { laporan: 0, data: 0 };
    if (row.kind === 'laporan') cur.laporan = row.cnt;
    if (row.kind === 'data') cur.data = row.cnt;
    lMap.set(row.unit_id, cur);
  }

  return PUSKESMAS_UNITS.map((u) => {
    const cap = cMap.get(u.id);
    const lnk = lMap.get(u.id);
    return {
      unitId: u.id,
      generalCount: gMap.get(u.id) ?? 0,
      capaianCount: cap?.cnt ?? 0,
      avgCapaianPct: Number((cap?.avg ?? 0).toFixed(1)),
      laporanCount: lnk?.laporan ?? 0,
      dataLinkCount: lnk?.data ?? 0,
    };
  });
}

export async function getUnitRecords(
  db: D1Database,
  unitId: UnitId,
): Promise<{
  generalData: GeneralDataRecord[];
  capaianProgram: CapaianRecord[];
  laporanLinks: LinkRecord[];
  dataLinks: LinkRecord[];
}> {
  const [generalRes, capaianRes, linkRes, attachmentRes] = await Promise.all([
    db
      .prepare(
        `SELECT id, unit_id as unitId, kode_dokumen as kodeDokumen, judul,
         penanggung_jawab as penanggungJawab, nip_pj as nipPj, periode, sasaran,
         ringkasan, status, updated_by as updatedBy, updated_at as updatedAt
         FROM unit_general_data WHERE unit_id = ? ORDER BY id DESC`,
      )
      .bind(unitId)
      .all<GeneralDataRecord>(),
    db
      .prepare(
        `SELECT id, unit_id as unitId, indikator, periode, target, realisasi, satuan,
         penanggung_jawab as penanggungJawab, catatan, updated_by as updatedBy,
         updated_at as updatedAt
         FROM unit_capaian_program WHERE unit_id = ? ORDER BY id DESC`,
      )
      .bind(unitId)
      .all<CapaianRecord>(),
    db
      .prepare(
        `SELECT id, unit_id as unitId, kind, judul, kategori, tanggal, url,
         pengunggah, keterangan, updated_at as updatedAt
         FROM unit_links WHERE unit_id = ? ORDER BY tanggal DESC, id DESC`,
      )
      .bind(unitId)
      .all<LinkRecord>(),
    db
      .prepare(
        `SELECT id, unit_id as unitId, record_type as recordType, record_id as recordId,
         kind, label, url, stored_name as storedName, mime_type as mimeType,
         file_size as fileSize, uploaded_by as uploadedBy, created_at as createdAt
         FROM record_attachments WHERE unit_id = ? ORDER BY id ASC`,
      )
      .bind(unitId)
      .all<RecordAttachment>(),
  ]);

  const attachmentMap = new Map<string, RecordAttachment[]>();
  for (const att of attachmentRes.results) {
    const key = `${att.recordType}:${att.recordId}`;
    const list = attachmentMap.get(key) ?? [];
    list.push(att);
    attachmentMap.set(key, list);
  }

  const withGeneralAttachments = generalRes.results.map((g) => ({
    ...g,
    attachments: attachmentMap.get(`general:${g.id}`) ?? [],
  }));
  const withCapaianAttachments = capaianRes.results.map((c) => ({
    ...c,
    attachments: attachmentMap.get(`capaian:${c.id}`) ?? [],
  }));
  const withLinkAttachments = linkRes.results.map((l) => ({
    ...l,
    attachments: attachmentMap.get(`links:${l.id}`) ?? [],
  }));

  return {
    generalData: withGeneralAttachments,
    capaianProgram: withCapaianAttachments,
    laporanLinks: withLinkAttachments.filter((l) => l.kind === 'laporan'),
    dataLinks: withLinkAttachments.filter((l) => l.kind === 'data'),
  };
}

export interface StoredAdminCredential {
  id: number;
  nip: string;
  userId: string;
  nama: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredPortalAccount extends PortalAccountSummary {
  passwordHash: string;
}

export async function findEmployeeByNip(
  db: D1Database,
  nip: string,
): Promise<(EmployeeUser & { namaNormalized: string }) | null> {
  const row = await db
    .prepare(
      `SELECT id, nip, nama, nama_normalized as namaNormalized, jabatan, created_at as createdAt
       FROM employees WHERE nip = ?`,
    )
    .bind(normalizeNip(nip))
    .first<Omit<EmployeeUser, 'role'> & { namaNormalized: string }>();
  if (!row) return null;
  return { ...row, role: 'employee', authType: 'employee' };
}

export async function findPortalAccountByUserId(
  db: D1Database,
  userId: string,
): Promise<StoredPortalAccount | null> {
  const row = await db
    .prepare(
      `SELECT id, user_id as userId, nama, jabatan, password_hash as passwordHash,
       is_primary as isPrimary, created_at as createdAt, updated_at as updatedAt
       FROM portal_accounts WHERE user_id = ?`,
    )
    .bind(normalizeUserId(userId))
    .first<Omit<StoredPortalAccount, 'isPrimary'> & { isPrimary: number }>();
  if (!row) return null;
  return { ...row, isPrimary: Boolean(row.isPrimary) };
}

export async function findPortalAccountById(
  db: D1Database,
  id: number,
): Promise<StoredPortalAccount | null> {
  const row = await db
    .prepare(
      `SELECT id, user_id as userId, nama, jabatan, password_hash as passwordHash,
       is_primary as isPrimary, created_at as createdAt, updated_at as updatedAt
       FROM portal_accounts WHERE id = ?`,
    )
    .bind(id)
    .first<Omit<StoredPortalAccount, 'isPrimary'> & { isPrimary: number }>();
  if (!row) return null;
  return { ...row, isPrimary: Boolean(row.isPrimary) };
}

export async function listPortalAccounts(
  db: D1Database,
): Promise<PortalAccountSummary[]> {
  const res = await db
    .prepare(
      `SELECT id, user_id as userId, nama, jabatan,
       is_primary as isPrimary, created_at as createdAt, updated_at as updatedAt
       FROM portal_accounts ORDER BY is_primary DESC, id ASC`,
    )
    .all<Omit<PortalAccountSummary, 'isPrimary'> & { isPrimary: number }>();
  return res.results.map((r) => ({ ...r, isPrimary: Boolean(r.isPrimary) }));
}

export async function getAdminCredential(
  db: D1Database,
): Promise<StoredAdminCredential | null> {
  const row = await db
    .prepare(
      `SELECT id, nip, user_id as userId, nama, password_hash as passwordHash,
       created_at as createdAt, updated_at as updatedAt
       FROM admin_credentials WHERE id = 1`,
    )
    .first<StoredAdminCredential>();
  if (!row) return null;
  return {
    ...row,
    userId: row.userId || normalizeUserId(row.nip),
    updatedAt: row.updatedAt || row.createdAt,
  };
}

export async function deleteAttachmentsForRecord(
  db: D1Database,
  unitId: UnitId,
  recordType: RecordTableType,
  recordId: number,
): Promise<RecordAttachment[]> {
  const rows = await db
    .prepare(
      `SELECT id, unit_id as unitId, record_type as recordType, record_id as recordId,
       kind, label, url, stored_name as storedName, mime_type as mimeType,
       file_size as fileSize, uploaded_by as uploadedBy, created_at as createdAt
       FROM record_attachments WHERE unit_id = ? AND record_type = ? AND record_id = ?`,
    )
    .bind(unitId, recordType, recordId)
    .all<RecordAttachment>();

  if (rows.results.length > 0) {
    await db.batch(
      rows.results.map((att) =>
        db
          .prepare('DELETE FROM record_attachment_chunks WHERE attachment_id = ?')
          .bind(att.id),
      ),
    );
  }

  await db
    .prepare(
      'DELETE FROM record_attachments WHERE unit_id = ? AND record_type = ? AND record_id = ?',
    )
    .bind(unitId, recordType, recordId)
    .run();

  return rows.results;
}

const D1_CHUNK_BYTE_SIZE = 512 * 1024;

function uint8ToBase64(bytes: Uint8Array): string {
  const sliceSize = 0x4000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const slice = bytes.subarray(i, Math.min(i + sliceSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function saveAttachmentChunks(
  db: D1Database,
  attachmentId: number,
  buffer: ArrayBuffer,
): Promise<void> {
  const bytes = new Uint8Array(buffer);
  const statements: D1PreparedStatement[] = [];
  let chunkIndex = 0;
  for (let offset = 0; offset < bytes.length; offset += D1_CHUNK_BYTE_SIZE) {
    const chunk = bytes.subarray(
      offset,
      Math.min(offset + D1_CHUNK_BYTE_SIZE, bytes.length),
    );
    statements.push(
      db
        .prepare(
          `INSERT INTO record_attachment_chunks (attachment_id, chunk_index, data)
           VALUES (?, ?, ?)`,
        )
        .bind(attachmentId, chunkIndex++, uint8ToBase64(chunk)),
    );
  }

  for (let i = 0; i < statements.length; i += 8) {
    await db.batch(statements.slice(i, i + 8));
  }
}

export async function readAttachmentBytes(
  db: D1Database,
  attachmentId: number,
): Promise<Uint8Array | null> {
  const res = await db
    .prepare(
      `SELECT data FROM record_attachment_chunks
       WHERE attachment_id = ? ORDER BY chunk_index ASC`,
    )
    .bind(attachmentId)
    .all<{ data: string }>();

  if (res.results.length === 0) return null;

  const decodedChunks = res.results.map((row) => base64ToUint8(row.data));
  const totalLength = decodedChunks.reduce((sum, c) => sum + c.length, 0);
  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of decodedChunks) {
    combined.set(chunk, offset);
    offset += chunk.length;
  }
  return combined;
}

export async function deleteAttachmentChunks(
  db: D1Database,
  attachmentId: number,
): Promise<void> {
  await db
    .prepare('DELETE FROM record_attachment_chunks WHERE attachment_id = ?')
    .bind(attachmentId)
    .run();
}

export async function createRecordAttachment(
  db: D1Database,
  input: {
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
  },
): Promise<RecordAttachment> {
  const now = new Date().toISOString();
  const res = await db
    .prepare(
      `INSERT INTO record_attachments
       (unit_id, record_type, record_id, kind, label, url, stored_name, mime_type, file_size, uploaded_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      input.unitId,
      input.recordType,
      input.recordId,
      input.kind,
      input.label,
      input.url,
      input.storedName,
      input.mimeType,
      input.fileSize,
      input.uploadedBy,
      now,
    )
    .run();

  return {
    id: Number(res.meta.last_row_id ?? 0),
    ...input,
    createdAt: now,
  };
}
