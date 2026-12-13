-- Migrasi skema database D1 untuk SIMDATA Puskesmas Kebonagung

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
  user_id TEXT NOT NULL DEFAULT '',
  nama TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT ''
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

CREATE TABLE IF NOT EXISTS seeded_units (
  unit_id TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS system_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_general_unit ON unit_general_data(unit_id);
CREATE INDEX IF NOT EXISTS idx_capaian_unit ON unit_capaian_program(unit_id);
CREATE INDEX IF NOT EXISTS idx_links_unit_kind ON unit_links(unit_id, kind);
CREATE INDEX IF NOT EXISTS idx_attachments_record ON record_attachments(unit_id, record_type, record_id);
