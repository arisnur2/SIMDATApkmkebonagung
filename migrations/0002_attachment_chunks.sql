-- Tabel penyimpanan potongan berkas lampiran di D1 (digunakan saat R2 tidak diaktifkan)
CREATE TABLE IF NOT EXISTS record_attachment_chunks (
  attachment_id INTEGER NOT NULL,
  chunk_index INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (attachment_id, chunk_index)
);
