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
        'Laporan Rapat Tinjauan Manajemen (RTM) & Evaluasi INM Semester II',
        'Laporan Mutu',
        '2026-11-28',
        'https://drive.google.com/drive/folders/puskesmas-kebonagung-mutu-laporan',
        'drg. Maya Puspitasari',
        'Notulensi RTM, analisis insiden keselamatan pasien, dan rencana perbaikan.',
      ],
      dataLink: [
        'Register Indikator Nasional Mutu (INM), PPI & Manajemen Risiko 2026',
        'Spreadsheet Mutu',
        '2026-12-03',
        'https://docs.google.com/spreadsheets/d/puskesmas-kebonagung-mutu-data',
        'Sekretariat Mutu',
        'Rekapitulasi bulanan 6 indikator INM dan FMEA unit berisiko tinggi.',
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


