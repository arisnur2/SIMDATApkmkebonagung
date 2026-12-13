import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  claimAdminCredential,
  createEmployee,
  createPortalAccount,
  createRecordAttachment,
  db,
  deleteAttachmentById,
  deleteAttachmentsForRecord,
  deleteEmployeeById,
  deletePortalAccountById,
  findAdminCredentialByIdentifier,
  findEmployeeByNip,
  findPortalAccountById,
  findPortalAccountByUserId,
  getAdminCredential,
  getAttachmentById,
  getUnitRecords,
  getUnitSummaryStats,
  listEmployees,
  listPortalAccounts,
  normalizeName,
  normalizeNip,
  normalizeUserId,
  seedDefaultPortalAccountIfNeeded,
  updateAdminCredential,
  updatePortalAccountById,
} from './server/db.ts';
import {
  hashPasswordScrypt,
  issueSessionToken,
  requireAdmin,
  requireAuth,
  verifyConstantTimeText,
  verifyPasswordScrypt,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  PUSKESMAS_UNITS,
  UNIT_MAP,
  type RecordTableType,
  type UnitId,
} from './src/types.ts';

const PORT = 3000;
const app = express();
app.use(express.json({ limit: '1mb' }));

seedDefaultPortalAccountIfNeeded(hashPasswordScrypt);

const UPLOAD_DIR = path.resolve(process.cwd(), 'data', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const PHOTO_EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const DATA_FILE_ALLOWED_EXT = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.csv',
  '.ppt',
  '.pptx',
  '.txt',
  '.zip',
  '.json',
]);

const uploadMiddleware = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, UPLOAD_DIR);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeExt = /^[.][a-z0-9]{1,8}$/.test(ext) ? ext : '';
      cb(null, `${crypto.randomUUID()}${safeExt}`);
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function removeStoredFileSafely(storedName: string): void {
  if (!storedName) return;
  const resolved = path.resolve(UPLOAD_DIR, storedName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) return;
  try {
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // Ignore file cleanup errors
  }
}

function parentRecordExists(
  unitId: UnitId,
  recordType: RecordTableType,
  recordId: number,
): boolean {
  const table =
    recordType === 'general'
      ? 'unit_general_data'
      : recordType === 'capaian'
        ? 'unit_capaian_program'
        : 'unit_links';
  const row = db
    .prepare(`SELECT id FROM ${table} WHERE id = ? AND unit_id = ?`)
    .get(recordId, unitId) as { id: number } | undefined;
  return Boolean(row);
}

function isValidUnitId(value: string): value is UnitId {
  return Object.prototype.hasOwnProperty.call(UNIT_MAP, value);
}

function validateSafeUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isValidUserId(cleanUserId: string): boolean {
  return /^[a-z0-9._@+-]{3,100}$/.test(cleanUserId);
}

// --- Auth Routes (NIP / Nomor Identitas Karyawan & Nama Karyawan) ---

app.post('/api/auth/register', (req, res) => {
  const rawNip = sanitizeText(req.body?.nip, 40);
  const rawNama = sanitizeText(req.body?.nama, 120);
  const rawJabatan = sanitizeText(req.body?.jabatan, 100);

  const cleanNip = normalizeNip(rawNip);
  const cleanNama = rawNama.replace(/\s+/g, ' ');

  if (!/^[A-Z0-9._-]{5,30}$/.test(cleanNip)) {
    res.status(400).json({
      error:
        'NIP / Nomor Identitas Karyawan harus terdiri dari 5–30 karakter huruf/angka tanpa spasi.',
    });
    return;
  }

  if (cleanNama.length < 3) {
    res.status(400).json({
      error: 'Nama Karyawan wajib diisi minimal 3 karakter.',
    });
    return;
  }

  const existing = findEmployeeByNip(cleanNip);
  if (existing) {
    res.status(409).json({
      error:
        'NIP / Nomor Identitas Karyawan ini sudah terdaftar. Silakan gunakan menu Masuk.',
    });
    return;
  }

  const employee = createEmployee({
    nip: cleanNip,
    nama: cleanNama,
    jabatan: rawJabatan || 'Staf Puskesmas Kebonagung',
  });
  const token = issueSessionToken(employee);
  res.status(201).json({ user: employee, token });
});

app.post('/api/auth/login', (req, res) => {
  const rawNip = sanitizeText(req.body?.nip, 40);
  const rawNama = sanitizeText(req.body?.nama, 120);

  const cleanNip = normalizeNip(rawNip);
  const normalizedNama = normalizeName(rawNama);

  if (!cleanNip || !normalizedNama) {
    res.status(400).json({
      error: 'Harap masukkan NIP / Nomor Identitas Karyawan dan Nama Karyawan.',
    });
    return;
  }

  const existing = findEmployeeByNip(cleanNip);
  if (!existing) {
    res.status(404).json({
      error:
        'NIP / Nomor Identitas Karyawan belum terdaftar. Silakan lakukan Pendaftaran terlebih dahulu.',
      code: 'NIP_NOT_FOUND',
    });
    return;
  }

  if (existing.namaNormalized !== normalizedNama) {
    res.status(401).json({
      error:
        'Nama Karyawan tidak sesuai dengan data NIP yang terdaftar. Periksa kembali penulisan nama Anda.',
    });
    return;
  }

  const user = {
    id: existing.id,
    nip: existing.nip,
    nama: existing.nama,
    jabatan: existing.jabatan,
    role: 'employee' as const,
    authType: 'employee' as const,
    createdAt: existing.createdAt,
  };
  const token = issueSessionToken(user);
  res.json({ user, token });
});

app.post('/api/auth/login-credentials', (req, res) => {
  const rawUserId = sanitizeText(req.body?.userId, 120);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const cleanUserId = normalizeUserId(rawUserId);

  if (!cleanUserId || !password) {
    res.status(400).json({
      error: 'Harap masukkan User ID dan Password.',
    });
    return;
  }

  const account = findPortalAccountByUserId(cleanUserId);
  if (!account || !verifyPasswordScrypt(password, account.passwordHash)) {
    res.status(401).json({
      error: 'User ID atau Password tidak sesuai. Periksa kembali data masuk Anda.',
    });
    return;
  }

  const user = {
    id: account.id,
    nip: account.userId,
    userId: account.userId,
    nama: account.nama,
    jabatan: account.jabatan,
    role: 'employee' as const,
    authType: 'portal' as const,
    createdAt: account.createdAt,
  };
  const token = issueSessionToken(user, account.updatedAt);
  res.json({ user, token });
});

// --- Admin Auth Routes ---

app.get('/api/auth/admin/status', (_req, res) => {
  const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
  if (envPasscode.length > 0) {
    res.json({ configured: true, mode: 'env' });
    return;
  }
  const claimed = getAdminCredential();
  if (claimed) {
    res.json({ configured: true, mode: 'claimed' });
    return;
  }
  res.json({ configured: false, mode: 'unclaimed' });
});

app.post('/api/auth/admin/claim', (req, res) => {
  const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
  if (envPasscode.length > 0) {
    res.status(409).json({
      error:
        'Passcode Admin sudah dikonfigurasi melalui pengaturan Secrets server. Gunakan menu Login Admin.',
    });
    return;
  }

  const existing = getAdminCredential();
  if (existing) {
    res.status(409).json({
      error:
        'Akun Admin sudah diaktifkan sebelumnya. Gunakan kata sandi Admin untuk masuk.',
    });
    return;
  }

  const rawIdentifier = sanitizeText(
    req.body?.userId || req.body?.nip,
    120,
  );
  const rawNama = sanitizeText(req.body?.nama, 120);
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';

  const cleanUserId = normalizeUserId(rawIdentifier);
  const cleanNip = normalizeNip(rawIdentifier);
  const cleanNama = rawNama.replace(/\s+/g, ' ');

  if (!isValidUserId(cleanUserId)) {
    res.status(400).json({
      error:
        'User ID / NIP Admin harus terdiri dari 3–100 karakter tanpa spasi (huruf, angka, titik, @, garis bawah, atau tanda hubung).',
    });
    return;
  }

  if (cleanNama.length < 3) {
    res.status(400).json({ error: 'Nama Admin wajib diisi minimal 3 karakter.' });
    return;
  }

  if (passcode.length < 8 || passcode.length > 128) {
    res.status(400).json({
      error: 'Kata sandi Admin harus terdiri dari 8–128 karakter.',
    });
    return;
  }

  const passwordHash = hashPasswordScrypt(passcode);
  const claimed = claimAdminCredential({
    nip: cleanNip,
    userId: cleanUserId,
    nama: cleanNama,
    passwordHash,
  });

  if (!claimed) {
    res.status(409).json({
      error: 'Akun Admin sudah diaktifkan. Silakan masuk menggunakan kata sandi Admin.',
    });
    return;
  }

  const adminUser = {
    id: 0,
    nip: claimed.nip,
    userId: claimed.userId,
    nama: claimed.nama,
    jabatan: 'Administrator Sistem',
    role: 'admin' as const,
    authType: 'admin' as const,
    createdAt: claimed.createdAt,
  };
  const token = issueSessionToken(adminUser, claimed.updatedAt);
  res.status(201).json({ user: adminUser, token });
});

app.post('/api/auth/admin/login', (req, res) => {
  const rawIdentifier = sanitizeText(
    req.body?.identifier || req.body?.userId || req.body?.nip,
    120,
  );
  const rawNama = sanitizeText(req.body?.nama, 120);
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';

  const cleanNip = normalizeNip(rawIdentifier);
  const cleanUserId = normalizeUserId(rawIdentifier);
  const cleanNama = rawNama.replace(/\s+/g, ' ');

  if (!passcode) {
    res.status(400).json({ error: 'Kata sandi Admin wajib diisi.' });
    return;
  }

  const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
  if (envPasscode.length > 0) {
    if (!verifyConstantTimeText(passcode, envPasscode)) {
      res.status(401).json({ error: 'Kata sandi Admin tidak sesuai.' });
      return;
    }

    const adminUser = {
      id: 0,
      nip: cleanNip || 'ADMIN-KEBONAGUNG',
      userId: cleanUserId || 'admin@kebonagung',
      nama: cleanNama || 'Administrator Puskesmas Kebonagung',
      jabatan: 'Administrator Sistem',
      role: 'admin' as const,
      authType: 'admin' as const,
      createdAt: new Date().toISOString(),
    };
    const token = issueSessionToken(adminUser);
    res.json({ user: adminUser, token });
    return;
  }

  const claimed = getAdminCredential();
  if (!claimed) {
    res.status(404).json({
      error:
        'Akun Admin belum diaktifkan. Silakan lengkapi form aktivasi Admin pertama kali.',
      code: 'ADMIN_UNCLAIMED',
    });
    return;
  }

  if (!rawIdentifier || !findAdminCredentialByIdentifier(rawIdentifier)) {
    res.status(401).json({
      error: 'User ID / NIP atau Kata Sandi Admin tidak sesuai.',
    });
    return;
  }

  if (cleanNama && normalizeName(cleanNama) !== normalizeName(claimed.nama)) {
    res.status(401).json({
      error: 'User ID / NIP atau Kata Sandi Admin tidak sesuai.',
    });
    return;
  }

  if (!verifyPasswordScrypt(passcode, claimed.passwordHash)) {
    res.status(401).json({
      error: 'User ID / NIP atau Kata Sandi Admin tidak sesuai.',
    });
    return;
  }

  const adminUser = {
    id: 0,
    nip: claimed.nip,
    userId: claimed.userId,
    nama: claimed.nama,
    jabatan: 'Administrator Sistem',
    role: 'admin' as const,
    authType: 'admin' as const,
    createdAt: claimed.createdAt,
  };
  const token = issueSessionToken(adminUser, claimed.updatedAt);
  res.json({ user: adminUser, token });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

// --- Admin Portal Credentials & Admin Account Management Routes ---

app.get('/api/admin/portal-accounts', requireAuth, requireAdmin, (_req, res) => {
  res.json({ accounts: listPortalAccounts() });
});

app.post('/api/admin/portal-accounts', requireAuth, requireAdmin, (req, res) => {
  const rawUserId = sanitizeText(req.body?.userId, 120);
  const rawNama = sanitizeText(req.body?.nama, 120);
  const rawJabatan = sanitizeText(req.body?.jabatan, 100);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  const cleanUserId = normalizeUserId(rawUserId);
  const cleanNama = rawNama.replace(/\s+/g, ' ');

  if (!isValidUserId(cleanUserId)) {
    res.status(400).json({
      error:
        'User ID harus terdiri dari 3–100 karakter tanpa spasi (huruf, angka, titik, @, _, atau -).',
    });
    return;
  }

  if (cleanNama.length < 2) {
    res.status(400).json({ error: 'Nama akun wajib diisi minimal 2 karakter.' });
    return;
  }

  if (password.length < 8 || password.length > 128) {
    res.status(400).json({
      error: 'Password harus terdiri dari 8–128 karakter.',
    });
    return;
  }

  if (findPortalAccountByUserId(cleanUserId)) {
    res.status(409).json({ error: 'User ID ini sudah digunakan oleh akun lain.' });
    return;
  }

  const created = createPortalAccount({
    userId: cleanUserId,
    nama: cleanNama,
    jabatan: rawJabatan || 'Staf Puskesmas Kebonagung',
    passwordHash: hashPasswordScrypt(password),
    isPrimary: false,
  });
  res.status(201).json({ account: created });
});

app.put(
  '/api/admin/portal-accounts/:id',
  requireAuth,
  requireAdmin,
  (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID akun tidak valid.' });
      return;
    }

    const existing = findPortalAccountById(id);
    if (!existing) {
      res.status(404).json({ error: 'Akun login tidak ditemukan.' });
      return;
    }

    const rawUserId = sanitizeText(req.body?.userId, 120);
    const rawNama = sanitizeText(req.body?.nama, 120) || existing.nama;
    const rawJabatan = sanitizeText(req.body?.jabatan, 100) || existing.jabatan;
    const newPassword =
      typeof req.body?.password === 'string' ? req.body.password : '';

    const cleanUserId = normalizeUserId(rawUserId);
    const cleanNama = rawNama.replace(/\s+/g, ' ');

    if (!isValidUserId(cleanUserId)) {
      res.status(400).json({
        error:
          'User ID harus terdiri dari 3–100 karakter tanpa spasi (huruf, angka, titik, @, _, atau -).',
      });
      return;
    }

    if (cleanNama.length < 2) {
      res.status(400).json({ error: 'Nama akun wajib diisi minimal 2 karakter.' });
      return;
    }

    if (newPassword.length > 0 && (newPassword.length < 8 || newPassword.length > 128)) {
      res.status(400).json({
        error: 'Password baru harus terdiri dari 8–128 karakter.',
      });
      return;
    }

    const duplicate = findPortalAccountByUserId(cleanUserId);
    if (duplicate && duplicate.id !== id) {
      res.status(409).json({ error: 'User ID sudah digunakan oleh akun lain.' });
      return;
    }

    const updated = updatePortalAccountById(id, {
      userId: cleanUserId,
      nama: cleanNama,
      jabatan: rawJabatan,
      passwordHash: newPassword ? hashPasswordScrypt(newPassword) : undefined,
    });

    res.json({ account: updated });
  },
);

app.delete(
  '/api/admin/portal-accounts/:id',
  requireAuth,
  requireAdmin,
  (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID akun tidak valid.' });
      return;
    }

    const allAccounts = listPortalAccounts();
    if (allAccounts.length <= 1) {
      res.status(400).json({
        error: 'Minimal satu akun User ID harus tetap tersedia untuk login.',
      });
      return;
    }

    const deleted = deletePortalAccountById(id);
    if (!deleted) {
      res.status(404).json({ error: 'Akun login tidak ditemukan.' });
      return;
    }
    res.json({ deleted: true });
  },
);

app.get(
  '/api/admin/admin-account',
  requireAuth,
  requireAdmin,
  (req: AuthenticatedRequest, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
    if (envPasscode.length > 0) {
      res.json({
        account: {
          mode: 'env',
          nip: req.user?.nip || 'ADMIN-KEBONAGUNG',
          userId: req.user?.userId || 'admin@kebonagung',
          nama: req.user?.nama || 'Administrator Puskesmas Kebonagung',
          updatedAt: req.user?.createdAt || new Date().toISOString(),
        },
      });
      return;
    }

    const claimed = getAdminCredential();
    if (!claimed) {
      res.status(404).json({ error: 'Akun Admin belum diaktifkan.' });
      return;
    }

    res.json({
      account: {
        mode: 'claimed',
        nip: claimed.nip,
        userId: claimed.userId,
        nama: claimed.nama,
        updatedAt: claimed.updatedAt,
      },
    });
  },
);

app.put(
  '/api/admin/admin-account',
  requireAuth,
  requireAdmin,
  (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
    if (envPasscode.length > 0) {
      res.status(409).json({
        error:
          'Kredensial Admin dikunci melalui konfigurasi ADMIN_PASSCODE server.',
      });
      return;
    }

    const claimed = getAdminCredential();
    if (!claimed) {
      res.status(404).json({ error: 'Akun Admin belum diaktifkan.' });
      return;
    }

    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    if (!currentPassword || !verifyPasswordScrypt(currentPassword, claimed.passwordHash)) {
      res.status(401).json({ error: 'Password Admin saat ini tidak sesuai.' });
      return;
    }

    const rawUserId = sanitizeText(req.body?.userId, 120);
    const rawNip = sanitizeText(req.body?.nip, 120) || rawUserId;
    const rawNama = sanitizeText(req.body?.nama, 120) || claimed.nama;
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    const cleanUserId = normalizeUserId(rawUserId);
    const cleanNip = normalizeNip(rawNip);
    const cleanNama = rawNama.replace(/\s+/g, ' ');

    if (!isValidUserId(cleanUserId)) {
      res.status(400).json({
        error:
          'User ID Admin harus terdiri dari 3–100 karakter tanpa spasi (huruf, angka, titik, @, _, atau -).',
      });
      return;
    }

    if (cleanNama.length < 3) {
      res.status(400).json({ error: 'Nama Admin wajib diisi minimal 3 karakter.' });
      return;
    }

    if (newPassword.length > 0 && (newPassword.length < 8 || newPassword.length > 128)) {
      res.status(400).json({
        error: 'Password Admin baru harus terdiri dari 8–128 karakter.',
      });
      return;
    }

    const updated = updateAdminCredential({
      nip: cleanNip,
      userId: cleanUserId,
      nama: cleanNama,
      passwordHash: newPassword ? hashPasswordScrypt(newPassword) : undefined,
    });

    if (!updated) {
      res.status(500).json({ error: 'Gagal memperbarui kredensial Admin.' });
      return;
    }

    const adminUser = {
      id: 0,
      nip: updated.nip,
      userId: updated.userId,
      nama: updated.nama,
      jabatan: 'Administrator Sistem',
      role: 'admin' as const,
      authType: 'admin' as const,
      createdAt: updated.createdAt,
    };
    const token = issueSessionToken(adminUser, updated.updatedAt);

    res.json({
      account: {
        mode: 'claimed',
        nip: updated.nip,
        userId: updated.userId,
        nama: updated.nama,
        updatedAt: updated.updatedAt,
      },
      user: adminUser,
      token,
    });
  },
);

// --- Admin Employee Management Routes ---

app.get('/api/admin/employees', requireAuth, requireAdmin, (_req, res) => {
  res.json({ employees: listEmployees() });
});

app.post('/api/admin/employees', requireAuth, requireAdmin, (req, res) => {
  const rawNip = sanitizeText(req.body?.nip, 40);
  const rawNama = sanitizeText(req.body?.nama, 120);
  const rawJabatan = sanitizeText(req.body?.jabatan, 100);

  const cleanNip = normalizeNip(rawNip);
  const cleanNama = rawNama.replace(/\s+/g, ' ');

  if (!/^[A-Z0-9._-]{5,30}$/.test(cleanNip)) {
    res.status(400).json({
      error:
        'NIP / Nomor Identitas Karyawan harus terdiri dari 5–30 karakter huruf/angka tanpa spasi.',
    });
    return;
  }

  if (cleanNama.length < 3) {
    res.status(400).json({ error: 'Nama Karyawan wajib diisi minimal 3 karakter.' });
    return;
  }

  if (findEmployeeByNip(cleanNip)) {
    res.status(409).json({ error: 'NIP / Nomor Identitas Karyawan sudah terdaftar.' });
    return;
  }

  const created = createEmployee({
    nip: cleanNip,
    nama: cleanNama,
    jabatan: rawJabatan || 'Staf Puskesmas Kebonagung',
  });
  res.status(201).json({ employee: created });
});

app.delete(
  '/api/admin/employees/:id',
  requireAuth,
  requireAdmin,
  (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID karyawan tidak valid.' });
      return;
    }
    const deleted = deleteEmployeeById(id);
    if (!deleted) {
      res.status(404).json({ error: 'Data karyawan tidak ditemukan.' });
      return;
    }
    res.json({ deleted: true });
  },
);


// --- Puskesmas Kebonagung Database Routes ---

app.get('/api/overview', requireAuth, (_req, res) => {
  const stats = getUnitSummaryStats();
  const employeeCountRow = db
    .prepare('SELECT COUNT(*) as total FROM employees')
    .get() as { total: number };
  res.json({
    units: PUSKESMAS_UNITS,
    stats,
    employeeCount: employeeCountRow.total,
  });
});

app.get('/api/units/:unitId', requireAuth, (req, res) => {
  const unitId = String(req.params.unitId ?? '');
  if (!isValidUnitId(unitId)) {
    res.status(404).json({ error: 'Unit atau program tidak ditemukan.' });
    return;
  }
  const records = getUnitRecords(unitId);
  res.json({
    unit: UNIT_MAP[unitId],
    ...records,
  });
});

// a. Data Umum CRUD
app.post(
  '/api/units/:unitId/general',
  requireAuth,
  (req: AuthenticatedRequest, res) => {
    const unitId = String(req.params.unitId ?? '');
    if (!isValidUnitId(unitId)) {
      res.status(404).json({ error: 'Unit tidak ditemukan.' });
      return;
    }

    const kodeDokumen = sanitizeText(req.body?.kodeDokumen, 40) || `DOC-${Date.now().toString().slice(-5)}`;
    const judul = sanitizeText(req.body?.judul, 180);
    const penanggungJawab = sanitizeText(req.body?.penanggungJawab, 120);
    const nipPj = sanitizeText(req.body?.nipPj, 40);
    const periode = sanitizeText(req.body?.periode, 60);
    const sasaran = sanitizeText(req.body?.sasaran, 180);
    const ringkasan = sanitizeText(req.body?.ringkasan, 1000);
    const statusRaw = sanitizeText(req.body?.status, 30);
    const status =
      statusRaw === 'Dalam Review' || statusRaw === 'Arsip' ? statusRaw : 'Aktif';

    if (!judul || !penanggungJawab || !periode) {
      res.status(400).json({
        error: 'Judul, Penanggung Jawab, dan Periode Data Umum wajib diisi.',
      });
      return;
    }

    const now = new Date().toISOString();
    const updatedBy = `${req.user!.nama} (${req.user!.nip})`;

    const info = db
      .prepare(
        `INSERT INTO unit_general_data
        (unit_id, kode_dokumen, judul, penanggung_jawab, nip_pj, periode, sasaran, ringkasan, status, updated_by, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        unitId,
        kodeDokumen,
        judul,
        penanggungJawab,
        nipPj,
        periode,
        sasaran,
        ringkasan,
        status,
        updatedBy,
        now,
      );

    res.status(201).json({ id: Number(info.lastInsertRowid) });
  },
);

app.put(
  '/api/units/:unitId/general/:id',
  requireAuth,
  (req: AuthenticatedRequest, res) => {
    const unitId = String(req.params.unitId ?? '');
    const recordId = Number(req.params.id);
    if (!isValidUnitId(unitId) || !Number.isInteger(recordId) || recordId <= 0) {
      res.status(400).json({ error: 'Parameter tidak valid.' });
      return;
    }

    const kodeDokumen = sanitizeText(req.body?.kodeDokumen, 40);
    const judul = sanitizeText(req.body?.judul, 180);
    const penanggungJawab = sanitizeText(req.body?.penanggungJawab, 120);
    const nipPj = sanitizeText(req.body?.nipPj, 40);
    const periode = sanitizeText(req.body?.periode, 60);
    const sasaran = sanitizeText(req.body?.sasaran, 180);
    const ringkasan = sanitizeText(req.body?.ringkasan, 1000);
    const statusRaw = sanitizeText(req.body?.status, 30);
    const status =
      statusRaw === 'Dalam Review' || statusRaw === 'Arsip' ? statusRaw : 'Aktif';

    if (!judul || !penanggungJawab || !periode) {
      res.status(400).json({
        error: 'Judul, Penanggung Jawab, dan Periode Data Umum wajib diisi.',
      });
      return;
    }

    const now = new Date().toISOString();
    const updatedBy = `${req.user!.nama} (${req.user!.nip})`;

    const result = db
      .prepare(
        `UPDATE unit_general_data
         SET kode_dokumen = ?, judul = ?, penanggung_jawab = ?, nip_pj = ?,
             periode = ?, sasaran = ?, ringkasan = ?, status = ?, updated_by = ?, updated_at = ?
         WHERE id = ? AND unit_id = ?`,
      )
      .run(
        kodeDokumen,
        judul,
        penanggungJawab,
        nipPj,
        periode,
        sasaran,
        ringkasan,
        status,
        updatedBy,
        now,
        recordId,
        unitId,
      );

    if (result.changes === 0) {
      res.status(404).json({ error: 'Data umum tidak ditemukan.' });
      return;
    }
    res.json({ updated: true });
  },
);

app.delete('/api/units/:unitId/general/:id', requireAuth, (req, res) => {
  const unitId = String(req.params.unitId ?? '');
  const recordId = Number(req.params.id);
  if (!isValidUnitId(unitId) || !Number.isInteger(recordId) || recordId <= 0) {
    res.status(400).json({ error: 'Parameter tidak valid.' });
    return;
  }

  const result = db
    .prepare('DELETE FROM unit_general_data WHERE id = ? AND unit_id = ?')
    .run(recordId, unitId);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Data umum tidak ditemukan.' });
    return;
  }
  const removedAttachments = deleteAttachmentsForRecord(
    unitId,
    'general',
    recordId,
  );
  for (const att of removedAttachments) {
    removeStoredFileSafely(att.storedName);
  }
  res.json({ deleted: true });
});

// b. Capaian Program CRUD
app.post(
  '/api/units/:unitId/capaian',
  requireAuth,
  (req: AuthenticatedRequest, res) => {
    const unitId = String(req.params.unitId ?? '');
    if (!isValidUnitId(unitId)) {
      res.status(404).json({ error: 'Unit tidak ditemukan.' });
      return;
    }

    const indikator = sanitizeText(req.body?.indikator, 200);
    const periode = sanitizeText(req.body?.periode, 60);
    const target = Number(req.body?.target);
    const realisasi = Number(req.body?.realisasi);
    const satuan = sanitizeText(req.body?.satuan, 30) || '%';
    const penanggungJawab = sanitizeText(req.body?.penanggungJawab, 120);
    const catatan = sanitizeText(req.body?.catatan, 600);

    if (
      !indikator ||
      !periode ||
      !penanggungJawab ||
      !Number.isFinite(target) ||
      target < 0 ||
      !Number.isFinite(realisasi) ||
      realisasi < 0
    ) {
      res.status(400).json({
        error:
          'Indikator, Periode, Penanggung Jawab, serta nilai Target & Realisasi valid wajib diisi.',
      });
      return;
    }

    const now = new Date().toISOString();
    const updatedBy = `${req.user!.nama} (${req.user!.nip})`;

    const info = db
      .prepare(
        `INSERT INTO unit_capaian_program
         (unit_id, indikator, periode, target, realisasi, satuan, penanggung_jawab, catatan, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        unitId,
        indikator,
        periode,
        target,
        realisasi,
        satuan,
        penanggungJawab,
        catatan,
        updatedBy,
        now,
      );

    res.status(201).json({ id: Number(info.lastInsertRowid) });
  },
);

app.put(
  '/api/units/:unitId/capaian/:id',
  requireAuth,
  (req: AuthenticatedRequest, res) => {
    const unitId = String(req.params.unitId ?? '');
    const recordId = Number(req.params.id);
    if (!isValidUnitId(unitId) || !Number.isInteger(recordId) || recordId <= 0) {
      res.status(400).json({ error: 'Parameter tidak valid.' });
      return;
    }

    const indikator = sanitizeText(req.body?.indikator, 200);
    const periode = sanitizeText(req.body?.periode, 60);
    const target = Number(req.body?.target);
    const realisasi = Number(req.body?.realisasi);
    const satuan = sanitizeText(req.body?.satuan, 30) || '%';
    const penanggungJawab = sanitizeText(req.body?.penanggungJawab, 120);
    const catatan = sanitizeText(req.body?.catatan, 600);

    if (
      !indikator ||
      !periode ||
      !penanggungJawab ||
      !Number.isFinite(target) ||
      target < 0 ||
      !Number.isFinite(realisasi) ||
      realisasi < 0
    ) {
      res.status(400).json({
        error: 'Data capaian program tidak lengkap atau nilai numerik tidak valid.',
      });
      return;
    }

    const now = new Date().toISOString();
    const updatedBy = `${req.user!.nama} (${req.user!.nip})`;

    const result = db
      .prepare(
        `UPDATE unit_capaian_program
         SET indikator = ?, periode = ?, target = ?, realisasi = ?, satuan = ?,
             penanggung_jawab = ?, catatan = ?, updated_by = ?, updated_at = ?
         WHERE id = ? AND unit_id = ?`,
      )
      .run(
        indikator,
        periode,
        target,
        realisasi,
        satuan,
        penanggungJawab,
        catatan,
        updatedBy,
        now,
        recordId,
        unitId,
      );

    if (result.changes === 0) {
      res.status(404).json({ error: 'Capaian program tidak ditemukan.' });
      return;
    }
    res.json({ updated: true });
  },
);

app.delete('/api/units/:unitId/capaian/:id', requireAuth, (req, res) => {
  const unitId = String(req.params.unitId ?? '');
  const recordId = Number(req.params.id);
  if (!isValidUnitId(unitId) || !Number.isInteger(recordId) || recordId <= 0) {
    res.status(400).json({ error: 'Parameter tidak valid.' });
    return;
  }

  const result = db
    .prepare('DELETE FROM unit_capaian_program WHERE id = ? AND unit_id = ?')
    .run(recordId, unitId);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Capaian program tidak ditemukan.' });
    return;
  }
  const removedAttachments = deleteAttachmentsForRecord(
    unitId,
    'capaian',
    recordId,
  );
  for (const att of removedAttachments) {
    removeStoredFileSafely(att.storedName);
  }
  res.json({ deleted: true });
});

// c. Link Laporan Kegiatan & d. Link Data Program CRUD
app.post(
  '/api/units/:unitId/links',
  requireAuth,
  (req: AuthenticatedRequest, res) => {
    const unitId = String(req.params.unitId ?? '');
    if (!isValidUnitId(unitId)) {
      res.status(404).json({ error: 'Unit tidak ditemukan.' });
      return;
    }

    const kind = req.body?.kind === 'data' ? 'data' : 'laporan';
    const judul = sanitizeText(req.body?.judul, 200);
    const kategori = sanitizeText(req.body?.kategori, 80);
    const tanggal = sanitizeText(req.body?.tanggal, 30);
    const rawUrl = sanitizeText(req.body?.url, 1000);
    const safeUrl = rawUrl ? validateSafeUrl(rawUrl) : '';
    const keterangan = sanitizeText(req.body?.keterangan, 600);

    if (!judul || !kategori || !tanggal || (rawUrl && !safeUrl)) {
      res.status(400).json({
        error:
          'Judul, Kategori, Tanggal wajib diisi. Jika mengisi tautan utama, gunakan URL valid (http:// atau https://).',
      });
      return;
    }

    const now = new Date().toISOString();
    const pengunggah = `${req.user!.nama} (${req.user!.nip})`;

    const info = db
      .prepare(
        `INSERT INTO unit_links
         (unit_id, kind, judul, kategori, tanggal, url, pengunggah, keterangan, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        unitId,
        kind,
        judul,
        kategori,
        tanggal,
        safeUrl ?? '',
        pengunggah,
        keterangan,
        now,
      );

    res.status(201).json({ id: Number(info.lastInsertRowid) });
  },
);

app.put(
  '/api/units/:unitId/links/:id',
  requireAuth,
  (req: AuthenticatedRequest, res) => {
    const unitId = String(req.params.unitId ?? '');
    const recordId = Number(req.params.id);
    if (!isValidUnitId(unitId) || !Number.isInteger(recordId) || recordId <= 0) {
      res.status(400).json({ error: 'Parameter tidak valid.' });
      return;
    }

    const judul = sanitizeText(req.body?.judul, 200);
    const kategori = sanitizeText(req.body?.kategori, 80);
    const tanggal = sanitizeText(req.body?.tanggal, 30);
    const rawUrl = sanitizeText(req.body?.url, 1000);
    const safeUrl = rawUrl ? validateSafeUrl(rawUrl) : '';
    const keterangan = sanitizeText(req.body?.keterangan, 600);

    if (!judul || !kategori || !tanggal || (rawUrl && !safeUrl)) {
      res.status(400).json({
        error:
          'Judul, Kategori, Tanggal wajib diisi. Jika mengisi tautan utama, gunakan URL valid (http:// atau https://).',
      });
      return;
    }

    const now = new Date().toISOString();
    const pengunggah = `${req.user!.nama} (${req.user!.nip})`;

    const result = db
      .prepare(
        `UPDATE unit_links
         SET judul = ?, kategori = ?, tanggal = ?, url = ?, pengunggah = ?,
             keterangan = ?, updated_at = ?
         WHERE id = ? AND unit_id = ?`,
      )
      .run(
        judul,
        kategori,
        tanggal,
        safeUrl ?? '',
        pengunggah,
        keterangan,
        now,
        recordId,
        unitId,
      );

    if (result.changes === 0) {
      res.status(404).json({ error: 'Tautan tidak ditemukan.' });
      return;
    }
    res.json({ updated: true });
  },
);

app.delete('/api/units/:unitId/links/:id', requireAuth, (req, res) => {
  const unitId = String(req.params.unitId ?? '');
  const recordId = Number(req.params.id);
  if (!isValidUnitId(unitId) || !Number.isInteger(recordId) || recordId <= 0) {
    res.status(400).json({ error: 'Parameter tidak valid.' });
    return;
  }

  const result = db
    .prepare('DELETE FROM unit_links WHERE id = ? AND unit_id = ?')
    .run(recordId, unitId);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Tautan tidak ditemukan.' });
    return;
  }
  const removedAttachments = deleteAttachmentsForRecord(
    unitId,
    'links',
    recordId,
  );
  for (const att of removedAttachments) {
    removeStoredFileSafely(att.storedName);
  }
  res.json({ deleted: true });
});

// --- Record Attachments Routes (Upload Data File, Upload Foto, Upload Tautan URL) ---

app.post(
  '/api/units/:unitId/attachments/upload',
  requireAuth,
  (req: AuthenticatedRequest, res) => {
    uploadMiddleware.single('file')(req, res, (uploadErr: unknown) => {
      if (uploadErr) {
        const msg =
          uploadErr instanceof Error
            ? uploadErr.message
            : 'Gagal mengunggah berkas.';
        res.status(400).json({ error: msg });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Berkas tidak ditemukan pada unggahan.' });
        return;
      }

      const unitId = String(req.params.unitId ?? '');
      const recordTypeRaw = sanitizeText(req.body?.recordType, 20);
      const recordId = Number(req.body?.recordId);
      const kind = req.body?.kind === 'photo' ? 'photo' : 'file';
      const label =
        sanitizeText(req.body?.label, 180) ||
        sanitizeText(file.originalname, 180) ||
        'Lampiran';

      if (
        !isValidUnitId(unitId) ||
        (recordTypeRaw !== 'general' &&
          recordTypeRaw !== 'capaian' &&
          recordTypeRaw !== 'links') ||
        !Number.isInteger(recordId) ||
        recordId <= 0
      ) {
        removeStoredFileSafely(file.filename);
        res.status(400).json({ error: 'Target entri lampiran tidak valid.' });
        return;
      }

      if (!parentRecordExists(unitId, recordTypeRaw, recordId)) {
        removeStoredFileSafely(file.filename);
        res.status(404).json({ error: 'Entri induk tidak ditemukan.' });
        return;
      }

      const ext = path.extname(file.originalname).toLowerCase();
      if (kind === 'photo') {
        const expectedExt = PHOTO_EXT_BY_MIME[file.mimetype.toLowerCase()];
        if (!expectedExt) {
          removeStoredFileSafely(file.filename);
          res.status(400).json({
            error:
              'Format foto harus berupa JPG, PNG, WEBP, atau GIF.',
          });
          return;
        }
      } else if (!DATA_FILE_ALLOWED_EXT.has(ext)) {
        removeStoredFileSafely(file.filename);
        res.status(400).json({
          error:
            'Format file data didukung: PDF, DOC/DOCX, XLS/XLSX, CSV, PPT/PPTX, TXT, ZIP, JSON.',
        });
        return;
      }

      const uploadedBy = `${req.user!.nama} (${req.user!.nip})`;
      const attachment = createRecordAttachment({
        unitId,
        recordType: recordTypeRaw,
        recordId,
        kind,
        label,
        url: '',
        storedName: file.filename,
        mimeType: file.mimetype || 'application/octet-stream',
        fileSize: file.size,
        uploadedBy,
      });

      res.status(201).json({ attachment });
    });
  },
);

app.post(
  '/api/units/:unitId/attachments/url',
  requireAuth,
  (req: AuthenticatedRequest, res) => {
    const unitId = String(req.params.unitId ?? '');
    const recordTypeRaw = sanitizeText(req.body?.recordType, 20);
    const recordId = Number(req.body?.recordId);
    const safeUrl = validateSafeUrl(String(req.body?.url ?? ''));
    const label = sanitizeText(req.body?.label, 180);

    if (
      !isValidUnitId(unitId) ||
      (recordTypeRaw !== 'general' &&
        recordTypeRaw !== 'capaian' &&
        recordTypeRaw !== 'links') ||
      !Number.isInteger(recordId) ||
      recordId <= 0 ||
      !safeUrl
    ) {
      res.status(400).json({
        error: 'Target entri dan URL valid (https:// atau http://) wajib diisi.',
      });
      return;
    }

    if (!parentRecordExists(unitId, recordTypeRaw, recordId)) {
      res.status(404).json({ error: 'Entri induk tidak ditemukan.' });
      return;
    }

    const uploadedBy = `${req.user!.nama} (${req.user!.nip})`;
    const attachment = createRecordAttachment({
      unitId,
      recordType: recordTypeRaw,
      recordId,
      kind: 'url',
      label: label || safeUrl,
      url: safeUrl,
      storedName: '',
      mimeType: 'text/uri-list',
      fileSize: 0,
      uploadedBy,
    });

    res.status(201).json({ attachment });
  },
);

app.get('/api/attachments/:id/content', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'ID lampiran tidak valid.' });
    return;
  }

  const att = getAttachmentById(id);
  if (!att || !att.storedName) {
    res.status(404).json({ error: 'Berkas lampiran tidak ditemukan.' });
    return;
  }

  const resolved = path.resolve(UPLOAD_DIR, att.storedName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Berkas fisik tidak ditemukan di server.' });
    return;
  }

  const safeDownloadName =
    att.label.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'lampiran';
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Type',
    att.mimeType || 'application/octet-stream',
  );
  if (att.kind === 'photo') {
    res.setHeader('Content-Disposition', 'inline');
  } else {
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeDownloadName}"`,
    );
  }
  res.sendFile(resolved);
});

app.delete('/api/attachments/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'ID lampiran tidak valid.' });
    return;
  }
  const removed = deleteAttachmentById(id);
  if (!removed) {
    res.status(404).json({ error: 'Lampiran tidak ditemukan.' });
    return;
  }
  removeStoredFileSafely(removed.storedName);
  res.json({ deleted: true });
});

// --- Gemini 4 Carbon High-Thinking Analysis Route ---
app.post('/api/ai/analyze', requireAuth, async (req: AuthenticatedRequest, res) => {
  const question = sanitizeText(req.body?.question, 2000);
  const scopeRaw = sanitizeText(req.body?.unitId, 60);

  if (!question) {
    res.status(400).json({ error: 'Pertanyaan atau topik analisis wajib diisi.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error: 'Konfigurasi layanan AI belum tersedia di server.',
    });
    return;
  }

  let contextPayload = '';
  if (scopeRaw !== 'all' && isValidUnitId(scopeRaw)) {
    const unit = UNIT_MAP[scopeRaw];
    const records = getUnitRecords(scopeRaw);
    contextPayload = JSON.stringify({ scope: unit.name, ...records }, null, 2);
  } else {
    const summary = getUnitSummaryStats();
    const allCapaian = db
      .prepare(
        `SELECT unit_id as unitId, indikator, periode, target, realisasi, satuan, catatan
         FROM unit_capaian_program ORDER BY unit_id, id DESC LIMIT 60`,
      )
      .all();
    contextPayload = JSON.stringify({ summary, allCapaian }, null, 2);
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-carbon',
      contents: `Berikut adalah data terkini dari database SIMDATA Puskesmas Kebonagung:\n\n${contextPayload}\n\nPermintaan analisis dari ${req.user!.nama} (${req.user!.jabatan}):\n${question}`,
      config: {
        systemInstruction:
          'Anda adalah Konsultan Manajemen Kesehatan Masyarakat & Tata Kelola Puskesmas Indonesia (ahli Integrasi Layanan Primer/ILP Kemenkes, BOK, UKM, Zona Integritas WBK/WBBM, dan Kepatuhan Pelayanan Publik Ombudsman). Berikan analisis mendalam, terstruktur, berbasis data yang diberikan, dalam Bahasa Indonesia yang formal dan aplikatif. Sertakan temuan kesenjangan (gap), akar masalah, dan langkah tindak lanjut konkret.',
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.HIGH,
        },
      },
    });

    res.json({
      analysis: response.text ?? 'Analisis tidak menghasilkan keluaran teks.',
      model: 'gemini-4-carbon',
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Gagal memproses analisis AI.';
    res.status(502).json({
      error: `Gagal menjalankan analisis mendalam: ${message}`,
    });
  }
});

// --- Vite / Static Serving ---
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIMDATA Puskesmas Kebonagung berjalan pada port ${PORT}`);
  });
}

startServer();
