import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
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

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'puskesmas_kebonagung.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS employees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nip TEXT NOT NULL UNIQUE,
    nama TEXT NOT NULL,
    nama_normalized TEXT NOT NULL,
    jabatan TEXT NOT NULL DEFAULT 'Staf Puskesmas Kebonagung',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_credentials (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    nip TEXT NOT NULL,
    nama TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS unit_general_data (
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
  );

  CREATE TABLE IF NOT EXISTS unit_capaian_program (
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
  );

  CREATE TABLE IF NOT EXISTS unit_links (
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
  );

  CREATE TABLE IF NOT EXISTS record_attachments (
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
  );

  CREATE TABLE IF NOT EXISTS portal_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL UNIQUE,
    nama TEXT NOT NULL,
    jabatan TEXT NOT NULL DEFAULT 'Tata Usaha Puskesmas Kebonagung',
    password_hash TEXT NOT NULL,
    is_primary INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_general_unit ON unit_general_data(unit_id);
  CREATE INDEX IF NOT EXISTS idx_capaian_unit ON unit_capaian_program(unit_id);
  CREATE INDEX IF NOT EXISTS idx_links_unit_kind ON unit_links(unit_id, kind);
  CREATE INDEX IF NOT EXISTS idx_attachments_record ON record_attachments(unit_id, record_type, record_id);
`);

function ensureAdminCredentialColumns(): void {
  const cols = db
    .prepare('PRAGMA table_info(admin_credentials)')
    .all() as Array<{ name: string }>;
  const names = new Set(cols.map((c) => c.name));
  if (!names.has('user_id')) {
    db.exec("ALTER TABLE admin_credentials ADD COLUMN user_id TEXT NOT NULL DEFAULT ''");
  }
  if (!names.has('updated_at')) {
    db.exec("ALTER TABLE admin_credentials ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
  }
}

ensureAdminCredentialColumns();

export function normalizeNip(input: string): string {
  return input.trim().replace(/\s+/g, '').toUpperCase();
}

export function normalizeUserId(input: string): string {
  return input.trim().replace(/\s+/g, '').toLowerCase();
}

export function normalizeName(input: string): string {
  return input.trim().replace(/\s+/g, ' ').toLowerCase();
}

function seedInitialData(): void {
  const existingCount = db
    .prepare('SELECT COUNT(*) as total FROM unit_general_data')
    .get() as { total: number };
  if (existingCount.total > 0) {
    return;
  }

  const now = '2026-12-07T08:00:00.000Z';

  const insertGeneral = db.prepare(`
    INSERT INTO unit_general_data
      (unit_id, kode_dokumen, judul, penanggung_jawab, nip_pj, periode, sasaran, ringkasan, status, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertCapaian = db.prepare(`
    INSERT INTO unit_capaian_program
      (unit_id, indikator, periode, target, realisasi, satuan, penanggung_jawab, catatan, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertLink = db.prepare(`
    INSERT INTO unit_links
      (unit_id, kind, judul, kategori, tanggal, url, pengunggah, keterangan, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seedSeeds: Array<{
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

  const tx = db.transaction(() => {
    for (const item of seedSeeds) {
      insertGeneral.run(
        item.unitId,
        ...item.general,
        'Sistem Awal',
        now,
      );
      for (const cap of item.capaian) {
        insertCapaian.run(
          item.unitId,
          ...cap,
          'Sistem Awal',
          now,
        );
      }
      insertLink.run(item.unitId, 'laporan', ...item.laporan, now);
      insertLink.run(item.unitId, 'data', ...item.dataLink, now);
    }
  });
  tx();
}

seedInitialData();

db.exec(`
  CREATE TABLE IF NOT EXISTS seeded_units (
    unit_id TEXT PRIMARY KEY
  );
`);

function seedSubUnitIfNeeded(): void {
  const subSeeds: Array<{
    unitId: UnitId;
    general: [string, string, string, string, string, string, string, string];
    capaian: Array<[string, string, number, number, string, string, string]>;
    laporan: [string, string, string, string, string, string];
    dataLink: [string, string, string, string, string, string];
  }> = [
    {
      unitId: 'ilp-manajemen-inti',
      general: [
        'DOC-ILP1-01',
        'Rencana Usulan Kegiatan (RUK) & RPK Puskesmas Kebonagung 2026',
        'dr. Ratna Kusuma Wardani',
        '198204152010012014',
        'Tahun 2026',
        'Seluruh Kluster 1–5 & 8 Pustu Wilayah Kerja',
        'Dokumen perencanaan tingkat puskesmas (PTP), jadwal lokakarya mini bulanan & tribulanan lintas sektor, serta instrumen PKP.',
        'Aktif',
      ],
      capaian: [
        [
          'Kesesuaian RPK dengan Realisasi Kegiatan Bulanan',
          'Triwulan IV 2026',
          100,
          96.5,
          '%',
          'Tim Manajemen Inti',
          'Evaluasi rutin melalui lokakarya mini bulanan setiap minggu pertama.',
        ],
      ],
      laporan: [
        'Laporan Evaluasi Kinerja Puskesmas (PKP) & Lokakarya Mini 2026',
        'Laporan Manajemen',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-manajemen-inti',
        'Tim Manajemen Inti',
        'Rekapitulasi notulensi lokmin bulanan dan tribulanan lintas sektor.',
      ],
      dataLink: [
        'Matriks RUK, RPK Tahunan & Jadwal Lokakarya Mini 2026',
        'Spreadsheet Perencanaan',
        '2026-12-01',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-manajemen-inti',
        'Tim Perencana',
        'Daftar target kinerja tahunan dan rincian kegiatan per kluster.',
      ],
    },
    {
      unitId: 'ilp-manajemen-arsip',
      general: [
        'DOC-ILP1-02',
        'Pedoman Tata Naskah Dinas, Kearsipan & Jadwal Retensi Arsip',
        'Siti Nurhaliza, S.AP',
        '199104122015032009',
        'Tahun 2026',
        'Seluruh Dokumen SK, SOP, Surat Masuk & Keluar',
        'Penomoran surat dinas terstandar, indeks arsip aktif/inaktif, serta digitalisasi SK dan SOP seluruh kluster layanan.',
        'Aktif',
      ],
      capaian: [
        [
          'Digitalisasi Dokumen SK & SOP Terkendali',
          'Nov 2026',
          100,
          98.0,
          '%',
          'Petugas Tata Usaha & Arsip',
          'Seluruh dokumen akreditasi dan tata naskah telah terindeks digital.',
        ],
      ],
      laporan: [
        'Laporan Rekapitulasi Surat Masuk/Keluar & Pemusnahan Arsip 2026',
        'Laporan Kearsipan',
        '2026-11-29',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-arsip',
        'Siti Nurhaliza, S.AP',
        'Berita acara penataan arsip dan daftar dokumen aktif.',
      ],
      dataLink: [
        'Buku Register Surat Dinas & Indeks Master SK/SOP Puskesmas',
        'Database Arsip',
        '2026-12-02',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-arsip',
        'Subbag Tata Usaha',
        'Katalog elektronik dokumen resmi puskesmas.',
      ],
    },
    {
      unitId: 'ilp-manajemen-sdm',
      general: [
        'DOC-ILP1-03',
        'Peta Jabatan, Analisis Beban Kerja (ABK) & Daftar Urut Kepangkatan',
        'Kasubbag Tata Usaha',
        '198305202009012007',
        'Tahun 2026',
        '52 Pegawai ASN, PPPK & Tenaga Kontrak',
        'Monitoring masa berlaku STR/SIP tenaga kesehatan, jadwal cuti, rencana peningkatan kompetensi/pelatihan, dan evaluasi SKP.',
        'Aktif',
      ],
      capaian: [
        [
          'Kelengkapan STR & SIP Aktif Tenaga Kesehatan',
          'Nov 2026',
          100,
          100,
          '%',
          'Pengelola Kepegawaian',
          'Seluruh tenaga medis dan paramedis memiliki STR/SIP yang masih berlaku.',
        ],
      ],
      laporan: [
        'Laporan Pengembangan Kompetensi SDM & Evaluasi Kinerja Pegawai',
        'Laporan SDM',
        '2026-11-28',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-sdm',
        'Kasubbag Tata Usaha',
        'Rekap sertifikat pelatihan, seminar, dan pembinaan disiplin ASN.',
      ],
      dataLink: [
        'Master Data Kepegawaian, STR/SIP & Jadwal Jaga Puskesmas',
        'Spreadsheet SDM',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-sdm',
        'Tim Kepegawaian',
        'Monitoring tanggal kedaluwarsa izin praktik dan rekap absensi.',
      ],
    },
    {
      unitId: 'ilp-manajemen-sarpras',
      general: [
        'DOC-ILP1-04',
        'Rencana Pemeliharaan Gedung, Kalibrasi Alkes & Update ASPAK 2026',
        'Bambang Sutrisno, A.Md.TEM',
        '198908142014021004',
        'Tahun 2026',
        'Gedung Induk, 8 Pustu & Peralatan Medis Kluster',
        'Jadwal pemeliharaan preventif alat kesehatan, pembaruan berkala aplikasi ASPAK Kemenkes, serta pemeliharaan fisik bangunan.',
        'Aktif',
      ],
      capaian: [
        [
          'Kepatuhan Kalibrasi Alat Kesehatan Wajib Tepat Waktu',
          'Tahun 2026',
          100,
          95.0,
          '%',
          'PJ Sarana Prasarana',
          'Kalibrasi alat UGD, KIA, dan laboratorium terjadwal bersama BPFK.',
        ],
      ],
      laporan: [
        'Laporan Pemeliharaan Gedung & Sertifikat Kalibrasi Alkes 2026',
        'Laporan Sarpras',
        '2026-11-27',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-sarpras',
        'Bambang Sutrisno, A.Md.TEM',
        'Dokumentasi perbaikan AC, genset, dan kalibrasi tensimeter/timbangan.',
      ],
      dataLink: [
        'Inventaris Peralatan Medis & Rekapitulasi Data ASPAK',
        'Database ASPAK',
        '2026-12-01',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-sarpras',
        'Tim Sarpras',
        'Daftar status kelaikan alat kesehatan di setiap ruangan layanan.',
      ],
    },
    {
      unitId: 'ilp-manajemen-perbekalan',
      general: [
        'DOC-ILP1-05',
        'Perencanaan RKO, Pengelolaan Obat, BMHP, Reagen & Vaksin',
        'Apt. Rina Lestari, S.Farm',
        '199103252016022003',
        'Tahun 2026',
        'Gudang Farmasi, Ruang Obat, Lab & Ruang Imunisasi',
        'Pengendalian stok aman obat esensial, pemantauan suhu cold chain vaksin harian, pelaporan LPLPO, dan pemusnahan obat kedaluwarsa.',
        'Aktif',
      ],
      capaian: [
        [
          'Kesesuaian Ketersediaan Obat & BMHP Esensial',
          'Nov 2026',
          100,
          97.5,
          '%',
          'Apt. Rina Lestari, S.Farm',
          'Stok opname bulanan berjalan tertib tanpa kekosongan obat kritis.',
        ],
      ],
      laporan: [
        'Laporan Pemakaian & Lembar Permintaan Obat (LPLPO) Bulanan',
        'Laporan Farmasi',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-perbekalan',
        'Apt. Rina Lestari, S.Farm',
        'Rekapitulasi stok opname, suhu vaksin, dan berita acara obat ED.',
      ],
      dataLink: [
        'Kartu Stok Elektronik Obat, BMHP & Reagen Laboratorium',
        'Spreadsheet Farmasi',
        '2026-12-05',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-perbekalan',
        'Instalasi Farmasi',
        'Monitoring batch dan tanggal kedaluwarsa seluruh perbekalan kesehatan.',
      ],
    },
    {
      unitId: 'ilp-manajemen-mutu',
      general: [
        'DOC-ILP1-06',
        'Pedoman Mutu, Indikator Nasional Mutu (INM) & Struktur Tim Mutu 2026',
        'drg. Maya Puspitasari',
        '199001182015032005',
        'Tahun 2026',
        'Seluruh Unit Layanan Klinis & UKM Puskesmas Kebonagung',
        'Penetapan SK Tim Mutu, profil Indikator Nasional Mutu (INM), indikator mutu prioritas puskesmas, PDSA, serta jadwal Rapat Tinjauan Manajemen.',
        'Aktif',
      ],
      capaian: [
        [
          'Kepatuhan Kebersihan Tangan Petugas (INM)',
          'Nov 2026',
          85,
          94.2,
          '%',
          'Ketua Tim Mutu',
          'Observasi 5 momen cuci tangan pada poli umum, KIA, UGD, dan lab.',
        ],
        [
          'Kepuasan Pasien Terhadap Layanan Puskesmas (INM)',
          'Nov 2026',
          88,
          91.8,
          '%',
          'Tim Mutu Kebonagung',
          'Hasil survei SKM dan kotak saran digital unit rawat jalan.',
        ],
      ],
      laporan: [
        'Laporan Rapat Tinjauan Manajemen (RTM) & Evaluasi INM Semester II',
        'Laporan Mutu',
        '2026-11-28',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-mutu-laporan',
        'drg. Maya Puspitasari',
        'Notulensi RTM, analisis capaian mutu prioritas, dan rencana PDSA.',
      ],
      dataLink: [
        'Register Indikator Nasional Mutu (INM) & Mutu Prioritas 2026',
        'Spreadsheet Mutu',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-mutu-data',
        'Sekretariat Mutu',
        'Rekapitulasi bulanan indikator mutu seluruh kluster layanan.',
      ],
    },
    {
      unitId: 'ilp-manajemen-ppi',
      general: [
        'DOC-ILP1-07',
        'Program Pencegahan & Pengendalian Infeksi (PPI) Puskesmas 2026',
        'Ns. Dewi Kartika, S.Kep',
        '198810112014022004',
        'Tahun 2026',
        'Seluruh Petugas Klinis, Kebersihan & Pengelola Limbah',
        'Surveilans infeksi terkait pelayanan (HAIs), audit APD & etika batuk, sterilisasi alat medis, serta pengawasan pengelolaan limbah infeksius/B3.',
        'Aktif',
      ],
      capaian: [
        [
          'Kepatuhan Penggunaan APD Sesuai Indikasi Layanan',
          'Nov 2026',
          100,
          96.0,
          '%',
          'Tim PPI Puskesmas',
          'Audit rutin di UGD, poli gigi, laboratorium, dan persalinan.',
        ],
      ],
      laporan: [
        'Laporan Audit PPI, Sterilisasi Instrumen & Pengelolaan Limbah B3',
        'Laporan PPI',
        '2026-11-29',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ppi',
        'Ns. Dewi Kartika, S.Kep',
        'Manifest limbah B3 pihak ketiga dan hasil audit kepatuhan PPI.',
      ],
      dataLink: [
        'Checklist Audit Kebersihan Tangan, APD & Log Limbah Medis',
        'Spreadsheet PPI',
        '2026-12-04',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ppi',
        'Tim PPI',
        'Rekapitulasi harian timbangan limbah infeksius dan benda tajam.',
      ],
    },
    {
      unitId: 'ilp-manajemen-resiko',
      general: [
        'DOC-ILP1-08',
        'Register Manajemen Risiko Klinis & Non-Klinis Puskesmas 2026',
        'Tim Mutu & Manajemen Risiko',
        '199001182015032005',
        'Tahun 2026',
        'Seluruh Proses Pelayanan, Manajemen & Sarana',
        'Identifikasi potensi risiko, skoring matriks gradasi risiko, penyusunan Failure Mode and Effects Analysis (FMEA), dan evaluasi mitigasi.',
        'Aktif',
      ],
      capaian: [
        [
          'Penyelesaian Rencana Mitigasi Risiko Prioritas Tinggi',
          'Triwulan IV 2026',
          100,
          90.0,
          '%',
          'Koordinator Manajemen Risiko',
          '9 dari 10 rencana mitigasi risiko prioritas telah diimplementasikan.',
        ],
      ],
      laporan: [
        'Laporan Tahunan Register Risiko & Analisis FMEA Layanan Prioritas',
        'Laporan Risiko',
        '2026-11-26',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-resiko',
        'Tim Manajemen Risiko',
        'Evaluasi efektivitas pengendalian risiko di farmasi, UGD, dan loket.',
      ],
      dataLink: [
        'Register Risiko Terpadu Kluster 1–5 & Matriks Evaluasi FMEA',
        'Spreadsheet Risiko',
        '2026-12-02',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-resiko',
        'Tim Mutu & Risiko',
        'Daftar risiko operasional beserta penanggung jawab tindak lanjut.',
      ],
    },
    {
      unitId: 'ilp-manajemen-mfk',
      general: [
        'DOC-ILP1-09',
        'Program Manajemen Fasilitas & Keselamatan (MFK) Puskesmas 2026',
        'Bambang Sutrisno, A.Md.TEM',
        '198908142014021004',
        'Tahun 2026',
        'Area Gedung Puskesmas, APAR, Jalur Evakuasi & Utilitas',
        'Inspeksi keamanan gedung berkala, pengecekan APAR dan sistem deteksi kebakaran, kesiapsiagaan bencana (HVA), serta backup listrik/air.',
        'Aktif',
      ],
      capaian: [
        [
          'Inspeksi Kelaikan APAR, Jalur Evakuasi & Utilitas Kritis',
          'Nov 2026',
          100,
          100,
          '%',
          'PJ MFK Puskesmas',
          '12 unit APAR dalam kondisi aktif dan telah dilakukan simulasi code red.',
        ],
      ],
      laporan: [
        'Laporan Simulasi Penanggulangan Bencana/Kebakaran & Inspeksi MFK',
        'Laporan MFK',
        '2026-11-25',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-mfk',
        'PJ MFK Puskesmas',
        'Dokumentasi uji coba genset, pembersihan tandon air, dan simulasi APAR.',
      ],
      dataLink: [
        'Checklist Bulanan Inspeksi Fasilitas, APAR & B3 Non-Medis',
        'Spreadsheet MFK',
        '2026-12-01',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-mfk',
        'Tim MFK',
        'Log pengecekan rutin sistem listrik, air bersih, dan keamanan gedung.',
      ],
    },
    {
      unitId: 'ilp-manajemen-k3',
      general: [
        'DOC-ILP1-10',
        'Program Kesehatan dan Keselamatan Kerja (K3) Pegawai 2026',
        'dr. Ahmad Fauzi',
        '198802102015021001',
        'Tahun 2026',
        'Seluruh Pegawai Klinis & Non-Klinis (52 Orang)',
        'Pemeriksaan kesehatan berkala pegawai, imunisasi nakes, alur penanganan pasca pajanan cairan tubuh/benda tajam, dan ergonomi kerja.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Pemeriksaan Kesehatan Berkala Pegawai Puskesmas',
          'Tahun 2026',
          100,
          96.2,
          '%',
          'Tim K3 Puskesmas',
          '50 dari 52 pegawai telah menjalani pemeriksaan kesehatan tahunan.',
        ],
      ],
      laporan: [
        'Laporan Pelaksanaan K3, Skrining Kesehatan Pegawai & Insiden Kerja',
        'Laporan K3',
        '2026-11-24',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-k3',
        'Tim K3 Puskesmas',
        'Rekap hasil medical check-up pegawai dan sosialisasi PPI/K3.',
      ],
      dataLink: [
        'Register Kesehatan Pegawai, Vaksinasi Nakes & Log Kecelakaan Kerja',
        'Spreadsheet K3',
        '2026-12-02',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-k3',
        'Tim K3',
        'Data status skrining berkala dan pemantauan ergonomi ruang kerja.',
      ],
    },
    {
      unitId: 'ilp-manajemen-audit',
      general: [
        'DOC-ILP1-11',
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
      unitId: 'ilp-manajemen-keselamatan-pasien',
      general: [
        'DOC-ILP1-12',
        'Pedoman 6 Sasaran Keselamatan Pasien (SKP) & Pelaporan IKP 2026',
        'drg. Maya Puspitasari',
        '199001182015032005',
        'Tahun 2026',
        'Loket, Poli Umum, KIA, Gigi, UGD, Farmasi & Lab',
        'Audit identifikasi dua identitas pasien, komunikasi efektif SBAR/TBAK, pengamanan obat LASA/High Alert, serta investigasi Insiden Keselamatan Pasien.',
        'Aktif',
      ],
      capaian: [
        [
          'Kepatuhan Identifikasi Pasien Sebelum Tindakan & Pemberian Obat',
          'Nov 2026',
          100,
          98.5,
          '%',
          'Tim Keselamatan Pasien',
          'Audit silang di loket farmasi, UGD, KIA, dan laboratorium.',
        ],
      ],
      laporan: [
        'Laporan Triwulanan Insiden Keselamatan Pasien (IKP) & Audit SKP',
        'Laporan Keselamatan Pasien',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-skp',
        'Tim Keselamatan Pasien',
        'Rekap laporan nihil insiden berat dan grading insiden KNC/KTC.',
      ],
      dataLink: [
        'Register Pelaporan IKP, Daftar Obat LASA/High Alert & Audit SKP',
        'Spreadsheet SKP',
        '2026-12-04',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-skp',
        'Tim Keselamatan Pasien',
        'Pemantauan bulanan kepatuhan 6 sasaran keselamatan pasien.',
      ],
    },
    {
      unitId: 'ilp-manajemen-keuangan-aset',
      general: [
        'DOC-ILP1-13',
        'Penatausahaan Keuangan BLUD/JKN & Inventaris Aset Daerah (KIB/KIR)',
        'Dian Permatasari, S.E',
        '198611042011012011',
        'TA 2026',
        'Anggaran Operasional, Kapitasi JKN & Aset Tetap',
        'Penyusunan Rencana Bisnis dan Anggaran (RBA), rekonsiliasi kas bulanan, verifikasi bukti SPJ, dan sensus barang inventaris ruangan (KIR).',
        'Aktif',
      ],
      capaian: [
        [
          'Ketepatan Waktu Rekonsiliasi Laporan Keuangan & Aset Bulanan',
          'Nov 2026',
          100,
          100,
          '%',
          'Bendahara & Pengurus Barang',
          'Rekonsiliasi diselesaikan sebelum tanggal 5 setiap bulan.',
        ],
      ],
      laporan: [
        'Laporan Realisasi Keuangan & Berita Acara Sensus Barang Inventaris',
        'Laporan Keuangan & Aset',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-keuangan-aset',
        'Dian Permatasari, S.E',
        'Rekap BKU, realisasi kapitasi JKN, dan mutasi aset tetap.',
      ],
      dataLink: [
        'Buku Kas Umum, RBA & Kartu Inventaris Ruangan (KIR) Puskesmas',
        'Spreadsheet Keuangan & Aset',
        '2026-12-05',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-keuangan-aset',
        'Tim Keuangan & Aset',
        'Daftar aset per ruangan serta matriks realisasi belanja operasional.',
      ],
    },
    {
      unitId: 'ilp-manajemen-sistem-informasi',
      general: [
        'DOC-ILP1-14',
        'Tata Kelola RME, Integrasi SATUSEHAT, P-Care & Keamanan Digital',
        'Rizky Pratama, S.Kom',
        '199305172019031004',
        'Tahun 2026',
        'Seluruh Poli/Unit Layanan RME & Jaringan Puskesmas',
        'Pengawasan uptime Rekam Medis Elektronik (RME), pengiriman data kunjungan ke SATUSEHAT, sinkronisasi P-Care/ASIK, dan backup rutin.',
        'Aktif',
      ],
      capaian: [
        [
          'Tingkat Pengiriman Data RME Terintegrasi ke SATUSEHAT',
          'Nov 2026',
          100,
          98.9,
          '%',
          'Tim IT & SIKDA',
          'Seluruh kunjungan rawat jalan dan UGD terunggah harian ke SATUSEHAT.',
        ],
      ],
      laporan: [
        'Laporan Operasional RME, Integrasi SATUSEHAT & Backup Server 2026',
        'Laporan Sistem Digital',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-sikda',
        'Rizky Pratama, S.Kom',
        'Log pemeliharaan perangkat jaringan, akses pengguna, dan backup data.',
      ],
      dataLink: [
        'Monitoring Dashboard SATUSEHAT, P-Care & Inventaris Perangkat TI',
        'Database Sistem Digital',
        '2026-12-05',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-sikda',
        'Tim Sistem Informasi',
        'Rekapitulasi akun RME petugas dan jadwal pemeliharaan jaringan.',
      ],
    },
    {
      unitId: 'ilp-manajemen-jejaring',
      general: [
        'DOC-ILP1-15',
        'Pembinaan Jaringan Pustu, Posyandu Prima & Jejaring Fasyankes',
        'Eko Prasetyo, S.KM',
        '198407192009021004',
        'Tahun 2026',
        '8 Pustu/Posyandu Prima & 12 Fasyankes Jejaring Wilayah',
        'Koordinasi pelaporan PWS, pembinaan mutu klinik pratama, TPMD, apotek, dan bidan praktik mandiri dalam cakupan wilayah kerja Kebonagung.',
        'Aktif',
      ],
      capaian: [
        [
          'Ketepatan Pelaporan Jaringan Pustu & Jejaring Fasyankes',
          'Nov 2026',
          90,
          91.7,
          '%',
          'Koordinator Jejaring',
          'Pelaporan rutin bulanan kasus PTM, KIA, dan penyakit menular.',
        ],
      ],
      laporan: [
        'Laporan Pertemuan Koordinasi Jejaring Fasyankes & Supervisi Pustu',
        'Laporan Jejaring',
        '2026-11-26',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-jejaring',
        'Eko Prasetyo, S.KM',
        'Notulensi pertemuan jejaring wilayah dan umpan balik pelaporan.',
      ],
      dataLink: [
        'Direktori Pustu, Posyandu Prima & Fasyankes Jejaring Kebonagung',
        'Database Jejaring',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-jejaring',
        'Tim Pembina Jejaring',
        'Kontak penanggung jawab, status izin operasional, dan jadwal supervisi.',
      ],
    },
    {
      unitId: 'ilp-manajemen-pemberdayaan',
      general: [
        'DOC-ILP1-16',
        'Penggerakan Pemberdayaan Masyarakat, Kader & Lintas Sektor 2026',
        'Lestari Handayani, S.Sos',
        '198905142014032006',
        'Tahun 2026',
        '28 Posyandu Siklus Hidup, 140 Kader & 11 Pemerintah Desa',
        'Pelaksanaan SMD/MMD desa, pembinaan kompetensi 25 keterampilan dasar kader Posyandu ILP, dan kemitraan lintas sektor kecamatan.',
        'Aktif',
      ],
      capaian: [
        [
          'Kader Posyandu Terlatih 25 Keterampilan Dasar Layanan Primer',
          'Nov 2026',
          85,
          89.3,
          '%',
          'Tim Promkes & Pemberdayaan',
          '125 dari 140 kader aktif telah mengikuti orientasi keterampilan ILP.',
        ],
      ],
      laporan: [
        'Laporan Pelaksanaan SMD, MMD & Pembinaan Kader Posyandu 2026',
        'Laporan Pemberdayaan',
        '2026-11-27',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-pemberdayaan',
        'Lestari Handayani, S.Sos',
        'Dokumentasi Musyawarah Masyarakat Desa dan evaluasi strata Posyandu.',
      ],
      dataLink: [
        'Master Data Kader Posyandu, UKBM & Kesepakatan Lintas Sektor',
        'Database Pemberdayaan',
        '2026-12-04',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-pemberdayaan',
        'Tim Pemberdayaan',
        'Daftar kader aktif per desa dan jadwal pendampingan Posyandu.',
      ],
    },
    {
      unitId: 'ilp-kia-ibu-hamil',
      general: [
        'DOC-ILP2-01',
        'Kohort Pelayanan Antenatal Terpadu, Persalinan & Nifas 2026',
        'Bdn. Siti Aminah, S.Tr.Keb',
        '198509122011012008',
        'Tahun 2026',
        '412 Ibu Hamil, Bersalin & Ibu Nifas Wilayah Kebonagung',
        'Pemantauan kunjungan antenatal K1–K6, kelas ibu hamil, skrining komplikasi obstetri, persalinan fasyankes, dan kunjungan nifas KF1–KF4.',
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
          'Sweeping sasaran ibu hamil trimester III dilaksanakan bersama bidan desa.',
        ],
      ],
      laporan: [
        'Laporan Kohort Ibu Hamil, Persalinan Fasyankes & Kunjungan Nifas 2026',
        'Laporan KIA',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-kia-ibu-hamil',
        'Bdn. Siti Aminah, S.Tr.Keb',
        'Rekapitulasi kelas ibu hamil, P4K, dan audit maternal perinatal.',
      ],
      dataLink: [
        'Register Kohort Ibu Hamil & PWS KIA Puskesmas Kebonagung',
        'Database KIA',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-kia-ibu-hamil',
        'Tim Bidan Koordinator',
        'Data taksiran persalinan, faktor risiko, dan status buku KIA per desa.',
      ],
    },
    {
      unitId: 'ilp-kia-bayi-balita',
      general: [
        'DOC-ILP2-02',
        'Pemantauan Kesehatan Bayi Baru Lahir, Neonatal & Anak Balita 2026',
        'Bdn. Dewi Ratnasari, A.Md.Keb',
        '198902182014022005',
        'Tahun 2026',
        '398 Bayi Baru Lahir & 1.840 Anak Balita',
        'Pelayanan kunjungan neonatal KN1–KN3, skrining hipotiroid kongenital (SHK), tata laksana MTBS/MTBM, dan pemantauan tumbuh kembang balita.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Kunjungan Neonatal Lengkap (KN Lengkap)',
          'Nov 2026',
          95,
          94.2,
          '%',
          'PJ Program Bayi & Balita',
          'Pemantauan bayi berat badan lahir rendah (BBLR) rutin setiap minggu.',
        ],
      ],
      laporan: [
        'Laporan Pelayanan Kesehatan Neonatal, MTBS & Pemantauan Balita 2026',
        'Laporan Bayi & Balita',
        '2026-11-29',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-kia-bayi-balita',
        'Bdn. Dewi Ratnasari',
        'Dokumentasi kunjungan rumah neonatal dan evaluasi MTBS balita sakit.',
      ],
      dataLink: [
        'Kohort Elektronik Bayi & Anak Balita Wilayah Kebonagung',
        'Database Kohort Anak',
        '2026-12-02',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-kia-bayi-balita',
        'Tim KIA Anak',
        'Register skrining SHK, pemantauan perkembangan, dan kunjungan Posyandu.',
      ],
    },
    {
      unitId: 'ilp-kia-penyakit-menular',
      general: [
        'DOC-ILP2-03',
        'Pengendalian Penyakit Menular pada Ibu, Bayi, Balita & Remaja',
        'dr. Nugroho Adi Saputra',
        '198811042015021002',
        'Tahun 2026',
        'Ibu Hamil (Triple Eliminasi) & Kasus Infeksi Anak',
        'Skrining HIV, Sifilis, dan Hepatitis B pada seluruh ibu hamil, tata laksana pneumonia/diare balita, serta investigasi kontak TB anak.',
        'Aktif',
      ],
      capaian: [
        [
          'Skrining Triple Eliminasi (HIV, Sifilis, Hep B) Ibu Hamil',
          'Nov 2026',
          100,
          96.8,
          '%',
          'Tim KIA & P2P',
          'Pemeriksaan lab terpadu saat kunjungan K1 di puskesmas dan Pustu.',
        ],
      ],
      laporan: [
        'Laporan Triple Eliminasi Ibu Hamil & Tata Laksana ISPA/Diare Balita',
        'Laporan Penyakit Menular',
        '2026-11-28',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-kia-pm',
        'dr. Nugroho Adi Saputra',
        'Rekap penemuan kasus, rujukan pengobatan, dan edukasi pencegahan penularan.',
      ],
      dataLink: [
        'Register Triple Eliminasi KIA & Surveilans Infeksi Anak',
        'Database P2P KIA',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-kia-pm',
        'Tim Surveilans KIA',
        'Pemantauan hasil lab ibu hamil dan follow-up bayi dari ibu reaktif.',
      ],
    },
    {
      unitId: 'ilp-kia-imunisasi',
      general: [
        'DOC-ILP2-04',
        'Rencana Operasional Imunisasi Rutin, Baduta & BIAS 2026',
        'Ns. Rina Wahyuni, S.Kep',
        '199006252014032004',
        'Tahun 2026',
        '395 Sasaran Bayi, 380 Baduta & 24 SD/MI (BIAS)',
        'Pelayanan imunisasi dasar lengkap (IDL), imunisasi baduta, pelaksanaan BIAS DT/Td/HPV/MR, pencatatan ASIK, dan pemantauan rantai dingin vaksin.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Imunisasi Dasar Lengkap (IDL) Bayi',
          'Nov 2026',
          95,
          93.8,
          '%',
          'Koordinator Imunisasi',
          'Kegiatan sweeping DOFU dilaksanakan di 2 desa dengan cakupan terendah.',
        ],
      ],
      laporan: [
        'Laporan Cakupan Imunisasi Rutin, BIAS & Pemantauan KIPI 2026',
        'Laporan Imunisasi',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-kia-imunisasi',
        'Ns. Rina Wahyuni, S.Kep',
        'Rekapitulasi imunisasi per desa, log suhu kulkas vaksin, dan laporan KIPI.',
      ],
      dataLink: [
        'Rekapitulasi Aplikasi ASIK Imunisasi & Stok Vaksin Puskesmas',
        'Dataset ASIK Imunisasi',
        '2026-12-04',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-kia-imunisasi',
        'Tim Imunisasi',
        'Daftar sasaran bayi/baduta yang belum lengkap imunisasinya per Posyandu.',
      ],
    },
    {
      unitId: 'ilp-kia-gizi',
      general: [
        'DOC-ILP2-05',
        'Program Perbaikan Gizi Ibu Hamil, Bayi, Balita & Remaja 2026',
        'Diah Ayu Permatasari, S.Gz',
        '199203112018012003',
        'Tahun 2026',
        '1.840 Balita, Ibu Hamil KEK & Remaja Putri',
        'Penimbangan serentak & validasi e-PPGBM, intervensi PMT pangan lokal balita stunting/gizi kurang & bumil KEK, distribusi Vitamin A dan TTD.',
        'Aktif',
      ],
      capaian: [
        [
          'Prevalensi Balita Ditimbang Naik Berat Badannya (N/D)',
          'Nov 2026',
          85,
          86.4,
          '%',
          'Nutrisionis Puskesmas',
          'Pendampingan PMT lokal berbasis kader berlangsung selama 90 hari.',
        ],
      ],
      laporan: [
        'Laporan Surveilans Gizi e-PPGBM, PMT Lokal & Audit Stunting 2026',
        'Laporan Gizi',
        '2026-11-28',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-kia-gizi',
        'Diah Ayu Permatasari, S.Gz',
        'Evaluasi kenaikan berat badan peserta PMT lokal dan cakupan ASI eksklusif.',
      ],
      dataLink: [
        'Master Data e-PPGBM, Status Gizi Balita & Bumil KEK Kebonagung',
        'Database e-PPGBM',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-kia-gizi',
        'Tim Gizi Puskesmas',
        'Rekapitulasi SKDN Posyandu, balita BGM/2T, dan distribusi kapsul Vitamin A.',
      ],
    },
    {
      unitId: 'ilp-kia-prasekolah',
      general: [
        'DOC-ILP2-06',
        'Pelayanan Kesehatan & SDIDTK Anak Pra Sekolah (TK/PAUD/RA) 2026',
        'Bdn. Nurul Hidayah, A.Md.Keb',
        '199012082015032005',
        'Tahun 2026',
        '32 Lembaga TK/PAUD/RA Wilayah Puskesmas Kebonagung',
        'Deteksi dini penyimpangan pertumbuhan, perkembangan (KPSP), daya lihat, daya dengar, serta pemeriksaan kesehatan gigi dan perilaku anak pra sekolah.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Pelayanan Kesehatan Anak Pra Sekolah (SDIDTK)',
          'Nov 2026',
          90,
          91.2,
          '%',
          'Tim SDIDTK & KIA',
          'Seluruh TK dan PAUD binaan telah dikunjungi untuk skrining semester II.',
        ],
      ],
      laporan: [
        'Laporan Hasil SDIDTK & Pemeriksaan Kesehatan Anak TK/PAUD 2026',
        'Laporan Pra Sekolah',
        '2026-11-26',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-kia-prasekolah',
        'Bdn. Nurul Hidayah',
        'Rekap hasil KPSP, rujukan tumbuh kembang, dan penyuluhan gizi anak PAUD.',
      ],
      dataLink: [
        'Direktori TK/PAUD/RA & Register Skrining SDIDTK Kebonagung',
        'Database SDIDTK',
        '2026-12-01',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-kia-prasekolah',
        'Tim KIA Pra Sekolah',
        'Jadwal kunjungan pembinaan TK/PAUD dan hasil pemantauan perkembangan.',
      ],
    },
    {
      unitId: 'ilp-kia-usia-sekolah',
      general: [
        'DOC-ILP2-07',
        'Program Penjaringan Kesehatan & UKS/UKGS Anak Usia Sekolah 2026',
        'drg. Fitriani Kusuma',
        '198709192014022003',
        'Tahun 2026',
        '24 SD/MI & 6 SMP/MTs Wilayah Kerja Kebonagung',
        'Penjaringan kesehatan peserta didik kelas 1, 7, dan 10, pemeriksaan berkala UKS/UKGS, sikat gigi massal, dan pembinaan kader Dokter Kecil.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Penjaringan Kesehatan Peserta Didik Kelas 1 SD/MI',
          'Tahun 2026',
          100,
          98.5,
          '%',
          'Tim UKS & UKGS',
          'Penjaringan selesai pada 24 SD/MI; tindak lanjut rujukan poli gigi berjalan.',
        ],
      ],
      laporan: [
        'Laporan Penjaringan Kesehatan Sekolah, UKS/UKGS & Dokter Kecil 2026',
        'Laporan UKS',
        '2026-11-25',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-kia-usia-sekolah',
        'drg. Fitriani Kusuma',
        'Hasil pemeriksaan status gizi, kesehatan gigi, visus mata, dan kebersihan diri.',
      ],
      dataLink: [
        'Rekapitulasi Skrining UKS/UKGS & Profil Kesehatan Sekolah 2026',
        'Database UKS',
        '2026-12-02',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-kia-usia-sekolah',
        'Tim Pembina UKS',
        'Data hasil pemeriksaan berkala per sekolah dan daftar rujukan puskesmas.',
      ],
    },
    {
      unitId: 'ilp-kia-remaja',
      general: [
        'DOC-ILP2-08',
        'Pelayanan Kesehatan Peduli Remaja (PKPR) & Posyandu Remaja 2026',
        'Bdn. Kurniawati, S.Tr.Keb',
        '199107162016032004',
        'Tahun 2026',
        '11 Posyandu Remaja Desa & Siswi SMP/SMA Wilayah Kebonagung',
        'Layanan konseling PKPR, skrining hemoglobin & distribusi Tablet Tambah Darah (TTD) remaja putri, edukasi kesehatan reproduksi, dan pencegahan NAPZA.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Remaja Putri Mengonsumsi TTD Sesuai Standar',
          'Nov 2026',
          80,
          83.6,
          '%',
          'Koordinator PKPR & Gizi',
          'Aksi Bergizi serentak dilaksanakan rutin setiap hari Jumat di SMP/SMA.',
        ],
      ],
      laporan: [
        'Laporan Kegiatan PKPR, Posyandu Remaja & Aksi Bergizi Sekolah 2026',
        'Laporan Remaja',
        '2026-11-27',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-kia-remaja',
        'Bdn. Kurniawati, S.Tr.Keb',
        'Dokumentasi konseling sebaya, pemeriksaan Hb remaja putri, dan edukasi kespro.',
      ],
      dataLink: [
        'Register Posyandu Remaja, Konseling PKPR & Kepatuhan TTD Rematri',
        'Database PKPR',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-kia-remaja',
        'Tim PKPR Kebonagung',
        'Rekapitulasi kunjungan remaja, hasil skrining anemia, dan jadwal Posyandu Remaja.',
      ],
    },
    {
      unitId: 'ilp-dewasa-keswa',
      general: [
        'DOC-ILP3-01',
        'Program Skrining & Pelayanan Kesehatan Jiwa Usia Dewasa 2026',
        'Ns. Hendra Wijaya, S.Kep',
        '198803222014021003',
        'Tahun 2026',
        'Penduduk Usia 18–59 Tahun Wilayah Kerja Kebonagung',
        'Pelaksanaan skrining kesehatan jiwa mandiri/SRQ-20 di Puskesmas, Posbindu, dan tempat kerja, serta pendampingan kepatuhan minum obat ODGJ.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Skrining Kesehatan Jiwa Usia Produktif',
          'Nov 2026',
          80,
          78.4,
          '%',
          'PJ Kesehatan Jiwa',
          'Skrining SRQ-20 diintegrasikan dengan kunjungan poli umum dan Posbindu.',
        ],
      ],
      laporan: [
        'Laporan Pelayanan Kesehatan Jiwa & Pemantauan ODGJ Usia Dewasa 2026',
        'Laporan Keswa Dewasa',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-dewasa-keswa',
        'Ns. Hendra Wijaya, S.Kep',
        'Rekapitulasi hasil skrining SRQ-20, konseling psikososial, dan kunjungan rumah.',
      ],
      dataLink: [
        'Register Kesehatan Jiwa Dewasa & Pemantauan ODGJ Kebonagung',
        'Database Keswa',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-dewasa-keswa',
        'Tim Kesehatan Jiwa',
        'Data sasaran skrining jiwa usia produktif dan jadwal kontrol pasien.',
      ],
    },
    {
      unitId: 'ilp-dewasa-penyakit-menular',
      general: [
        'DOC-ILP3-02',
        'Pengendalian Penyakit Menular Usia Produktif & Dewasa 2026',
        'Arif Budiman, S.KM',
        '198706102012121002',
        'Tahun 2026',
        'Kelompok Usia Dewasa & Populasi Risiko Tinggi',
        'Penemuan kasus & pendampingan pengobatan TB paru, skrining HIV/IMS sukarela (VCT), hepatitis B/C, serta edukasi pencegahan penularan.',
        'Aktif',
      ],
      capaian: [
        [
          'Skrining Terduga TB & HIV pada Kelompok Usia Dewasa',
          'Nov 2026',
          90,
          87.5,
          '%',
          'Tim P2PM Kluster 3',
          'Investigasi kontak serumah dan skrining pekerja di wilayah binaan.',
        ],
      ],
      laporan: [
        'Laporan Penemuan Kasus & Pengobatan Penyakit Menular Dewasa 2026',
        'Laporan PM Dewasa',
        '2026-11-29',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-dewasa-pm',
        'Arif Budiman, S.KM',
        'Rekap kasus TB sensitif/resisten obat, hasil layanan VCT, dan follow-up PMO.',
      ],
      dataLink: [
        'Register SITB, SIHA & Surveilans Penyakit Menular Dewasa',
        'Database P2PM Dewasa',
        '2026-12-02',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-dewasa-pm',
        'Tim P2PM Puskesmas',
        'Data kohort pengobatan TB dewasa dan pencatatan rujukan kasus.',
      ],
    },
    {
      unitId: 'ilp-dewasa-ptm',
      general: [
        'DOC-ILP3-03',
        'Pengendalian Penyakit Tidak Menular (PTM) & Prolanis Dewasa 2026',
        'dr. Yoga Pratama',
        '198605172012121004',
        'Tahun 2026',
        '14.250 Penduduk Usia Produktif Wilayah Kebonagung',
        'Skrining hipertensi, diabetes melitus, obesitas, gangguan penglihatan/pendengaran, pemeriksaan IVA/SADANIS, dan pengendalian faktor risiko PTM.',
        'Aktif',
      ],
      capaian: [
        [
          'Pelayanan Kesehatan Penderita Hipertensi Sesuai Standar (SPM)',
          'Nov 2026',
          100,
          84.6,
          '%',
          'PJ Program PTM',
          'Pemantauan tekanan darah rutin dan kepatuhan minum obat tiap bulan.',
        ],
      ],
      laporan: [
        'Laporan Skrining PTM, Posbindu & Kepatuhan Prolanis Dewasa 2026',
        'Laporan PTM',
        '2026-11-28',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-dewasa-ptm',
        'dr. Yoga Pratama',
        'Evaluasi pengendalian tekanan darah dan gula darah puasa peserta Prolanis.',
      ],
      dataLink: [
        'Rekapitulasi Aplikasi ASIK PTM & Register Hipertensi/DM Dewasa',
        'Dataset ASIK PTM',
        '2026-12-04',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-dewasa-ptm',
        'Tim PTM Kebonagung',
        'Master data peserta Posbindu PTM dan pasien PTM terkendali per desa.',
      ],
    },
    {
      unitId: 'ilp-dewasa-pkg',
      general: [
        'DOC-ILP3-04',
        'Layanan Pemeriksaan Kesehatan Gratis (PKG) Usia Dewasa 2026',
        'Ns. Maya Puspita, S.Kep',
        '199004092015032006',
        'Tahun 2026',
        'Penduduk Dewasa (18–59 Tahun) Peserta PKG Kebonagung',
        'Penyelenggaraan paket Pemeriksaan Kesehatan Gratis (PKG) ulang tahun, pemeriksaan fisik/laboratorium dasar, dan integrasi pelaporan SATUSEHAT.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Kunjungan Pemeriksaan Kesehatan Gratis (PKG) Dewasa',
          'Nov 2026',
          80,
          81.2,
          '%',
          'Koordinator PKG Dewasa',
          'Layanan loket cepat PKG buka setiap hari kerja pukul 07.30–11.30 WIB.',
        ],
      ],
      laporan: [
        'Laporan Pelaksanaan Pemeriksaan Kesehatan Gratis (PKG) Usia Dewasa 2026',
        'Laporan PKG Dewasa',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-dewasa-pkg',
        'Ns. Maya Puspita, S.Kep',
        'Rekap jumlah pendaftar SATUSEHAT Mobile dan tindak lanjut temuan klinis.',
      ],
      dataLink: [
        'Register Harian Layanan PKG Dewasa & Tindak Lanjut Rujukan',
        'Database PKG Dewasa',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-dewasa-pkg',
        'Tim Layanan PKG',
        'Rekapitulasi pemeriksaan laboratorium, profil lipid, dan status gizi dewasa.',
      ],
    },
    {
      unitId: 'ilp-dewasa-kespro',
      general: [
        'DOC-ILP3-05',
        'Pelayanan Kesehatan Reproduksi, Catin & Keluarga Berencana 2026',
        'Bdn. Sri Wahyuningsih, S.Tr.Keb',
        '198702142011012011',
        'Tahun 2026',
        'Pasangan Usia Subur (PUS) & Calon Pengantin Wilayah Kerja',
        'Skrining kesehatan & konseling calon pengantin (kespro catin), pelayanan KB aktif & MKJP, serta penanganan keluhan kesehatan reproduksi dewasa.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Pelayanan Kesehatan Calon Pengantin (Catin) Terpadu',
          'Nov 2026',
          95,
          93.5,
          '%',
          'PJ Kespro & KB',
          'Koordinasi aktif dengan KUA Kecamatan Kebonagung untuk pemeriksaan pra-nikah.',
        ],
      ],
      laporan: [
        'Laporan Pelayanan Kespro Catin, Akseptor KB & MKJP Tahun 2026',
        'Laporan Kespro',
        '2026-11-27',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-dewasa-kespro',
        'Bdn. Sri Wahyuningsih',
        'Rekapitulasi peserta KB baru/aktif, konseling layak hamil, dan skrining catin.',
      ],
      dataLink: [
        'Register Pelayanan Kespro Catin & Akseptor KB Kebonagung',
        'Database Kespro & KB',
        '2026-12-02',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-dewasa-kespro',
        'Tim Kespro KIA-KB',
        'Data cakupan metode kontrasepsi jangka panjang dan jadwal safari KB.',
      ],
    },
    {
      unitId: 'ilp-lansia-keswa',
      general: [
        'DOC-ILP3-06',
        'Skrining Kesehatan Jiwa & Kognitif Lanjut Usia 2026',
        'Ns. Bambang Hermawan, S.Kep',
        '198608112012121001',
        'Tahun 2026',
        '3.120 Penduduk Lanjut Usia (≥60 Tahun) Wilayah Kebonagung',
        'Deteksi dini depresi lansia menggunakan Geriatric Depression Scale (GDS), skrining demensia/kognitif (Mini-Cog/MMSE), dan konseling keluarga.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Skrining Kesehatan Jiwa & Kognitif Lanjut Usia',
          'Nov 2026',
          85,
          82.7,
          '%',
          'Tim Keswa & Lansia',
          'Skrining dilakukan serentak pada kegiatan Posyandu Lansia di 11 desa.',
        ],
      ],
      laporan: [
        'Laporan Skrining GDS, Demensia & Pendampingan Keswa Lansia 2026',
        'Laporan Keswa Lansia',
        '2026-11-29',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-lansia-keswa',
        'Ns. Bambang Hermawan',
        'Evaluasi tindak lanjut lansia dengan gejala depresi atau gangguan memori.',
      ],
      dataLink: [
        'Register Skrining GDS & Pemantauan Kognitif Lanjut Usia',
        'Database Keswa Lansia',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-lansia-keswa',
        'Tim Geriatri & Keswa',
        'Rekapitulasi skor GDS/Mini-Cog per desa dan jadwal kunjungan homecare.',
      ],
    },
    {
      unitId: 'ilp-lansia-pkg',
      general: [
        'DOC-ILP3-07',
        'Layanan Pemeriksaan Kesehatan Gratis (PKG) Lanjut Usia 2026',
        'Ns. Tri Wahyuni, S.Kep',
        '198910052014022007',
        'Tahun 2026',
        'Penduduk Lanjut Usia (≥60 Tahun) Peserta PKG Kebonagung',
        'Pelayanan paket Pemeriksaan Kesehatan Gratis (PKG) lansia mencakup skrining geriatri P3G, laboratorium darah, fungsi penglihatan/pendengaran, dan EKG.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Pemeriksaan Kesehatan Gratis (PKG) Lanjut Usia',
          'Nov 2026',
          85,
          84.9,
          '%',
          'Koordinator PKG Lansia',
          'Prioritas antrean ramah lansia disediakan di ruang pelayanan Kluster 3.',
        ],
      ],
      laporan: [
        'Laporan Pelaksanaan Pemeriksaan Kesehatan Gratis (PKG) Lansia 2026',
        'Laporan PKG Lansia',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-lansia-pkg',
        'Ns. Tri Wahyuni, S.Kep',
        'Rekap temuan penyakit kronis baru dan rujukan lanjutan ke poli geriatri.',
      ],
      dataLink: [
        'Register Layanan PKG Lanjut Usia & Rekapitulasi SATUSEHAT',
        'Database PKG Lansia',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-lansia-pkg',
        'Tim PKG Lansia',
        'Data hasil pemeriksaan laboratorium, kemandirian, dan skrining jatuh lansia.',
      ],
    },
    {
      unitId: 'ilp-lansia-layanan',
      general: [
        'DOC-ILP3-08',
        'Pelayanan Kesehatan Santun Lansia, Posyandu Lansia & Homecare 2026',
        'Ns. Hendra Wijaya, S.Kep',
        '198803222014021003',
        'Tahun 2026',
        '3.120 Lansia & 11 Posyandu Lansia Wilayah Kebonagung',
        'Pengkajian Paripurna Pasien Geriatri (P3G), penilaian tingkat kemandirian (ADL/IADL), senam lansia, serta perawatan jangka panjang/homecare lansia risti.',
        'Aktif',
      ],
      capaian: [
        [
          'Pelayanan Kesehatan Lanjut Usia Sesuai Standar SPM',
          'Nov 2026',
          90,
          88.2,
          '%',
          'PJ Program Lansia',
          'Kunjungan homecare lansia dengan ketergantungan total berjalan rutin.',
        ],
      ],
      laporan: [
        'Laporan Pelayanan Santun Lansia, Posyandu Lansia & Homecare 2026',
        'Laporan Lansia',
        '2026-11-28',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-lansia-layanan',
        'Ns. Hendra Wijaya, S.Kep',
        'Dokumentasi kunjungan rumah lansia risiko tinggi dan evaluasi kader lansia.',
      ],
      dataLink: [
        'Kohort Lanjut Usia, Tingkat Kemandirian (ADL) & Jadwal Homecare',
        'Database Lansia',
        '2026-12-02',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-lansia-layanan',
        'Tim Program Lansia',
        'Pemetaan lansia mandiri, ketergantungan ringan, dan ketergantungan berat.',
      ],
    },
    {
      unitId: 'ilp-pm-klb',
      general: [
        'DOC-ILP4-01',
        'Sistem Kewaspadaan Dini & Respon (SKDR) serta Penanggulangan KLB 2026',
        'Arif Budiman, S.KM',
        '198706102012121002',
        'Tahun 2026',
        '11 Desa Wilayah Kerja Puskesmas Kebonagung',
        'Pelaporan mingguan SKDR penyakit potensial KLB, verifikasi alert <24 jam, penyelidikan epidemiologi, dan aktivasi Tim Gerak Cepat (TGC).',
        'Aktif',
      ],
      capaian: [
        [
          'Ketepatan & Kelengkapan Laporan Mingguan SKDR',
          'Minggu 48 · 2026',
          100,
          100,
          '%',
          'Tim Surveilans KLB',
          'Laporan SKDR dikirim tepat waktu setiap Senin sebelum pukul 12.00 WIB.',
        ],
      ],
      laporan: [
        'Laporan Penyelidikan Epidemiologi & Respon Sinyal SKDR 2026',
        'Laporan SKDR & KLB',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-pm-klb',
        'Arif Budiman, S.KM',
        'Berita acara PE, hasil pengambilan spesimen, dan tindak lanjut TGC KLB.',
      ],
      dataLink: [
        'Log Mingguan SKDR (W1–W52) & Peta Kewaspadaan Dini KLB Kebonagung',
        'Database SKDR',
        '2026-12-04',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-pm-klb',
        'Tim Surveilans Epidemiologi',
        'Tren mingguan 24 sindrom penyakit potensial wabah/KLB per desa.',
      ],
    },
    {
      unitId: 'ilp-pm-penyakit-menular',
      general: [
        'DOC-ILP4-02',
        'Surveilans & Respons Pengendalian Penyakit Menular Wilayah 2026',
        'dr. Nugroho Adi Saputra',
        '198811042015021002',
        'Tahun 2026',
        'Kasus Penyakit Menular (DBD, TB, HIV, PD3I & Zoonosis)',
        'Pelacakan kasus & investigasi kontak erat TB, pemantauan jentik berkala (PJB) & fogging fokus DBD, serta surveilans aktif AFP/campak-rubella.',
        'Aktif',
      ],
      capaian: [
        [
          'Angka Bebas Jentik (ABJ) Desa Binaan Puskesmas',
          'Nov 2026',
          95,
          93.4,
          '%',
          'PJ Program DBD & Surveilans',
          'Gerakan PSN 3M Plus bersama jumantik desa ditingkatkan menjelang musim hujan.',
        ],
      ],
      laporan: [
        'Laporan Surveilans DBD, TB, HIV & PD3I Puskesmas Kebonagung 2026',
        'Laporan P2PM',
        '2026-11-29',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-pm-penyakit-menular',
        'dr. Nugroho Adi Saputra',
        'Rekapitulasi penyelidikan epidemiologi DBD dan evaluasi pelacakan kontak TB.',
      ],
      dataLink: [
        'Register Surveilans Penyakit Menular & Peta Sebaran Kasus per Desa',
        'Database P2PM Wilayah',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-pm-penyakit-menular',
        'Tim Surveilans PM',
        'Sinkronisasi data SITB, SIHA, dan pelaporan kasus DBD/leptospirosis.',
      ],
    },
    {
      unitId: 'ilp-pm-kesling-respons',
      general: [
        'DOC-ILP4-03',
        'Inspeksi Kesehatan Lingkungan, Kualitas Air & STBM 2026',
        'Rizky Ramadhan, S.KL',
        '199103272015031002',
        'Tahun 2026',
        'Sarana Air Minum, TPP/TFU & 11 Desa STBM Kebonagung',
        'Inspeksi Kesehatan Lingkungan (IKL) depot air minum, tempat pengelolaan pangan (TPP), klinik sanitasi, serta verifikasi 5 pilar STBM.',
        'Aktif',
      ],
      capaian: [
        [
          'Sarana Air Minum & TPP Memenuhi Syarat Kesehatan Lingkungan',
          'Nov 2026',
          85,
          86.5,
          '%',
          'Sanitarian Puskesmas',
          'Uji sampel kualitas air minum dan pengawasan limbah medis B3 berjalan rutin.',
        ],
      ],
      laporan: [
        'Laporan Inspeksi Kesehatan Lingkungan (IKL) & E-Monev STBM 2026',
        'Laporan Kesling',
        '2026-11-28',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-pm-kesling',
        'Rizky Ramadhan, S.KL',
        'Hasil uji laboratorium kualitas air, sertifikat laik higiene TPP, dan klinik sanitasi.',
      ],
      dataLink: [
        'Master Data IKL Sarana Air Minum, TPP/TFU & Capaian 5 Pilar STBM',
        'Database Kesling',
        '2026-12-04',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-pm-kesling',
        'Tim Kesling Kebonagung',
        'Daftar depot air minum, rumah makan/kantin sekolah, dan log limbah B3.',
      ],
    },
    {
      unitId: 'ilp-lintas-gigi',
      general: [
        'DOC-ILP5-01',
        'Pedoman Pelayanan Poli Kesehatan Gigi dan Mulut Terpadu 2026',
        'drg. Maya Puspitasari',
        '199001182015032005',
        'Tahun 2026',
        'Pasien Poli Gigi, Ibu Hamil, Anak Sekolah & Lansia',
        'Layanan pemeriksaan gigi terintegrasi lintas kluster (ibu hamil K1, penjaringan UKGS, lansia), pencabutan, penambalan, dan sterilisasi instrumen.',
        'Aktif',
      ],
      capaian: [
        [
          'Rasio Penambalan Terhadap Pencabutan Gigi Tetap',
          'Nov 2026',
          100,
          96.0,
          '%',
          'drg. Maya Puspitasari',
          'Peningkatan layanan tumpatan preventif dan edukasi perawatan gigi.',
        ],
      ],
      laporan: [
        'Laporan Pelayanan Poli Gigi, UKGS & Sterilisasi Alat Gigi 2026',
        'Laporan Poli Gigi',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-lintas-gigi',
        'drg. Maya Puspitasari',
        'Rekapitulasi kunjungan pasien poli gigi dan kepatuhan sterilisasi autoclave.',
      ],
      dataLink: [
        'Register Kunjungan Poli Gigi & Pemakaian Bahan Habis Pakai Gigi',
        'Database Poli Gigi',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-lintas-gigi',
        'Tim Kesehatan Gigi',
        'Data tindakan medis gigi dan rujukan pemeriksaan gigi ibu hamil.',
      ],
    },
    {
      unitId: 'ilp-lintas-ugd',
      general: [
        'DOC-ILP5-02',
        'Standar Pelayanan Kegawatdaruratan 24 Jam & Rujukan SPGDT 2026',
        'dr. Yoga Pratama',
        '198605172012121004',
        'Tahun 2026',
        'Seluruh Pasien Gawat Darurat & Kasus Kecelakaan/Rujukan',
        'Pelayanan triase cepat ≤5 menit, tindakan stabilisasi kegawatdaruratan, kesiapan troli emergensi, serta koordinasi rujukan SISRUTE & ambulans 24 jam.',
        'Aktif',
      ],
      capaian: [
        [
          'Waktu Tanggap Pelayanan Gawat Darurat (<= 5 Menit)',
          'Nov 2026',
          100,
          98.6,
          '%',
          'PJ UGD 24 Jam',
          'Audit triase bulanan menunjukkan kepatuhan waktu tanggap yang sangat baik.',
        ],
      ],
      laporan: [
        'Laporan Mutu Pelayanan UGD 24 Jam, Triase & Rujukan SPGDT 2026',
        'Laporan UGD',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-lintas-ugd',
        'dr. Yoga Pratama',
        'Evaluasi kasus gawat darurat terbanyak, kesiapan ambulans, dan log troli emergensi.',
      ],
      dataLink: [
        'Register Pasien UGD 24 Jam, Kasus Rujukan & Checklist Ambulans',
        'Database UGD',
        '2026-12-05',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-lintas-ugd',
        'Tim UGD Kebonagung',
        'Rekapitulasi triase hijau/kuning/merah dan waktu respons rujukan.',
      ],
    },
    {
      unitId: 'ilp-lintas-farmasi',
      general: [
        'DOC-ILP5-03',
        'Pedoman Pelayanan Kefarmasian Klinik & Penggunaan Obat Rasional 2026',
        'Apt. Rina Lestari, S.Farm',
        '199105082016032006',
        'Tahun 2026',
        'Resep Rawat Jalan, UGD, Rawat Inap & 8 Pustu',
        'Pelayanan resep racikan/non-racikan, Pemberian Informasi Obat (PIO), pemantauan penggunaan antibiotik rasional (POR), dan pengelolaan LPLPO obat.',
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
          'Waktu tunggu resep non-racikan rata-rata <10 menit.',
        ],
      ],
      laporan: [
        'Laporan Pelayanan Kefarmasian, PIO & Evaluasi POR Bulanan 2026',
        'Laporan Farmasi',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-lintas-farmasi',
        'Apt. Rina Lestari, S.Farm',
        'Monitoring indikator peresepan ISPA non-pneumonia, diare non-spesifik, dan stok.',
      ],
      dataLink: [
        'Rekapitulasi LPLPO Bulanan, Kartu Stok & Waktu Tunggu Resep',
        'Database Kefarmasian',
        '2026-12-05',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-lintas-farmasi',
        'Instalasi Farmasi',
        'Pemantauan suhu gudang obat, tanggal kedaluwarsa, dan distribusi obat Pustu.',
      ],
    },
    {
      unitId: 'ilp-lintas-lab',
      general: [
        'DOC-ILP5-04',
        'Pelayanan Laboratorium Klinis & Kesehatan Masyarakat (KesMas) 2026',
        'Bagus Setiawan, A.Md.AK',
        '199208152017041002',
        'Tahun 2026',
        'Sampel Klinis Pasien Kluster 2–5 & Sampel Lingkungan KesMas',
        'Pemeriksaan darah lengkap, kimia klinik, urinalisis, pemeriksaan BTA/TCM TB, skrining triple eliminasi, serta uji kualitas air bersih & makanan.',
        'Aktif',
      ],
      capaian: [
        [
          'Ketepatan Waktu Penyerahan Hasil Pemeriksaan Laboratorium',
          'Nov 2026',
          100,
          97.8,
          '%',
          'PJ Laboratorium KesMas',
          'Pemantapan Mutu Internal (PMI) harian alat hematologi & fotometer berjalan rutin.',
        ],
      ],
      laporan: [
        'Laporan Mutu Laboratorium, PMI/PME & Uji Sampel KesMas 2026',
        'Laporan Laboratorium',
        '2026-11-29',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-lintas-lab',
        'Bagus Setiawan, A.Md.AK',
        'Rekap jumlah pemeriksaan klinis per kluster dan hasil pemantapan mutu eksternal.',
      ],
      dataLink: [
        'Register Pemeriksaan Laboratorium Klinis & Log Kalibrasi Reagen',
        'Database Laboratorium',
        '2026-12-04',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-lintas-lab',
        'Tim Lab KesMas',
        'Pemantauan stok reagen, suhu kulkas reagen, dan hasil pemeriksaan kritis.',
      ],
    },
    {
      unitId: 'ilp-lintas-ranap',
      general: [
        'DOC-ILP5-05',
        'Standar Asuhan Keperawatan & Pelayanan Rawat Inap / PONED 2026',
        'Ns. Wahyu Hidayat, S.Kep',
        '198712032013021003',
        'Tahun 2026',
        '12 Tempat Tidur Rawat Inap Umum & Ruang Bersalin PONED 24 Jam',
        'Pelayanan observasi & perawatan pasien rawat inap tingkat pertama, pertolongan persalinan 24 jam, pemantauan BOR/ALOS/TOI, dan asuhan gizi pasien.',
        'Aktif',
      ],
      capaian: [
        [
          'Kelengkapan Pengisian Asuhan Keperawatan & Resume Medis Ranap',
          'Nov 2026',
          100,
          96.2,
          '%',
          'Kepala Ruang Rawat Inap',
          'Audit rekam medis rawat inap dilaksanakan rutin setiap akhir bulan.',
        ],
      ],
      laporan: [
        'Laporan Indikator Pelayanan Rawat Inap (BOR, ALOS, TOI) & PONED 2026',
        'Laporan Rawat Inap',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-lintas-ranap',
        'Ns. Wahyu Hidayat, S.Kep',
        'Rekap jumlah pasien masuk/keluar, pasien bersalin, dan jadwal jaga 3 shift.',
      ],
      dataLink: [
        'Sensus Harian Rawat Inap, Kapasitas Tempat Tidur & Register PONED',
        'Database Rawat Inap',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-lintas-ranap',
        'Tim Rawat Inap',
        'Pemantauan ketersediaan tempat tidur harian dan menu diit pasien ranap.',
      ],
    },
    {
      unitId: 'ilp-lintas-krisis',
      general: [
        'DOC-ILP5-06',
        'Rencana Kontinjensi & Penanggulangan Krisis Kesehatan Bencana 2026',
        'Arif Budiman, S.KM',
        '198706102012121002',
        'Tahun 2026',
        '11 Desa Rawan Banjir/Longsor & Tim Reaksi Cepat (TRC)',
        'Pemetaan risiko bencana wilayah kerja, kesiapsiagaan Tim Reaksi Cepat (TRC) krisis kesehatan, stok logistik medis darurat, dan koordinasi BPBD.',
        'Aktif',
      ],
      capaian: [
        [
          'Kesiapsiagaan Logistik & Tim Reaksi Cepat (TRC) Krisis Kesehatan',
          'Tahun 2026',
          100,
          95.0,
          '%',
          'Koordinator Kluster Krisis',
          'Simulasi tanggap darurat bencana banjir dilaksanakan bersama perangkat desa.',
        ],
      ],
      laporan: [
        'Laporan Kesiapsiagaan Bencana, Simulasi TRC & Respon Krisis 2026',
        'Laporan Krisis Kesehatan',
        '2026-11-26',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-lintas-krisis',
        'Arif Budiman, S.KM',
        'Dokumentasi pelatihan penanganan gawat darurat bencana dan posko kesehatan.',
      ],
      dataLink: [
        'Peta Risiko Bencana, Daftar Anggota TRC & Stok Logistik Darurat',
        'Database Krisis Kesehatan',
        '2026-12-01',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-lintas-krisis',
        'Tim TRC Puskesmas',
        'Kontak darurat lintas sektor kecamatan, BPBD, dan daftar kelompok rentan.',
      ],
    },
    {
      unitId: 'ilp-lintas-rehab',
      general: [
        'DOC-ILP5-07',
        'Pelayanan Rehabilitasi Medik Dasar & Fisioterapi Komunitas 2026',
        'Rani Kusumawardani, A.Md.Ft',
        '199304182018032004',
        'Tahun 2026',
        'Pasien Pasca-Stroke, Nyeri Muskuloskeletal, Lansia & Disabilitas',
        'Layanan fisioterapi dasar, latihan rentang gerak (ROM), modalitas terapi fisik sederhana, serta pendampingan rehabilitasi bersumber daya masyarakat.',
        'Aktif',
      ],
      capaian: [
        [
          'Kepatuhan Pasien Menjalani Program Latihan Rehabilitasi Dasar',
          'Nov 2026',
          85,
          87.0,
          '%',
          'PJ Rehabilitasi Medik Dasar',
          'Edukasi latihan mandiri di rumah diberikan kepada keluarga pendamping.',
        ],
      ],
      laporan: [
        'Laporan Pelayanan Rehabilitasi Medik Dasar & Kunjungan Disabilitas 2026',
        'Laporan Rehab Medik',
        '2026-11-27',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-lintas-rehab',
        'Rani Kusumawardani, A.Md.Ft',
        'Evaluasi perkembangan fungsional pasien pasca-stroke dan pembinaan RBM.',
      ],
      dataLink: [
        'Register Kunjungan Fisioterapi & Pemantauan Pasien Disabilitas',
        'Database Rehab Medik',
        '2026-12-02',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-lintas-rehab',
        'Tim Rehab Medik',
        'Jadwal terapi pasien, catatan kemajuan fungsi gerak, dan rujukan alat bantu.',
      ],
    },
    {
      unitId: 'inovasi',
      general: [
        'DOC-INV-01',
        'Direktori Inovasi Pelayanan Publik & Program Kesehatan 2026',
        'Tim Inovasi Puskesmas Kebonagung',
        '198509122011012008',
        'Tahun 2026',
        'Seluruh Kluster Layanan, Kader Posyandu & Masyarakat Kebonagung',
        'Inventarisasi proposal inovasi, SK penetapan inovasi kepala puskesmas, uji coba, evaluasi dampak layanan, serta persiapan kompetisi KIPP/IGA.',
        'Aktif',
      ],
      capaian: [
        [
          'Implementasi & Monitoring Inovasi Aktif Lintas Kluster',
          'Nov 2026',
          100,
          92.0,
          '%',
          'Tim Inovasi Puskesmas',
          'Evaluasi triwulanan dampak inovasi terhadap percepatan layanan dan kepuasan pasien.',
        ],
      ],
      laporan: [
        'Laporan Evaluasi Dampak, Replikasi & Publikasi Inovasi Puskesmas 2026',
        'Laporan Inovasi',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-inovasi',
        'Tim Inovasi Kebonagung',
        'Dokumentasi video profil inovasi, testimoni masyarakat, dan surat dukungan lintas sektor.',
      ],
      dataLink: [
        'Katalog Inovasi, Proposal KIPP & Rekapitulasi Capaian Dampak 2026',
        'Database Inovasi',
        '2026-12-04',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-inovasi',
        'Sekretariat Inovasi',
        'Daftar judul inovasi, penanggung jawab kluster, status HAKI, dan progres replikasi.',
      ],
    },
    {
      unitId: 'catatan-khusus',
      general: [
        'DOC-CTN-01',
        'Catatan Khusus Pimpinan & Tindak Lanjut Lintas Kluster 2026',
        'dr. Ratna Kusuma Wardani',
        '198204152010012014',
        'Desember 2026',
        'Kepala Puskesmas, Kasubbag TU & Penanggung Jawab Kluster 1–5',
        'Memo pengingat prioritas akhir tahun, tindak lanjut evaluasi capaian SPM desa, serta catatan khusus supervisi dinas kesehatan.',
        'Aktif',
      ],
      capaian: [
        [
          'Penyelesaian Tindak Lanjut Memo & Arahan Pimpinan',
          'Des 2026',
          100,
          94.0,
          '%',
          'Kasubbag Tata Usaha',
          'Disposisi surat dan catatan rapat mingguan dipantau setiap hari Jumat.',
        ],
      ],
      laporan: [
        'Rekapitulasi Notulensi Arahan Pimpinan & Tindak Lanjut Lapangan 2026',
        'Catatan Khusus',
        '2026-12-01',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-catatan-khusus',
        'Kasubbag Tata Usaha',
        'Dokumentasi arahan khusus dan penyelesaian isu operasional prioritas.',
      ],
      dataLink: [
        'Matriks Monitoring Disposisi & Catatan Khusus Puskesmas Kebonagung',
        'Database Catatan',
        '2026-12-05',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-catatan-khusus',
        'Sekretariat TU',
        'Daftar catatan prioritas, PIC pelaksana, batas waktu, dan status penyelesaian.',
      ],
    },
    {
      unitId: 'agenda-kegiatan',
      general: [
        'DOC-AGD-01',
        'Jadwal Induk Agenda Kegiatan Puskesmas & Lintas Sektor 2026',
        'Kasubbag Tata Usaha',
        '198305202009012007',
        'Desember 2026',
        'Seluruh Pegawai, 28 Posyandu & Lintas Sektor Kecamatan',
        'Kalender agenda kegiatan puskesmas meliputi jadwal lokakarya mini bulanan, Posyandu siklus hidup, pembinaan Pustu, dan rapat lintas sektor.',
        'Aktif',
      ],
      capaian: [
        [
          'Keterlaksanaan Agenda Kegiatan Terjadwal Tepat Waktu',
          'Des 2026',
          100,
          97.5,
          '%',
          'Koordinator Agenda & TU',
          'Seluruh kegiatan terjadwal diinformasikan melalui papan jadwal & aplikasi.',
        ],
      ],
      laporan: [
        'Dokumentasi & Laporan Pelaksanaan Agenda Kegiatan Bulanan 2026',
        'Agenda Kegiatan',
        '2026-12-01',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-agenda-kegiatan',
        'Tim Tata Usaha',
        'Foto kegiatan, daftar hadir peserta, dan ringkasan hasil pertemuan.',
      ],
      dataLink: [
        'Kalender Kegiatan Puskesmas, Jadwal Posyandu & Penugasan Tim Lapangan',
        'Jadwal Terpadu',
        '2026-12-05',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-agenda-kegiatan',
        'Subbag Tata Usaha',
        'Jadwal surat tugas harian, kendaraan dinas, dan penanggung jawab kegiatan.',
      ],
    },
    {
      unitId: 'ukm-promkes',
      general: [
        'DOC-UKM-01',
        'Program Promosi Kesehatan, PHBS & Pemberdayaan UKBM 2026',
        'Lestari Handayani, S.Sos',
        '198905142014032006',
        'Tahun 2026',
        '11 Desa, 28 Posyandu & Seluruh Sekolah Wilayah Kebonagung',
        'Pengkajian PHBS tatanan rumah tangga, pembinaan desa siaga aktif, penggerakan kader Posyandu, serta produksi media KIE kesehatan.',
        'Aktif',
      ],
      capaian: [
        [
          'Rumah Tangga Ber-PHBS Wilayah Kerja Kebonagung',
          'Nov 2026',
          75,
          78.4,
          '%',
          'PJ Promkes',
          'Survei PHBS dilaksanakan bersama kader dan mahasiswa praktik lapangan.',
        ],
      ],
      laporan: [
        'Laporan Penyuluhan Kesehatan, Survei PHBS & Pembinaan UKBM 2026',
        'Laporan Promkes',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-promkes',
        'Lestari Handayani, S.Sos',
        'Dokumentasi penyuluhan keliling, SMD/MMD desa, dan media edukasi digital.',
      ],
      dataLink: [
        'Rekapitulasi Strata Posyandu, Kader Aktif & Hasil Survei PHBS',
        'Database Promkes',
        '2026-12-04',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-promkes',
        'Tim Promkes Kebonagung',
        'Data rumah tangga ber-PHBS per desa dan jadwal penyuluhan kelompok.',
      ],
    },
    {
      unitId: 'ukm-gizi',
      general: [
        'DOC-UKM-02',
        'Upaya Perbaikan Gizi Masyarakat & Pencegahan Stunting 2026',
        'Diah Ayu Permatasari, S.Gz',
        '199203112018012003',
        'Tahun 2026',
        '1.840 Balita, Ibu Hamil KEK & Remaja Putri Kebonagung',
        'Validasi data penimbangan e-PPGBM, edukasi isi piringku & ASI eksklusif, distribusi Vitamin A & TTD, serta intervensi PMT pangan lokal.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Pemberian ASI Eksklusif Bayi Usia 0–6 Bulan',
          'Nov 2026',
          70,
          74.5,
          '%',
          'PJ Gizi Masyarakat',
          'Konseling menyusui intensif di Posyandu dan kelas ibu hamil berjalan baik.',
        ],
      ],
      laporan: [
        'Laporan Pemantauan Status Gizi, Vitamin A & PMT Lokal Masyarakat 2026',
        'Laporan Gizi UKM',
        '2026-11-29',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-gizi',
        'Diah Ayu Permatasari, S.Gz',
        'Rekap penimbangan serentak Februari/Agustus dan audit kasus stunting.',
      ],
      dataLink: [
        'Rekapitulasi e-PPGBM Masyarakat & SKDN Posyandu 11 Desa',
        'Database Gizi UKM',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-gizi',
        'Tim Gizi Puskesmas',
        'Data status gizi balita, cakupan D/S, N/D, dan distribusi TTD rematri.',
      ],
    },
    {
      unitId: 'ukm-gigi',
      general: [
        'DOC-UKM-03',
        'Program Upaya Kesehatan Gigi Masyarakat (UKGM & UKGS) 2026',
        'drg. Fitriani Kusuma',
        '198709192014022003',
        'Tahun 2026',
        '24 SD/MI, 32 TK/PAUD & 28 Posyandu Siklus Hidup',
        'Sikat gigi massal anak sekolah, skrining karies peserta didik, penyuluhan kesehatan gigi ibu hamil & kader UKGMD di Posyandu.',
        'Aktif',
      ],
      capaian: [
        [
          'Sekolah Dasar (SD/MI) Melaksanakan Sikat Gigi Massal & UKGS',
          'Tahun 2026',
          100,
          95.8,
          '%',
          'PJ UKGS & UKGMD',
          '23 dari 24 SD/MI telah melaksanakan pembinaan UKGS tahap III.',
        ],
      ],
      laporan: [
        'Laporan Kegiatan UKGS Sekolah & Pembinaan UKGMD Posyandu 2026',
        'Laporan UKM Gigi',
        '2026-11-28',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-gigi',
        'drg. Fitriani Kusuma',
        'Dokumentasi sikat gigi bersama dan hasil penjaringan kesehatan gigi siswa.',
      ],
      dataLink: [
        'Register Pembinaan UKGS Sekolah & Skrining Gigi Masyarakat',
        'Database UKGS/UKGMD',
        '2026-12-02',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-gigi',
        'Tim Gigi UKM',
        'Data prevalensi karies anak usia sekolah dan rujukan ke poli gigi.',
      ],
    },
    {
      unitId: 'ukm-kia',
      general: [
        'DOC-UKM-04',
        'Program UKM Kesehatan Ibu dan Anak Berbasis Masyarakat 2026',
        'Bdn. Siti Aminah, S.Tr.Keb',
        '198509122011012008',
        'Tahun 2026',
        'Ibu Hamil, Ibu Nifas, Bayi & Balita di 11 Desa Binaan',
        'Penyelenggaraan kelas ibu hamil dan kelas ibu balita, pemasangan stiker P4K, kemitraan bidan-kader, serta kunjungan rumah sasaran risti.',
        'Aktif',
      ],
      capaian: [
        [
          'Desa Melaksanakan Kelas Ibu Hamil & P4K Secara Aktif',
          'Nov 2026',
          100,
          100,
          '%',
          'Bdn. Siti Aminah',
          'Seluruh 11 desa binaan melaksanakan kelas ibu hamil minimal 4 kali setahun.',
        ],
      ],
      laporan: [
        'Laporan Kelas Ibu Hamil, Kelas Ibu Balita & Pembinaan P4K 2026',
        'Laporan UKM KIA',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-kia',
        'Bdn. Siti Aminah, S.Tr.Keb',
        'Rekapitulasi peserta kelas ibu dan pemantauan stiker P4K rumah bumil.',
      ],
      dataLink: [
        'Matriks Kegiatan Lapangan KIA, Jadwal Kelas Ibu & PWS KIA Desa',
        'Database UKM KIA',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-kia',
        'Tim Bidan Desa',
        'Data sasaran ibu hamil risti dan pemetaan ambulan desa siaga.',
      ],
    },
    {
      unitId: 'ukm-kb',
      general: [
        'DOC-UKM-05',
        'Program UKM Keluarga Berencana & Kesehatan Reproduksi Masyarakat 2026',
        'Bdn. Sri Wahyuningsih, S.Tr.Keb',
        '198702142011012011',
        'Tahun 2026',
        'Pasangan Usia Subur (PUS) & Kader KB di 11 Desa',
        'Penyuluhan KB pasca-persalinan dan MKJP bersama penyuluh KB kecamatan (PKB/PLKB), safari KB terpadu, dan pendataan PUS risiko 4T.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Peserta KB Aktif (CPR) Pasangan Usia Subur',
          'Nov 2026',
          75,
          77.8,
          '%',
          'PJ Program KB',
          'Kegiatan bakti sosial pelayanan MKJP IUD/Implan meningkat pada triwulan IV.',
        ],
      ],
      laporan: [
        'Laporan Penyuluhan KB Masyarakat & Safari Pelayanan MKJP 2026',
        'Laporan UKM KB',
        '2026-11-27',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-kb',
        'Bdn. Sri Wahyuningsih',
        'Evaluasi akseptor baru pasca-salin dan koordinasi lintas sektor BKKBN.',
      ],
      dataLink: [
        'Rekapitulasi Akseptor KB Aktif, PUS 4T & Jadwal Safari KB Desa',
        'Database UKM KB',
        '2026-12-02',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-kb',
        'Tim KB Kebonagung',
        'Data capaian KB per metode kontrasepsi dan sasaran konseling KB.',
      ],
    },
    {
      unitId: 'ukm-ausrem',
      general: [
        'DOC-UKM-06',
        'Program Kesehatan Anak Usia Sekolah dan Remaja (AUSREM) 2026',
        'Bdn. Kurniawati, S.Tr.Keb',
        '199107162016032004',
        'Tahun 2026',
        '30 Sekolah (SD/SMP/SMA) & 11 Posyandu Remaja Kebonagung',
        'Penjaringan kesehatan peserta didik baru, pembinaan UKS/M dan kader kesehatan remaja (KKR), Aksi Bergizi sekolah, serta Posyandu Remaja.',
        'Aktif',
      ],
      capaian: [
        [
          'Sekolah Binaan Melaksanakan Penjaringan & Aksi Bergizi Rutin',
          'Nov 2026',
          95,
          93.3,
          '%',
          'PJ Program AUSREM',
          '28 dari 30 sekolah aktif melaporkan konsumsi TTD remaja putri mingguan.',
        ],
      ],
      laporan: [
        'Laporan Pembinaan UKS, Penjaringan AUSREM & Posyandu Remaja 2026',
        'Laporan AUSREM',
        '2026-11-28',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-ausrem',
        'Bdn. Kurniawati, S.Tr.Keb',
        'Dokumentasi edukasi kesehatan reproduksi remaja dan pembinaan KKR.',
      ],
      dataLink: [
        'Rekapitulasi Penjaringan Kesehatan Sekolah & Posyandu Remaja',
        'Database AUSREM',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-ausrem',
        'Tim AUSREM Kebonagung',
        'Hasil skrining Hb siswi, status gizi anak sekolah, dan jadwal UKS.',
      ],
    },
    {
      unitId: 'ukm-imunisasi',
      general: [
        'DOC-UKM-07',
        'Program UKM Pelayanan Imunisasi Lapangan, Sweeping & BIAS 2026',
        'Ns. Rina Wahyuni, S.Kep',
        '199006252014032004',
        'Tahun 2026',
        '28 Posyandu & 24 Sekolah Dasar (BIAS) Wilayah Kebonagung',
        'Pelayanan imunisasi luar gedung di Posyandu, Bulan Imunisasi Anak Sekolah (BIAS), sweeping sasaran tertinggal (DOFU), dan edukasi manfaat vaksin.',
        'Aktif',
      ],
      capaian: [
        [
          'Desa Mencapai Universal Child Immunization (UCI)',
          'Nov 2026',
          100,
          90.9,
          '%',
          'Koordinator Imunisasi',
          '10 dari 11 desa telah melampaui ambang batas UCI; 1 desa dalam sweeping akhir.',
        ],
      ],
      laporan: [
        'Laporan Pelayanan Imunisasi Posyandu, Sweeping & BIAS 2026',
        'Laporan UKM Imunisasi',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-imunisasi',
        'Ns. Rina Wahyuni, S.Kep',
        'Rekap cakupan imunisasi per antigen dan tindak lanjut penolakan warga.',
      ],
      dataLink: [
        'Jadwal Pelayanan Imunisasi Luar Gedung & Peta Desa UCI 2026',
        'Database UKM Imunisasi',
        '2026-12-04',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-imunisasi',
        'Tim Imunisasi Lapangan',
        'Daftar sasaran bayi/baduta yang dijadwalkan sweeping bersama kader.',
      ],
    },
    {
      unitId: 'ukm-kesling',
      general: [
        'DOC-UKM-08',
        'Program UKM Penyehatan Lingkungan, STBM & Pengawasan Sanitasi 2026',
        'Rizky Ramadhan, S.KL',
        '199103272015031002',
        'Tahun 2026',
        '11 Desa STBM, Sarana Air Minum & Tempat Pengelolaan Pangan',
        'Pemicuan Sanitasi Total Berbasis Masyarakat (STBM) 5 pilar, inspeksi sanitasi sarana air bersih, rumah sehat, dan pembinaan keamanan pangan jajanan.',
        'Aktif',
      ],
      capaian: [
        [
          'Desa Terverifikasi ODF (Stop Buang Air Besar Sembarangan)',
          'Tahun 2026',
          100,
          100,
          '%',
          'Sanitarian Puskesmas',
          'Seluruh 11 desa wilayah kerja mempertahankan status ODF dan berproses ke 5 pilar.',
        ],
      ],
      laporan: [
        'Laporan Pemicuan STBM, Inspeksi Sanitasi & Uji Kualitas Air 2026',
        'Laporan UKM Kesling',
        '2026-11-29',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-kesling',
        'Rizky Ramadhan, S.KL',
        'Dokumentasi klinik sanitasi lapangan dan hasil pemeriksaan sampel air.',
      ],
      dataLink: [
        'Data E-Monev STBM 5 Pilar & Inspeksi Kesehatan Lingkungan Desa',
        'Database UKM Kesling',
        '2026-12-04',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-kesling',
        'Tim Kesling Kebonagung',
        'Rekapitulasi kepemilikan jamban sehat, pengelolaan sampah, dan TPP laik sehat.',
      ],
    },
    {
      unitId: 'ukm-surveylens',
      general: [
        'DOC-UKM-09',
        'Program Surveylens Epidemiologi & Kewaspadaan Dini Masyarakat 2026',
        'Arif Budiman, S.KM',
        '198706102012121002',
        'Tahun 2026',
        '11 Desa & Jejaring Fasyankes Wilayah Puskesmas Kebonagung',
        'Pemantauan tren penyakit potensial wabah berbasis masyarakat (surveilans aktif rumah tangga & jejaring), verifikasi rumor kesehatan, dan respon PE.',
        'Aktif',
      ],
      capaian: [
        [
          'Respon Penyelidikan Epidemiologi (PE) Sinyal Alert < 24 Jam',
          'Nov 2026',
          100,
          100,
          '%',
          'Tim Surveylens UKM',
          'Seluruh sinyal peringatan dini SKDR telah diverifikasi ke lapangan <24 jam.',
        ],
      ],
      laporan: [
        'Laporan Surveylens Epidemiologi Berbasis Masyarakat & Respon Alert 2026',
        'Laporan Surveylens',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-surveylens',
        'Arif Budiman, S.KM',
        'Analisis tren mingguan penyakit menular dan rekomendasi kewaspadaan desa.',
      ],
      dataLink: [
        'Dashboard Tren Mingguan SKDR & Peta Kerawanan Penyakit Kebonagung',
        'Database Surveylens',
        '2026-12-04',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-surveylens',
        'Tim Surveylens Puskesmas',
        'Rekap laporan surveilans aktif kader desa, Pustu, dan praktik mandiri.',
      ],
    },
    {
      unitId: 'ukm-tb',
      general: [
        'DOC-UKM-TB',
        'Program UKM Penanggulangan Tuberkulosis (TB) & Ketuk Pintu 2026',
        'dr. Nugroho Adi Saputra',
        '198811042015021002',
        'Tahun 2026',
        'Pasien TB, Kontak Erat Serumah & Kader TB 11 Desa Kebonagung',
        'Penemuan terduga TB aktif (ACF), investigasi kontak erat, pendampingan minum obat (PMO) sampai sembuh, pemberian TPT, dan pelaporan SITB.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Penemuan & Pengobatan Kasus TB (Treatment Coverage)',
          'Nov 2026',
          90,
          88.5,
          '%',
          'PJ Program TB',
          'Pelacakan aktif terduga TB dan pemeriksaan TCM berjalan rutin di 11 desa.',
        ],
      ],
      laporan: [
        'Laporan Evaluasi Program TB, Investigasi Kontak & TPT Triwulan IV 2026',
        'Laporan UKM TB',
        '2026-11-30',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-tb',
        'dr. Nugroho Adi Saputra',
        'Rekap hasil ketuk pintu TB, kepatuhan minum obat PMO, dan angka kesembuhan.',
      ],
      dataLink: [
        'Register SITB Terduga, Pasien TB Sensitif/RO & Kontak Erat Kebonagung',
        'Database UKM TB',
        '2026-12-04',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-tb',
        'Tim Program TB',
        'Sinkronisasi data SITB, hasil pemeriksaan TCM/BTA, dan pemberian TPT anak/kontak.',
      ],
    },
    {
      unitId: 'ukm-pm',
      general: [
        'DOC-UKM-10',
        'Program UKM Pencegahan & Penanggulangan Penyakit Menular (PM) 2026',
        'dr. Nugroho Adi Saputra',
        '198811042015021002',
        'Tahun 2026',
        'Kader Jumantik, PMO TB & Masyarakat 11 Desa Kebonagung',
        'Penggerakan PSN 3M Plus serentak, pemberdayaan kader jumantik & PMO TB, sosialisasi pencegahan HIV/hepatitis, dan skrining penemuan kasus aktif.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Investigasi Kontak Serumah Pasien TB Paru',
          'Nov 2026',
          95,
          92.1,
          '%',
          'PJ Program PM',
          'Ketuk pintu TB oleh kader kesehatan berjalan aktif di 11 desa.',
        ],
      ],
      laporan: [
        'Laporan Pemberdayaan Masyarakat Pengendalian PM (DBD, TB, HIV) 2026',
        'Laporan UKM PM',
        '2026-11-28',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-pm',
        'dr. Nugroho Adi Saputra',
        'Dokumentasi gerebek PSN desa, penyuluhan TB, dan hasil skrining kelompok risiko.',
      ],
      dataLink: [
        'Matriks Pemantauan PSN Jumantik, Kontak TB & Wilayah Fokus PM',
        'Database UKM PM',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-pm',
        'Tim P2PM UKM',
        'Rekap ABJ mingguan per RT/RW dan jadwal kunjungan pendampingan PMO.',
      ],
    },
    {
      unitId: 'ukm-ptm',
      general: [
        'DOC-UKM-11',
        'Program UKM Pengendalian Penyakit Tidak Menular (PTM) & Posbindu 2026',
        'Ns. Hendra Wijaya, S.Kep',
        '198803222014021003',
        'Tahun 2026',
        '11 Posbindu PTM Desa & Posbindu Instansi/Perkantoran',
        'Penyelenggaraan Posbindu PTM rutin bulanan, skrining tekanan darah/gula darah/IMT, senam sehat bersama, serta sosialisasi Kawasan Tanpa Rokok (KTR).',
        'Aktif',
      ],
      capaian: [
        [
          'Desa Melaksanakan Posbindu PTM Aktif Setiap Bulan',
          'Nov 2026',
          100,
          100,
          '%',
          'PJ Program PTM UKM',
          'Seluruh 11 desa rutin membuka layanan Posbindu PTM dengan kader terlatih.',
        ],
      ],
      laporan: [
        'Laporan Pelaksanaan Posbindu PTM, Kampanye CERDIK & KTR 2026',
        'Laporan UKM PTM',
        '2026-11-27',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-ptm',
        'Ns. Hendra Wijaya, S.Kep',
        'Rekapitulasi hasil deteksi dini PTM di masyarakat dan sekolah.',
      ],
      dataLink: [
        'Jadwal Posbindu PTM Desa & Rekapitulasi Skrining Faktor Risiko PTM',
        'Database UKM PTM',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-ptm',
        'Tim PTM Masyarakat',
        'Data peserta skrining KTR, obesitas, hipertensi, dan DM per Posbindu.',
      ],
    },
    {
      unitId: 'ukm-jiwa',
      general: [
        'DOC-UKM-12',
        'Program UKM Kesehatan Jiwa Berbasis Komunitas 2026',
        'Ns. Bambang Hermawan, S.Kep',
        '198608112012121001',
        'Tahun 2026',
        'Keluarga ODGJ, Kader Kesehatan Jiwa & Masyarakat Kebonagung',
        'Kunjungan rumah (home visit) pemantauan pasien ODGJ berat, edukasi keluarga bebas pasung, skrining kesehatan jiwa remaja/dewasa, dan pembinaan kader keswa.',
        'Aktif',
      ],
      capaian: [
        [
          'Kunjungan Rumah & Pendampingan Minum Obat ODGJ Berat',
          'Nov 2026',
          100,
          96.7,
          '%',
          'PJ Keswa Masyarakat',
          'Koordinasi aktif dengan perangkat desa dan kader keswa untuk kepatuhan obat.',
        ],
      ],
      laporan: [
        'Laporan Kunjungan Rumah ODGJ, Edukasi Bebas Pasung & Kader Keswa 2026',
        'Laporan UKM Jiwa',
        '2026-11-29',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-jiwa',
        'Ns. Bambang Hermawan',
        'Dokumentasi pendampingan keluarga pasien dan evaluasi stabilitas kondisi.',
      ],
      dataLink: [
        'Register Pemantauan ODGJ Wilayah Kerja & Jadwal Home Visit Keswa',
        'Database UKM Jiwa',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-jiwa',
        'Tim Keswa Kebonagung',
        'Peta sebaran pasien binaan, status pengobatan, dan kontak keluarga.',
      ],
    },
    {
      unitId: 'ukm-mata-telinga',
      general: [
        'DOC-UKM-13',
        'Program UKM Kesehatan Indera Penglihatan & Pendengaran (Mata/Telinga) 2026',
        'dr. Yoga Pratama',
        '198605172012121004',
        'Tahun 2026',
        'Anak Sekolah, Pekerja & Lansia di Wilayah Puskesmas Kebonagung',
        'Skrining tajam penglihatan (visus) & kelainan refraksi anak sekolah, penemuan kasus katarak lansia untuk bakti sosial operasi, serta pembersihan serumen.',
        'Aktif',
      ],
      capaian: [
        [
          'Cakupan Skrining Indera Penglihatan & Pendengaran Masyarakat',
          'Nov 2026',
          80,
          84.2,
          '%',
          'PJ Indera Mata/Telinga',
          'Skrining katarak terintegrasi dengan jadwal Posyandu Lansia di 11 desa.',
        ],
      ],
      laporan: [
        'Laporan Skrining Katarak, Gangguan Refraksi & Kesehatan Telinga 2026',
        'Laporan Mata/Telinga',
        '2026-11-26',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-mata-telinga',
        'dr. Yoga Pratama',
        'Rekap rujukan operasi katarak dan tindak lanjut gangguan pendengaran siswa.',
      ],
      dataLink: [
        'Register Skrining Visus Sekolah & Daftar Sasaran Katarak Lansia',
        'Database Mata & Telinga',
        '2026-12-02',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-mata-telinga',
        'Tim Indera Puskesmas',
        'Data hasil pemeriksaan mata dan telinga peserta Posyandu & UKS.',
      ],
    },
    {
      unitId: 'ukm-kesehatan-kerja',
      general: [
        'DOC-UKM-14',
        'Program UKM Kesehatan Kerja & Pembinaan Pos UKK 2026',
        'Ns. Maya Puspita, S.Kep',
        '199004092015032006',
        'Tahun 2026',
        '6 Pos UKK Sektor Informal (Petani, Pengrajin, Pedagang Pasar)',
        'Pembinaan kesehatan dan keselamatan kerja sektor informal di Pos UKK, skrining penyakit akibat kerja, penggunaan APD kerja, dan pengukuran kebugaran.',
        'Aktif',
      ],
      capaian: [
        [
          'Pos Upaya Kesehatan Kerja (Pos UKK) Aktif Terbina',
          'Nov 2026',
          100,
          100,
          '%',
          'PJ Kesehatan Kerja',
          '6 Pos UKK binaan melaksanakan pemeriksaan kesehatan pekerja secara berkala.',
        ],
      ],
      laporan: [
        'Laporan Pembinaan Pos UKK, Edukasi APD & Skrining Pekerja 2026',
        'Laporan Kesehatan Kerja',
        '2026-11-25',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-kesja',
        'Ns. Maya Puspita, S.Kep',
        'Dokumentasi kunjungan kelompok tani/UMKM dan pelatihan P3K tempat kerja.',
      ],
      dataLink: [
        'Direktori Pos UKK, Profil Pekerja Binaan & Hasil Skrining Kesehatan Kerja',
        'Database Kesehatan Kerja',
        '2026-12-01',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-kesja',
        'Tim Kesjaor Puskesmas',
        'Jadwal pembinaan Pos UKK dan pemetaan risiko ergonomi pekerja.',
      ],
    },
    {
      unitId: 'ukm-haji',
      general: [
        'DOC-UKM-15',
        'Program UKM Pembinaan Kesehatan Jemaah Haji (Siskohatkes) 2026',
        'dr. Nugroho Adi Saputra',
        '198811042015021002',
        'Tahun 2026',
        'Jemaah Calon Haji & Jemaah Pasca-Kepulangan Wilayah Kebonagung',
        'Pemeriksaan tahap 1 & 2, penilaian istithaah kesehatan, tes kebugaran Rockport jemaah haji, vaksinasi meningitis, dan pemantauan K3JH pasca-kepulangan.',
        'Aktif',
      ],
      capaian: [
        [
          'Jemaah Calon Haji Terperiksa & Terbina Kebugaran (Istithaah)',
          'Tahun 2026',
          100,
          100,
          '%',
          'PJ Kesehatan Haji',
          'Seluruh calon jemaah terinput di aplikasi Siskohatkes dan lolos vaksinasi.',
        ],
      ],
      laporan: [
        'Laporan Pembinaan Kesehatan, Tes Kebugaran & K3JH Jemaah Haji 2026',
        'Laporan Kesehatan Haji',
        '2026-11-24',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-haji',
        'dr. Nugroho Adi Saputra',
        'Dokumentasi latihan fisik jemaah calon haji dan surveilans kepulangan 21 hari.',
      ],
      dataLink: [
        'Register Calon Jemaah Haji, Status Istithaah & Vaksinasi Siskohatkes',
        'Database Kesehatan Haji',
        '2026-12-01',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-haji',
        'Tim Kesehatan Haji',
        'Pemantauan faktor risiko PTM calon jemaah lansia dan jadwal konsultasi.',
      ],
    },
    {
      unitId: 'ukm-batra',
      general: [
        'DOC-UKM-16',
        'Program UKM Pelayanan Kesehatan Tradisional (Batra) & Asman TOGA 2026',
        'Bdn. Dewi Ratnasari, A.Md.Keb',
        '198902182014022005',
        'Tahun 2026',
        '11 Kelompok Asuhan Mandiri TOGA & Penyehat Tradisional (Hattra)',
        'Pembinaan Kelompok Asuhan Mandiri (Asman) pemanfaatan Tanaman Obat Keluarga (TOGA) dan akupresur, serta pendataan & pembinaan STPT Hattra.',
        'Aktif',
      ],
      capaian: [
        [
          'Desa Memiliki Kelompok Asuhan Mandiri TOGA & Akupresur Aktif',
          'Nov 2026',
          100,
          90.9,
          '%',
          'PJ Program Batra',
          '10 dari 11 desa memiliki kelompok Asman TOGA aktif dengan kebun percontohan.',
        ],
      ],
      laporan: [
        'Laporan Pembinaan Kelompok Asman TOGA, Akupresur & Pendataan Hattra 2026',
        'Laporan Batra',
        '2026-11-27',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-ukm-batra',
        'Bdn. Dewi Ratnasari',
        'Dokumentasi lomba Asman TOGA tingkat kecamatan dan pembinaan penyehat tradisional.',
      ],
      dataLink: [
        'Direktori Penyehat Tradisional (STPT) & Kelompok Asman TOGA Desa',
        'Database Batra',
        '2026-12-02',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-ukm-batra',
        'Tim Batra Kebonagung',
        'Inventaris jenis tanaman obat keluarga unggulan per desa dan status izin Hattra.',
      ],
    },
  ];

  const now = '2026-12-07T08:00:00.000Z';
  const checkSeeded = db.prepare(
    'SELECT unit_id FROM seeded_units WHERE unit_id = ?',
  );
  const markSeeded = db.prepare(
    'INSERT OR IGNORE INTO seeded_units (unit_id) VALUES (?)',
  );
  const countExisting = db.prepare(
    'SELECT COUNT(*) as total FROM unit_general_data WHERE unit_id = ?',
  );
  const insertGeneral = db.prepare(`
    INSERT INTO unit_general_data
      (unit_id, kode_dokumen, judul, penanggung_jawab, nip_pj, periode, sasaran, ringkasan, status, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertCapaian = db.prepare(`
    INSERT INTO unit_capaian_program
      (unit_id, indikator, periode, target, realisasi, satuan, penanggung_jawab, catatan, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertLink = db.prepare(`
    INSERT INTO unit_links
      (unit_id, kind, judul, kategori, tanggal, url, pengunggah, keterangan, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    for (const item of subSeeds) {
      const alreadyMarked = checkSeeded.get(item.unitId);
      const existingRows = countExisting.get(item.unitId) as { total: number };
      if (alreadyMarked || existingRows.total > 0) {
        markSeeded.run(item.unitId);
        continue;
      }

      insertGeneral.run(item.unitId, ...item.general, 'Sistem Awal', now);
      for (const cap of item.capaian) {
        insertCapaian.run(item.unitId, ...cap, 'Sistem Awal', now);
      }
      insertLink.run(item.unitId, 'laporan', ...item.laporan, now);
      insertLink.run(item.unitId, 'data', ...item.dataLink, now);
      markSeeded.run(item.unitId);
    }
  });
  tx();
}

seedSubUnitIfNeeded();

export function getUnitSummaryStats(): UnitSummaryStats[] {
  const generalRows = db
    .prepare('SELECT unit_id, COUNT(*) as cnt FROM unit_general_data GROUP BY unit_id')
    .all() as Array<{ unit_id: string; cnt: number }>;
  const capaianRows = db
    .prepare(
      `SELECT unit_id, COUNT(*) as cnt,
       AVG(CASE WHEN target > 0 THEN MIN((realisasi / target) * 100.0, 120.0) ELSE 0 END) as avg_pct
       FROM unit_capaian_program GROUP BY unit_id`,
    )
    .all() as Array<{ unit_id: string; cnt: number; avg_pct: number | null }>;
  const linkRows = db
    .prepare(
      'SELECT unit_id, kind, COUNT(*) as cnt FROM unit_links GROUP BY unit_id, kind',
    )
    .all() as Array<{ unit_id: string; kind: 'laporan' | 'data'; cnt: number }>;

  const gMap = new Map(generalRows.map((r) => [r.unit_id, r.cnt]));
  const cMap = new Map(
    capaianRows.map((r) => [r.unit_id, { cnt: r.cnt, avg: r.avg_pct ?? 0 }]),
  );
  const lMap = new Map<string, { laporan: number; data: number }>();
  for (const row of linkRows) {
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

export function getUnitRecords(unitId: UnitId): {
  generalData: GeneralDataRecord[];
  capaianProgram: CapaianRecord[];
  laporanLinks: LinkRecord[];
  dataLinks: LinkRecord[];
} {
  const generalRows = db
    .prepare(
      `SELECT id, unit_id as unitId, kode_dokumen as kodeDokumen, judul,
       penanggung_jawab as penanggungJawab, nip_pj as nipPj, periode, sasaran,
       ringkasan, status, updated_by as updatedBy, updated_at as updatedAt
       FROM unit_general_data WHERE unit_id = ? ORDER BY id DESC`,
    )
    .all(unitId) as GeneralDataRecord[];

  const capaianRows = db
    .prepare(
      `SELECT id, unit_id as unitId, indikator, periode, target, realisasi, satuan,
       penanggung_jawab as penanggungJawab, catatan, updated_by as updatedBy,
       updated_at as updatedAt
       FROM unit_capaian_program WHERE unit_id = ? ORDER BY id DESC`,
    )
    .all(unitId) as CapaianRecord[];

  const linkRows = db
    .prepare(
      `SELECT id, unit_id as unitId, kind, judul, kategori, tanggal, url,
       pengunggah, keterangan, updated_at as updatedAt
       FROM unit_links WHERE unit_id = ? ORDER BY tanggal DESC, id DESC`,
    )
    .all(unitId) as LinkRecord[];

  const attachmentRows = db
    .prepare(
      `SELECT id, unit_id as unitId, record_type as recordType, record_id as recordId,
       kind, label, url, stored_name as storedName, mime_type as mimeType,
       file_size as fileSize, uploaded_by as uploadedBy, created_at as createdAt
       FROM record_attachments WHERE unit_id = ? ORDER BY id ASC`,
    )
    .all(unitId) as RecordAttachment[];

  const attachmentMap = new Map<string, RecordAttachment[]>();
  for (const att of attachmentRows) {
    const key = `${att.recordType}:${att.recordId}`;
    const list = attachmentMap.get(key) ?? [];
    list.push(att);
    attachmentMap.set(key, list);
  }

  const withGeneralAttachments = generalRows.map((g) => ({
    ...g,
    attachments: attachmentMap.get(`general:${g.id}`) ?? [],
  }));
  const withCapaianAttachments = capaianRows.map((c) => ({
    ...c,
    attachments: attachmentMap.get(`capaian:${c.id}`) ?? [],
  }));
  const withLinkAttachments = linkRows.map((l) => ({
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

export function createRecordAttachment(input: {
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
}): RecordAttachment {
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO record_attachments
       (unit_id, record_type, record_id, kind, label, url, stored_name, mime_type, file_size, uploaded_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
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
    );

  return {
    id: Number(result.lastInsertRowid),
    ...input,
    createdAt: now,
  };
}

export function getAttachmentById(id: number): RecordAttachment | undefined {
  return db
    .prepare(
      `SELECT id, unit_id as unitId, record_type as recordType, record_id as recordId,
       kind, label, url, stored_name as storedName, mime_type as mimeType,
       file_size as fileSize, uploaded_by as uploadedBy, created_at as createdAt
       FROM record_attachments WHERE id = ?`,
    )
    .get(id) as RecordAttachment | undefined;
}

export function deleteAttachmentById(id: number): RecordAttachment | undefined {
  const existing = getAttachmentById(id);
  if (!existing) return undefined;
  db.prepare('DELETE FROM record_attachments WHERE id = ?').run(id);
  return existing;
}

export function deleteAttachmentsForRecord(
  unitId: UnitId,
  recordType: RecordTableType,
  recordId: number,
): RecordAttachment[] {
  const rows = db
    .prepare(
      `SELECT id, unit_id as unitId, record_type as recordType, record_id as recordId,
       kind, label, url, stored_name as storedName, mime_type as mimeType,
       file_size as fileSize, uploaded_by as uploadedBy, created_at as createdAt
       FROM record_attachments WHERE unit_id = ? AND record_type = ? AND record_id = ?`,
    )
    .all(unitId, recordType, recordId) as RecordAttachment[];

  db.prepare(
    'DELETE FROM record_attachments WHERE unit_id = ? AND record_type = ? AND record_id = ?',
  ).run(unitId, recordType, recordId);

  return rows;
}

export function findEmployeeByNip(
  nip: string,
): (EmployeeUser & { namaNormalized: string }) | undefined {
  const row = db
    .prepare(
      `SELECT id, nip, nama, nama_normalized as namaNormalized, jabatan, created_at as createdAt
       FROM employees WHERE nip = ?`,
    )
    .get(normalizeNip(nip)) as
    | (Omit<EmployeeUser, 'role'> & { namaNormalized: string })
    | undefined;
  if (!row) return undefined;
  return { ...row, role: 'employee' };
}

export function createEmployee(input: {
  nip: string;
  nama: string;
  jabatan: string;
}): EmployeeUser {
  const cleanNip = normalizeNip(input.nip);
  const cleanNama = input.nama.trim().replace(/\s+/g, ' ');
  const cleanJabatan =
    input.jabatan.trim().replace(/\s+/g, ' ') || 'Staf Puskesmas Kebonagung';
  const now = new Date().toISOString();

  const result = db
    .prepare(
      `INSERT INTO employees (nip, nama, nama_normalized, jabatan, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(cleanNip, cleanNama, normalizeName(cleanNama), cleanJabatan, now);

  return {
    id: Number(result.lastInsertRowid),
    nip: cleanNip,
    nama: cleanNama,
    jabatan: cleanJabatan,
    role: 'employee',
    createdAt: now,
  };
}

export function listEmployees(): EmployeeUser[] {
  const rows = db
    .prepare(
      `SELECT id, nip, nama, jabatan, created_at as createdAt
       FROM employees ORDER BY created_at DESC`,
    )
    .all() as Array<Omit<EmployeeUser, 'role'>>;
  return rows.map((r) => ({ ...r, role: 'employee' }));
}

export function deleteEmployeeById(id: number): boolean {
  const result = db.prepare('DELETE FROM employees WHERE id = ?').run(id);
  return result.changes > 0;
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

const INITIAL_PORTAL_PASSWORD_HASH =
  '2a4ce6c7ef4d27ff21f9fb5485a4681e:be43c7ff3f4127fd94e4c8ea68601f6b8c3be7a8e173e3468691b25b8835b9d2ad002e3b2591ac64c5e85ba8c3f2f54000461cbac5b64377de48e9467dc9ed38';

export function seedDefaultPortalAccountIfNeeded(
  hashPassword: (password: string) => string,
): void {
  const sentinel = 'portal-default-account';
  const alreadySeeded = db
    .prepare('SELECT unit_id FROM seeded_units WHERE unit_id = ?')
    .get(sentinel);
  const existingCount = db
    .prepare('SELECT COUNT(*) as total FROM portal_accounts')
    .get() as { total: number };

  if (alreadySeeded || existingCount.total > 0) {
    db.prepare('INSERT OR IGNORE INTO seeded_units (unit_id) VALUES (?)').run(
      sentinel,
    );
    return;
  }

  const defaultUserId = normalizeUserId(
    process.env.DEFAULT_PORTAL_USER_ID || 'kebonagung.tu@gmail.com',
  );
  const envPassword = (process.env.DEFAULT_PORTAL_PASSWORD ?? '').trim();
  const passwordHash = envPassword
    ? hashPassword(envPassword)
    : INITIAL_PORTAL_PASSWORD_HASH;
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO portal_accounts
       (user_id, nama, jabatan, password_hash, is_primary, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)`,
    ).run(
      defaultUserId,
      'Tata Usaha Puskesmas Kebonagung',
      'Akses Portal Puskesmas Kebonagung',
      passwordHash,
      now,
      now,
    );
    db.prepare('INSERT OR IGNORE INTO seeded_units (unit_id) VALUES (?)').run(
      sentinel,
    );
  });
  tx();
}

export function findPortalAccountByUserId(
  userId: string,
): StoredPortalAccount | undefined {
  const row = db
    .prepare(
      `SELECT id, user_id as userId, nama, jabatan, password_hash as passwordHash,
       is_primary as isPrimary, created_at as createdAt, updated_at as updatedAt
       FROM portal_accounts WHERE user_id = ?`,
    )
    .get(normalizeUserId(userId)) as
    | (Omit<StoredPortalAccount, 'isPrimary'> & { isPrimary: number })
    | undefined;
  if (!row) return undefined;
  return { ...row, isPrimary: Boolean(row.isPrimary) };
}

export function findPortalAccountById(
  id: number,
): StoredPortalAccount | undefined {
  const row = db
    .prepare(
      `SELECT id, user_id as userId, nama, jabatan, password_hash as passwordHash,
       is_primary as isPrimary, created_at as createdAt, updated_at as updatedAt
       FROM portal_accounts WHERE id = ?`,
    )
    .get(id) as
    | (Omit<StoredPortalAccount, 'isPrimary'> & { isPrimary: number })
    | undefined;
  if (!row) return undefined;
  return { ...row, isPrimary: Boolean(row.isPrimary) };
}

export function listPortalAccounts(): PortalAccountSummary[] {
  const rows = db
    .prepare(
      `SELECT id, user_id as userId, nama, jabatan,
       is_primary as isPrimary, created_at as createdAt, updated_at as updatedAt
       FROM portal_accounts ORDER BY is_primary DESC, id ASC`,
    )
    .all() as Array<Omit<PortalAccountSummary, 'isPrimary'> & { isPrimary: number }>;
  return rows.map((r) => ({ ...r, isPrimary: Boolean(r.isPrimary) }));
}

export function createPortalAccount(input: {
  userId: string;
  nama: string;
  jabatan: string;
  passwordHash: string;
  isPrimary?: boolean;
}): PortalAccountSummary {
  const cleanUserId = normalizeUserId(input.userId);
  const cleanNama = input.nama.trim().replace(/\s+/g, ' ');
  const cleanJabatan =
    input.jabatan.trim().replace(/\s+/g, ' ') || 'Staf Puskesmas Kebonagung';
  const now = new Date().toISOString();
  const isPrimaryVal = input.isPrimary ? 1 : 0;

  const result = db
    .prepare(
      `INSERT INTO portal_accounts
       (user_id, nama, jabatan, password_hash, is_primary, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      cleanUserId,
      cleanNama,
      cleanJabatan,
      input.passwordHash,
      isPrimaryVal,
      now,
      now,
    );

  return {
    id: Number(result.lastInsertRowid),
    userId: cleanUserId,
    nama: cleanNama,
    jabatan: cleanJabatan,
    isPrimary: Boolean(isPrimaryVal),
    createdAt: now,
    updatedAt: now,
  };
}

export function updatePortalAccountById(
  id: number,
  input: {
    userId: string;
    nama: string;
    jabatan: string;
    passwordHash?: string;
  },
): PortalAccountSummary | undefined {
  const existing = findPortalAccountById(id);
  if (!existing) return undefined;

  const cleanUserId = normalizeUserId(input.userId);
  const cleanNama = input.nama.trim().replace(/\s+/g, ' ');
  const cleanJabatan =
    input.jabatan.trim().replace(/\s+/g, ' ') || existing.jabatan;
  const now = new Date().toISOString();

  if (input.passwordHash) {
    db.prepare(
      `UPDATE portal_accounts
       SET user_id = ?, nama = ?, jabatan = ?, password_hash = ?, updated_at = ?
       WHERE id = ?`,
    ).run(cleanUserId, cleanNama, cleanJabatan, input.passwordHash, now, id);
  } else {
    db.prepare(
      `UPDATE portal_accounts
       SET user_id = ?, nama = ?, jabatan = ?, updated_at = ?
       WHERE id = ?`,
    ).run(cleanUserId, cleanNama, cleanJabatan, now, id);
  }

  return {
    id,
    userId: cleanUserId,
    nama: cleanNama,
    jabatan: cleanJabatan,
    isPrimary: existing.isPrimary,
    createdAt: existing.createdAt,
    updatedAt: now,
  };
}

export function deletePortalAccountById(id: number): boolean {
  const result = db.prepare('DELETE FROM portal_accounts WHERE id = ?').run(id);
  return result.changes > 0;
}

export function getAdminCredential(): StoredAdminCredential | undefined {
  const row = db
    .prepare(
      `SELECT id, nip, user_id as userId, nama, password_hash as passwordHash,
       created_at as createdAt, updated_at as updatedAt
       FROM admin_credentials WHERE id = 1`,
    )
    .get() as StoredAdminCredential | undefined;
  if (!row) return undefined;
  return {
    ...row,
    userId: row.userId || normalizeUserId(row.nip),
    updatedAt: row.updatedAt || row.createdAt,
  };
}

export function findAdminCredentialByIdentifier(
  identifier: string,
): StoredAdminCredential | undefined {
  const claimed = getAdminCredential();
  if (!claimed) return undefined;
  const cleanId = normalizeUserId(identifier);
  const cleanNip = normalizeNip(identifier);
  if (
    cleanId === normalizeUserId(claimed.userId) ||
    cleanNip === normalizeNip(claimed.nip)
  ) {
    return claimed;
  }
  return undefined;
}

export function claimAdminCredential(input: {
  nip: string;
  userId: string;
  nama: string;
  passwordHash: string;
}): StoredAdminCredential | null {
  const cleanNip = normalizeNip(input.nip);
  const cleanUserId = normalizeUserId(input.userId);
  const cleanNama = input.nama.trim().replace(/\s+/g, ' ');
  const now = new Date().toISOString();

  try {
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO admin_credentials (id, nip, user_id, nama, password_hash, created_at, updated_at)
         VALUES (1, ?, ?, ?, ?, ?, ?)`,
      ).run(cleanNip, cleanUserId, cleanNama, input.passwordHash, now, now);
    });
    tx();
    return {
      id: 1,
      nip: cleanNip,
      userId: cleanUserId,
      nama: cleanNama,
      passwordHash: input.passwordHash,
      createdAt: now,
      updatedAt: now,
    };
  } catch {
    return null;
  }
}

export function updateAdminCredential(input: {
  nip: string;
  userId: string;
  nama: string;
  passwordHash?: string;
}): StoredAdminCredential | null {
  const existing = getAdminCredential();
  if (!existing) return null;

  const cleanNip = normalizeNip(input.nip);
  const cleanUserId = normalizeUserId(input.userId);
  const cleanNama = input.nama.trim().replace(/\s+/g, ' ');
  const now = new Date().toISOString();

  if (input.passwordHash) {
    db.prepare(
      `UPDATE admin_credentials
       SET nip = ?, user_id = ?, nama = ?, password_hash = ?, updated_at = ?
       WHERE id = 1`,
    ).run(cleanNip, cleanUserId, cleanNama, input.passwordHash, now);
  } else {
    db.prepare(
      `UPDATE admin_credentials
       SET nip = ?, user_id = ?, nama = ?, updated_at = ?
       WHERE id = 1`,
    ).run(cleanNip, cleanUserId, cleanNama, now);
  }

  return {
    id: 1,
    nip: cleanNip,
    userId: cleanUserId,
    nama: cleanNama,
    passwordHash: input.passwordHash ?? existing.passwordHash,
    createdAt: existing.createdAt,
    updatedAt: now,
  };
}


