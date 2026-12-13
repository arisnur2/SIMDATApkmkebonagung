import {
  PUSKESMAS_UNITS,
  UNIT_MAP,
  type EmployeeUser,
  type RecordAttachment,
  type RecordTableType,
  type UnitId,
} from '../src/types.ts';
import {
  getOrCreateSessionSecret,
  hashPasswordPbkdf2,
  issueSessionToken,
  verifyConstantTimeText,
  verifyPasswordPbkdf2,
  verifySessionToken,
} from './crypto.ts';
import {
  createRecordAttachment,
  deleteAttachmentChunks,
  deleteAttachmentsForRecord,
  ensureDatabaseReady,
  findEmployeeByNip,
  findPortalAccountById,
  findPortalAccountByUserId,
  getAdminCredential,
  getUnitRecords,
  getUnitSummaryStats,
  listPortalAccounts,
  normalizeName,
  normalizeNip,
  normalizeUserId,
  readAttachmentBytes,
  saveAttachmentChunks,
} from './db.ts';
import type { ExecutionContext, WorkerEnv } from './types.ts';

const MAX_UPLOAD_BYTES_R2 = 15 * 1024 * 1024;
const MAX_UPLOAD_BYTES_D1 = 10 * 1024 * 1024;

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

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function readJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isValidUnitId(value: string): value is UnitId {
  return Object.prototype.hasOwnProperty.call(UNIT_MAP, value);
}

function isValidUserId(cleanUserId: string): boolean {
  return /^[a-z0-9._@+-]{3,100}$/.test(cleanUserId);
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

function extractExtension(filename: string): string {
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx <= 0) return '';
  const ext = filename.slice(dotIdx).toLowerCase();
  return /^[.][a-z0-9]{1,8}$/.test(ext) ? ext : '';
}

async function requireAuth(
  request: Request,
  env: WorkerEnv,
  secret: string,
): Promise<{ user: EmployeeUser } | { errorResponse: Response }> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      errorResponse: jsonResponse(
        {
          error:
            'Sesi tidak ditemukan. Silakan masuk dengan User ID atau NIP dan Nama Karyawan.',
        },
        401,
      ),
    };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const user = await verifySessionToken(secret, env, token);
  if (!user) {
    return {
      errorResponse: jsonResponse(
        {
          error:
            'Sesi telah berakhir atau tidak valid. Silakan masuk kembali.',
        },
        401,
      ),
    };
  }

  return { user };
}

function requireAdmin(user: EmployeeUser): Response | null {
  if (user.role !== 'admin') {
    return jsonResponse(
      {
        error:
          'Akses ditolak. Hanya Administrator yang dapat melakukan tindakan ini.',
      },
      403,
    );
  }
  return null;
}

async function parentRecordExists(
  env: WorkerEnv,
  unitId: UnitId,
  recordType: RecordTableType,
  recordId: number,
): Promise<boolean> {
  const query =
    recordType === 'general'
      ? 'SELECT id FROM unit_general_data WHERE id = ? AND unit_id = ?'
      : recordType === 'capaian'
        ? 'SELECT id FROM unit_capaian_program WHERE id = ? AND unit_id = ?'
        : 'SELECT id FROM unit_links WHERE id = ? AND unit_id = ?';
  const row = await env.DB.prepare(query)
    .bind(recordId, unitId)
    .first<{ id: number }>();
  return Boolean(row);
}

async function removeR2Objects(
  env: WorkerEnv,
  keys: string[],
): Promise<void> {
  if (!env.UPLOADS_BUCKET) return;
  const validKeys = keys.filter((k) => k && k.startsWith('uploads/'));
  if (validKeys.length === 0) return;
  try {
    await env.UPLOADS_BUCKET.delete(validKeys);
  } catch {
    // Ignore storage cleanup failures
  }
}

async function handleApiRequest(
  request: Request,
  env: WorkerEnv,
): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();

  await ensureDatabaseReady(env);
  const sessionSecret = await getOrCreateSessionSecret(env);

  // --- Auth Routes ---

  if (pathname === '/api/auth/register' && method === 'POST') {
    const body = await readJsonBody(request);
    const cleanNip = normalizeNip(sanitizeText(body.nip, 40));
    const cleanNama = sanitizeText(body.nama, 120).replace(/\s+/g, ' ');
    const rawJabatan = sanitizeText(body.jabatan, 100);

    if (!/^[A-Z0-9._-]{5,30}$/.test(cleanNip)) {
      return jsonResponse(
        {
          error:
            'NIP / Nomor Identitas Karyawan harus terdiri dari 5–30 karakter huruf/angka tanpa spasi.',
        },
        400,
      );
    }

    if (cleanNama.length < 3) {
      return jsonResponse(
        { error: 'Nama Karyawan wajib diisi minimal 3 karakter.' },
        400,
      );
    }

    const existing = await findEmployeeByNip(env.DB, cleanNip);
    if (existing) {
      return jsonResponse(
        {
          error:
            'NIP / Nomor Identitas Karyawan ini sudah terdaftar. Silakan gunakan menu Masuk.',
        },
        409,
      );
    }

    const cleanJabatan =
      rawJabatan.replace(/\s+/g, ' ') || 'Staf Puskesmas Kebonagung';
    const now = new Date().toISOString();
    const res = await env.DB.prepare(
      `INSERT INTO employees (nip, nama, nama_normalized, jabatan, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(cleanNip, cleanNama, normalizeName(cleanNama), cleanJabatan, now)
      .run();

    const employee: EmployeeUser = {
      id: Number(res.meta.last_row_id ?? 0),
      nip: cleanNip,
      nama: cleanNama,
      jabatan: cleanJabatan,
      role: 'employee',
      authType: 'employee',
      createdAt: now,
    };
    const token = await issueSessionToken(sessionSecret, employee);
    return jsonResponse({ user: employee, token }, 201);
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const body = await readJsonBody(request);
    const cleanNip = normalizeNip(sanitizeText(body.nip, 40));
    const normalizedNama = normalizeName(sanitizeText(body.nama, 120));

    if (!cleanNip || !normalizedNama) {
      return jsonResponse(
        {
          error:
            'Harap masukkan NIP / Nomor Identitas Karyawan dan Nama Karyawan.',
        },
        400,
      );
    }

    const existing = await findEmployeeByNip(env.DB, cleanNip);
    if (!existing) {
      return jsonResponse(
        {
          error:
            'NIP / Nomor Identitas Karyawan belum terdaftar. Silakan lakukan Pendaftaran terlebih dahulu.',
          code: 'NIP_NOT_FOUND',
        },
        404,
      );
    }

    if (existing.namaNormalized !== normalizedNama) {
      return jsonResponse(
        {
          error:
            'Nama Karyawan tidak sesuai dengan data NIP yang terdaftar. Periksa kembali penulisan nama Anda.',
        },
        401,
      );
    }

    const user: EmployeeUser = {
      id: existing.id,
      nip: existing.nip,
      nama: existing.nama,
      jabatan: existing.jabatan,
      role: 'employee',
      authType: 'employee',
      createdAt: existing.createdAt,
    };
    const token = await issueSessionToken(sessionSecret, user);
    return jsonResponse({ user, token });
  }

  if (pathname === '/api/auth/login-credentials' && method === 'POST') {
    const body = await readJsonBody(request);
    const cleanUserId = normalizeUserId(sanitizeText(body.userId, 120));
    const password = typeof body.password === 'string' ? body.password : '';

    if (!cleanUserId || !password) {
      return jsonResponse(
        { error: 'Harap masukkan User ID dan Password.' },
        400,
      );
    }

    const account = await findPortalAccountByUserId(env.DB, cleanUserId);
    if (
      !account ||
      !(await verifyPasswordPbkdf2(password, account.passwordHash))
    ) {
      return jsonResponse(
        {
          error:
            'User ID atau Password tidak sesuai. Periksa kembali data masuk Anda.',
        },
        401,
      );
    }

    const user: EmployeeUser = {
      id: account.id,
      nip: account.userId,
      userId: account.userId,
      nama: account.nama,
      jabatan: account.jabatan,
      role: 'employee',
      authType: 'portal',
      createdAt: account.createdAt,
    };
    const token = await issueSessionToken(
      sessionSecret,
      user,
      account.updatedAt,
    );
    return jsonResponse({ user, token });
  }

  // --- Admin Auth Routes ---

  if (pathname === '/api/auth/admin/status' && method === 'GET') {
    const envPasscode = (env.ADMIN_PASSCODE ?? '').trim();
    if (envPasscode.length > 0) {
      return jsonResponse({ configured: true, mode: 'env' });
    }
    const claimed = await getAdminCredential(env.DB);
    if (claimed) {
      return jsonResponse({ configured: true, mode: 'claimed' });
    }
    return jsonResponse({ configured: false, mode: 'unclaimed' });
  }

  if (pathname === '/api/auth/admin/claim' && method === 'POST') {
    const envPasscode = (env.ADMIN_PASSCODE ?? '').trim();
    if (envPasscode.length > 0) {
      return jsonResponse(
        {
          error:
            'Passcode Admin sudah dikonfigurasi melalui pengaturan Secrets server. Gunakan menu Login Admin.',
        },
        409,
      );
    }

    const existing = await getAdminCredential(env.DB);
    if (existing) {
      return jsonResponse(
        {
          error:
            'Akun Admin sudah diaktifkan sebelumnya. Gunakan kata sandi Admin untuk masuk.',
        },
        409,
      );
    }

    const body = await readJsonBody(request);
    const rawIdentifier = sanitizeText(body.userId || body.nip, 120);
    const cleanUserId = normalizeUserId(rawIdentifier);
    const cleanNip = normalizeNip(rawIdentifier);
    const cleanNama = sanitizeText(body.nama, 120).replace(/\s+/g, ' ');
    const passcode = typeof body.passcode === 'string' ? body.passcode : '';

    if (!isValidUserId(cleanUserId)) {
      return jsonResponse(
        {
          error:
            'User ID / NIP Admin harus terdiri dari 3–100 karakter tanpa spasi (huruf, angka, titik, @, garis bawah, atau tanda hubung).',
        },
        400,
      );
    }

    if (cleanNama.length < 3) {
      return jsonResponse(
        { error: 'Nama Admin wajib diisi minimal 3 karakter.' },
        400,
      );
    }

    if (passcode.length < 8 || passcode.length > 128) {
      return jsonResponse(
        { error: 'Kata sandi Admin harus terdiri dari 8–128 karakter.' },
        400,
      );
    }

    const passwordHash = await hashPasswordPbkdf2(passcode);
    const now = new Date().toISOString();

    const insertRes = await env.DB.prepare(
      `INSERT OR IGNORE INTO admin_credentials
       (id, nip, user_id, nama, password_hash, created_at, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(cleanNip, cleanUserId, cleanNama, passwordHash, now, now)
      .run();

    if ((insertRes.meta.changes ?? 0) === 0) {
      return jsonResponse(
        {
          error:
            'Akun Admin sudah diaktifkan. Silakan masuk menggunakan kata sandi Admin.',
        },
        409,
      );
    }

    const adminUser: EmployeeUser = {
      id: 0,
      nip: cleanNip,
      userId: cleanUserId,
      nama: cleanNama,
      jabatan: 'Administrator Sistem',
      role: 'admin',
      authType: 'admin',
      createdAt: now,
    };
    const token = await issueSessionToken(sessionSecret, adminUser, now);
    return jsonResponse({ user: adminUser, token }, 201);
  }

  if (pathname === '/api/auth/admin/login' && method === 'POST') {
    const body = await readJsonBody(request);
    const rawIdentifier = sanitizeText(
      body.identifier || body.userId || body.nip,
      120,
    );
    const cleanNip = normalizeNip(rawIdentifier);
    const cleanUserId = normalizeUserId(rawIdentifier);
    const cleanNama = sanitizeText(body.nama, 120).replace(/\s+/g, ' ');
    const passcode = typeof body.passcode === 'string' ? body.passcode : '';

    if (!passcode) {
      return jsonResponse({ error: 'Kata sandi Admin wajib diisi.' }, 400);
    }

    const envPasscode = (env.ADMIN_PASSCODE ?? '').trim();
    if (envPasscode.length > 0) {
      if (!(await verifyConstantTimeText(passcode, envPasscode))) {
        return jsonResponse({ error: 'Kata sandi Admin tidak sesuai.' }, 401);
      }

      const adminUser: EmployeeUser = {
        id: 0,
        nip: cleanNip || 'ADMIN-KEBONAGUNG',
        userId: cleanUserId || 'admin@kebonagung',
        nama: cleanNama || 'Administrator Puskesmas Kebonagung',
        jabatan: 'Administrator Sistem',
        role: 'admin',
        authType: 'admin',
        createdAt: new Date().toISOString(),
      };
      const token = await issueSessionToken(sessionSecret, adminUser);
      return jsonResponse({ user: adminUser, token });
    }

    const claimed = await getAdminCredential(env.DB);
    if (!claimed) {
      return jsonResponse(
        {
          error:
            'Akun Admin belum diaktifkan. Silakan lengkapi form aktivasi Admin pertama kali.',
          code: 'ADMIN_UNCLAIMED',
        },
        404,
      );
    }

    const identifierMatched =
      rawIdentifier &&
      (cleanUserId === normalizeUserId(claimed.userId) ||
        cleanNip === normalizeNip(claimed.nip));

    if (!identifierMatched) {
      return jsonResponse(
        { error: 'User ID / NIP atau Kata Sandi Admin tidak sesuai.' },
        401,
      );
    }

    if (cleanNama && normalizeName(cleanNama) !== normalizeName(claimed.nama)) {
      return jsonResponse(
        { error: 'User ID / NIP atau Kata Sandi Admin tidak sesuai.' },
        401,
      );
    }

    if (!(await verifyPasswordPbkdf2(passcode, claimed.passwordHash))) {
      return jsonResponse(
        { error: 'User ID / NIP atau Kata Sandi Admin tidak sesuai.' },
        401,
      );
    }

    const adminUser: EmployeeUser = {
      id: 0,
      nip: claimed.nip,
      userId: claimed.userId,
      nama: claimed.nama,
      jabatan: 'Administrator Sistem',
      role: 'admin',
      authType: 'admin',
      createdAt: claimed.createdAt,
    };
    const token = await issueSessionToken(
      sessionSecret,
      adminUser,
      claimed.updatedAt,
    );
    return jsonResponse({ user: adminUser, token });
  }

  // All remaining /api/* routes require authentication
  const auth = await requireAuth(request, env, sessionSecret);
  if ('errorResponse' in auth) {
    return auth.errorResponse;
  }
  const currentUser = auth.user;

  if (pathname === '/api/auth/me' && method === 'GET') {
    return jsonResponse({ user: currentUser });
  }

  // --- Admin Portal Accounts & Admin Account Routes ---

  if (pathname === '/api/admin/portal-accounts' && method === 'GET') {
    const denied = requireAdmin(currentUser);
    if (denied) return denied;
    const accounts = await listPortalAccounts(env.DB);
    return jsonResponse({ accounts });
  }

  if (pathname === '/api/admin/portal-accounts' && method === 'POST') {
    const denied = requireAdmin(currentUser);
    if (denied) return denied;

    const body = await readJsonBody(request);
    const cleanUserId = normalizeUserId(sanitizeText(body.userId, 120));
    const cleanNama = sanitizeText(body.nama, 120).replace(/\s+/g, ' ');
    const rawJabatan = sanitizeText(body.jabatan, 100);
    const password = typeof body.password === 'string' ? body.password : '';

    if (!isValidUserId(cleanUserId)) {
      return jsonResponse(
        {
          error:
            'User ID harus terdiri dari 3–100 karakter tanpa spasi (huruf, angka, titik, @, _, atau -).',
        },
        400,
      );
    }
    if (cleanNama.length < 2) {
      return jsonResponse(
        { error: 'Nama akun wajib diisi minimal 2 karakter.' },
        400,
      );
    }
    if (password.length < 8 || password.length > 128) {
      return jsonResponse(
        { error: 'Password harus terdiri dari 8–128 karakter.' },
        400,
      );
    }

    if (await findPortalAccountByUserId(env.DB, cleanUserId)) {
      return jsonResponse(
        { error: 'User ID ini sudah digunakan oleh akun lain.' },
        409,
      );
    }

    const passwordHash = await hashPasswordPbkdf2(password);
    const cleanJabatan =
      rawJabatan.replace(/\s+/g, ' ') || 'Staf Puskesmas Kebonagung';
    const now = new Date().toISOString();

    const res = await env.DB.prepare(
      `INSERT INTO portal_accounts
       (user_id, nama, jabatan, password_hash, is_primary, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)`,
    )
      .bind(cleanUserId, cleanNama, cleanJabatan, passwordHash, now, now)
      .run();

    return jsonResponse(
      {
        account: {
          id: Number(res.meta.last_row_id ?? 0),
          userId: cleanUserId,
          nama: cleanNama,
          jabatan: cleanJabatan,
          isPrimary: false,
          createdAt: now,
          updatedAt: now,
        },
      },
      201,
    );
  }

  const portalMatch = pathname.match(/^\/api\/admin\/portal-accounts\/(\d+)$/);
  if (portalMatch) {
    const denied = requireAdmin(currentUser);
    if (denied) return denied;
    const id = Number(portalMatch[1]);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonResponse({ error: 'ID akun tidak valid.' }, 400);
    }

    if (method === 'PUT') {
      const existing = await findPortalAccountById(env.DB, id);
      if (!existing) {
        return jsonResponse({ error: 'Akun login tidak ditemukan.' }, 404);
      }

      const body = await readJsonBody(request);
      const cleanUserId = normalizeUserId(sanitizeText(body.userId, 120));
      const cleanNama = (
        sanitizeText(body.nama, 120) || existing.nama
      ).replace(/\s+/g, ' ');
      const cleanJabatan =
        (sanitizeText(body.jabatan, 100) || existing.jabatan).replace(
          /\s+/g,
          ' ',
        );
      const newPassword =
        typeof body.password === 'string' ? body.password : '';

      if (!isValidUserId(cleanUserId)) {
        return jsonResponse(
          {
            error:
              'User ID harus terdiri dari 3–100 karakter tanpa spasi (huruf, angka, titik, @, _, atau -).',
          },
          400,
        );
      }
      if (cleanNama.length < 2) {
        return jsonResponse(
          { error: 'Nama akun wajib diisi minimal 2 karakter.' },
          400,
        );
      }
      if (
        newPassword.length > 0 &&
        (newPassword.length < 8 || newPassword.length > 128)
      ) {
        return jsonResponse(
          { error: 'Password baru harus terdiri dari 8–128 karakter.' },
          400,
        );
      }

      const duplicate = await findPortalAccountByUserId(env.DB, cleanUserId);
      if (duplicate && duplicate.id !== id) {
        return jsonResponse(
          { error: 'User ID sudah digunakan oleh akun lain.' },
          409,
        );
      }

      const now = new Date().toISOString();
      if (newPassword) {
        const passwordHash = await hashPasswordPbkdf2(newPassword);
        await env.DB.prepare(
          `UPDATE portal_accounts
           SET user_id = ?, nama = ?, jabatan = ?, password_hash = ?, updated_at = ?
           WHERE id = ?`,
        )
          .bind(cleanUserId, cleanNama, cleanJabatan, passwordHash, now, id)
          .run();
      } else {
        await env.DB.prepare(
          `UPDATE portal_accounts
           SET user_id = ?, nama = ?, jabatan = ?, updated_at = ?
           WHERE id = ?`,
        )
          .bind(cleanUserId, cleanNama, cleanJabatan, now, id)
          .run();
      }

      return jsonResponse({
        account: {
          id,
          userId: cleanUserId,
          nama: cleanNama,
          jabatan: cleanJabatan,
          isPrimary: existing.isPrimary,
          createdAt: existing.createdAt,
          updatedAt: now,
        },
      });
    }

    if (method === 'DELETE') {
      const allAccounts = await listPortalAccounts(env.DB);
      if (allAccounts.length <= 1) {
        return jsonResponse(
          {
            error:
              'Minimal satu akun User ID harus tetap tersedia untuk login.',
          },
          400,
        );
      }
      const delRes = await env.DB.prepare(
        'DELETE FROM portal_accounts WHERE id = ?',
      )
        .bind(id)
        .run();
      if ((delRes.meta.changes ?? 0) === 0) {
        return jsonResponse({ error: 'Akun login tidak ditemukan.' }, 404);
      }
      return jsonResponse({ deleted: true });
    }
  }

  if (pathname === '/api/admin/admin-account') {
    const denied = requireAdmin(currentUser);
    if (denied) return denied;

    if (method === 'GET') {
      const envPasscode = (env.ADMIN_PASSCODE ?? '').trim();
      if (envPasscode.length > 0) {
        return jsonResponse({
          account: {
            mode: 'env',
            nip: currentUser.nip || 'ADMIN-KEBONAGUNG',
            userId: currentUser.userId || 'admin@kebonagung',
            nama: currentUser.nama || 'Administrator Puskesmas Kebonagung',
            updatedAt: currentUser.createdAt || new Date().toISOString(),
          },
        });
      }

      const claimed = await getAdminCredential(env.DB);
      if (!claimed) {
        return jsonResponse({ error: 'Akun Admin belum diaktifkan.' }, 404);
      }

      return jsonResponse({
        account: {
          mode: 'claimed',
          nip: claimed.nip,
          userId: claimed.userId,
          nama: claimed.nama,
          updatedAt: claimed.updatedAt,
        },
      });
    }

    if (method === 'PUT') {
      const envPasscode = (env.ADMIN_PASSCODE ?? '').trim();
      if (envPasscode.length > 0) {
        return jsonResponse(
          {
            error:
              'Kredensial Admin dikunci melalui konfigurasi ADMIN_PASSCODE server.',
          },
          409,
        );
      }

      const claimed = await getAdminCredential(env.DB);
      if (!claimed) {
        return jsonResponse({ error: 'Akun Admin belum diaktifkan.' }, 404);
      }

      const body = await readJsonBody(request);
      const currentPassword =
        typeof body.currentPassword === 'string' ? body.currentPassword : '';
      if (
        !currentPassword ||
        !(await verifyPasswordPbkdf2(currentPassword, claimed.passwordHash))
      ) {
        return jsonResponse(
          { error: 'Password Admin saat ini tidak sesuai.' },
          401,
        );
      }

      const rawUserId = sanitizeText(body.userId, 120);
      const rawNip = sanitizeText(body.nip, 120) || rawUserId;
      const cleanUserId = normalizeUserId(rawUserId);
      const cleanNip = normalizeNip(rawNip);
      const cleanNama = (sanitizeText(body.nama, 120) || claimed.nama).replace(
        /\s+/g,
        ' ',
      );
      const newPassword =
        typeof body.newPassword === 'string' ? body.newPassword : '';

      if (!isValidUserId(cleanUserId)) {
        return jsonResponse(
          {
            error:
              'User ID Admin harus terdiri dari 3–100 karakter tanpa spasi (huruf, angka, titik, @, _, atau -).',
          },
          400,
        );
      }

      if (cleanNama.length < 3) {
        return jsonResponse(
          { error: 'Nama Admin wajib diisi minimal 3 karakter.' },
          400,
        );
      }

      if (
        newPassword.length > 0 &&
        (newPassword.length < 8 || newPassword.length > 128)
      ) {
        return jsonResponse(
          { error: 'Password Admin baru harus terdiri dari 8–128 karakter.' },
          400,
        );
      }

      const now = new Date().toISOString();
      if (newPassword) {
        const passwordHash = await hashPasswordPbkdf2(newPassword);
        await env.DB.prepare(
          `UPDATE admin_credentials
           SET nip = ?, user_id = ?, nama = ?, password_hash = ?, updated_at = ?
           WHERE id = 1`,
        )
          .bind(cleanNip, cleanUserId, cleanNama, passwordHash, now)
          .run();
      } else {
        await env.DB.prepare(
          `UPDATE admin_credentials
           SET nip = ?, user_id = ?, nama = ?, updated_at = ?
           WHERE id = 1`,
        )
          .bind(cleanNip, cleanUserId, cleanNama, now)
          .run();
      }

      const adminUser: EmployeeUser = {
        id: 0,
        nip: cleanNip,
        userId: cleanUserId,
        nama: cleanNama,
        jabatan: 'Administrator Sistem',
        role: 'admin',
        authType: 'admin',
        createdAt: claimed.createdAt,
      };
      const token = await issueSessionToken(sessionSecret, adminUser, now);

      return jsonResponse({
        account: {
          mode: 'claimed',
          nip: cleanNip,
          userId: cleanUserId,
          nama: cleanNama,
          updatedAt: now,
        },
        user: adminUser,
        token,
      });
    }
  }

  // --- Admin Employee Management Routes ---

  if (pathname === '/api/admin/employees' && method === 'GET') {
    const denied = requireAdmin(currentUser);
    if (denied) return denied;
    const res = await env.DB.prepare(
      `SELECT id, nip, nama, jabatan, created_at as createdAt
       FROM employees ORDER BY created_at DESC`,
    ).all<Omit<EmployeeUser, 'role'>>();
    return jsonResponse({
      employees: res.results.map((r) => ({ ...r, role: 'employee' as const })),
    });
  }

  if (pathname === '/api/admin/employees' && method === 'POST') {
    const denied = requireAdmin(currentUser);
    if (denied) return denied;

    const body = await readJsonBody(request);
    const cleanNip = normalizeNip(sanitizeText(body.nip, 40));
    const cleanNama = sanitizeText(body.nama, 120).replace(/\s+/g, ' ');
    const rawJabatan = sanitizeText(body.jabatan, 100);

    if (!/^[A-Z0-9._-]{5,30}$/.test(cleanNip)) {
      return jsonResponse(
        {
          error:
            'NIP / Nomor Identitas Karyawan harus terdiri dari 5–30 karakter huruf/angka tanpa spasi.',
        },
        400,
      );
    }
    if (cleanNama.length < 3) {
      return jsonResponse(
        { error: 'Nama Karyawan wajib diisi minimal 3 karakter.' },
        400,
      );
    }
    if (await findEmployeeByNip(env.DB, cleanNip)) {
      return jsonResponse(
        { error: 'NIP / Nomor Identitas Karyawan sudah terdaftar.' },
        409,
      );
    }

    const cleanJabatan =
      rawJabatan.replace(/\s+/g, ' ') || 'Staf Puskesmas Kebonagung';
    const now = new Date().toISOString();
    const res = await env.DB.prepare(
      `INSERT INTO employees (nip, nama, nama_normalized, jabatan, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(cleanNip, cleanNama, normalizeName(cleanNama), cleanJabatan, now)
      .run();

    return jsonResponse(
      {
        employee: {
          id: Number(res.meta.last_row_id ?? 0),
          nip: cleanNip,
          nama: cleanNama,
          jabatan: cleanJabatan,
          role: 'employee',
          createdAt: now,
        },
      },
      201,
    );
  }

  const empMatch = pathname.match(/^\/api\/admin\/employees\/(\d+)$/);
  if (empMatch && method === 'DELETE') {
    const denied = requireAdmin(currentUser);
    if (denied) return denied;
    const id = Number(empMatch[1]);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonResponse({ error: 'ID karyawan tidak valid.' }, 400);
    }
    const delRes = await env.DB.prepare('DELETE FROM employees WHERE id = ?')
      .bind(id)
      .run();
    if ((delRes.meta.changes ?? 0) === 0) {
      return jsonResponse({ error: 'Data karyawan tidak ditemukan.' }, 404);
    }
    return jsonResponse({ deleted: true });
  }

  // --- Puskesmas Kebonagung Database Routes ---

  if (pathname === '/api/overview' && method === 'GET') {
    const [stats, empCountRow] = await Promise.all([
      getUnitSummaryStats(env.DB),
      env.DB.prepare('SELECT COUNT(*) as total FROM employees').first<{
        total: number;
      }>(),
    ]);
    return jsonResponse({
      units: PUSKESMAS_UNITS,
      stats,
      employeeCount: empCountRow?.total ?? 0,
    });
  }

  const unitDetailMatch = pathname.match(/^\/api\/units\/([^/]+)$/);
  if (unitDetailMatch && method === 'GET') {
    const unitId = decodeURIComponent(unitDetailMatch[1]);
    if (!isValidUnitId(unitId)) {
      return jsonResponse(
        { error: 'Unit atau program tidak ditemukan.' },
        404,
      );
    }
    const records = await getUnitRecords(env.DB, unitId);
    return jsonResponse({ unit: UNIT_MAP[unitId], ...records });
  }

  // a. Data Umum CRUD
  const generalCollectionMatch = pathname.match(
    /^\/api\/units\/([^/]+)\/general$/,
  );
  if (generalCollectionMatch && method === 'POST') {
    const unitId = decodeURIComponent(generalCollectionMatch[1]);
    if (!isValidUnitId(unitId)) {
      return jsonResponse({ error: 'Unit tidak ditemukan.' }, 404);
    }

    const body = await readJsonBody(request);
    const kodeDokumen =
      sanitizeText(body.kodeDokumen, 40) ||
      `DOC-${Date.now().toString().slice(-5)}`;
    const judul = sanitizeText(body.judul, 180);
    const penanggungJawab = sanitizeText(body.penanggungJawab, 120);
    const nipPj = sanitizeText(body.nipPj, 40);
    const periode = sanitizeText(body.periode, 60);
    const sasaran = sanitizeText(body.sasaran, 180);
    const ringkasan = sanitizeText(body.ringkasan, 1000);
    const statusRaw = sanitizeText(body.status, 30);
    const status =
      statusRaw === 'Dalam Review' || statusRaw === 'Arsip'
        ? statusRaw
        : 'Aktif';

    if (!judul || !penanggungJawab || !periode) {
      return jsonResponse(
        {
          error:
            'Judul, Penanggung Jawab, dan Periode Data Umum wajib diisi.',
        },
        400,
      );
    }

    const now = new Date().toISOString();
    const updatedBy = `${currentUser.nama} (${currentUser.nip})`;
    const info = await env.DB.prepare(
      `INSERT INTO unit_general_data
       (unit_id, kode_dokumen, judul, penanggung_jawab, nip_pj, periode, sasaran, ringkasan, status, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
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
      )
      .run();

    return jsonResponse({ id: Number(info.meta.last_row_id ?? 0) }, 201);
  }

  const generalItemMatch = pathname.match(
    /^\/api\/units\/([^/]+)\/general\/(\d+)$/,
  );
  if (generalItemMatch) {
    const unitId = decodeURIComponent(generalItemMatch[1]);
    const recordId = Number(generalItemMatch[2]);
    if (!isValidUnitId(unitId) || !Number.isInteger(recordId) || recordId <= 0) {
      return jsonResponse({ error: 'Parameter tidak valid.' }, 400);
    }

    if (method === 'PUT') {
      const body = await readJsonBody(request);
      const kodeDokumen = sanitizeText(body.kodeDokumen, 40);
      const judul = sanitizeText(body.judul, 180);
      const penanggungJawab = sanitizeText(body.penanggungJawab, 120);
      const nipPj = sanitizeText(body.nipPj, 40);
      const periode = sanitizeText(body.periode, 60);
      const sasaran = sanitizeText(body.sasaran, 180);
      const ringkasan = sanitizeText(body.ringkasan, 1000);
      const statusRaw = sanitizeText(body.status, 30);
      const status =
        statusRaw === 'Dalam Review' || statusRaw === 'Arsip'
          ? statusRaw
          : 'Aktif';

      if (!judul || !penanggungJawab || !periode) {
        return jsonResponse(
          {
            error:
              'Judul, Penanggung Jawab, dan Periode Data Umum wajib diisi.',
          },
          400,
        );
      }

      const now = new Date().toISOString();
      const updatedBy = `${currentUser.nama} (${currentUser.nip})`;
      const res = await env.DB.prepare(
        `UPDATE unit_general_data
         SET kode_dokumen = ?, judul = ?, penanggung_jawab = ?, nip_pj = ?,
             periode = ?, sasaran = ?, ringkasan = ?, status = ?, updated_by = ?, updated_at = ?
         WHERE id = ? AND unit_id = ?`,
      )
        .bind(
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
        )
        .run();

      if ((res.meta.changes ?? 0) === 0) {
        return jsonResponse({ error: 'Data umum tidak ditemukan.' }, 404);
      }
      return jsonResponse({ updated: true });
    }

    if (method === 'DELETE') {
      const res = await env.DB.prepare(
        'DELETE FROM unit_general_data WHERE id = ? AND unit_id = ?',
      )
        .bind(recordId, unitId)
        .run();

      if ((res.meta.changes ?? 0) === 0) {
        return jsonResponse({ error: 'Data umum tidak ditemukan.' }, 404);
      }
      const removed = await deleteAttachmentsForRecord(
        env.DB,
        unitId,
        'general',
        recordId,
      );
      await removeR2Objects(
        env,
        removed.map((a) => a.storedName),
      );
      return jsonResponse({ deleted: true });
    }
  }

  // b. Capaian Program CRUD
  const capaianCollectionMatch = pathname.match(
    /^\/api\/units\/([^/]+)\/capaian$/,
  );
  if (capaianCollectionMatch && method === 'POST') {
    const unitId = decodeURIComponent(capaianCollectionMatch[1]);
    if (!isValidUnitId(unitId)) {
      return jsonResponse({ error: 'Unit tidak ditemukan.' }, 404);
    }

    const body = await readJsonBody(request);
    const indikator = sanitizeText(body.indikator, 200);
    const periode = sanitizeText(body.periode, 60);
    const target = Number(body.target);
    const realisasi = Number(body.realisasi);
    const satuan = sanitizeText(body.satuan, 30) || '%';
    const penanggungJawab = sanitizeText(body.penanggungJawab, 120);
    const catatan = sanitizeText(body.catatan, 600);

    if (
      !indikator ||
      !periode ||
      !penanggungJawab ||
      !Number.isFinite(target) ||
      target < 0 ||
      !Number.isFinite(realisasi) ||
      realisasi < 0
    ) {
      return jsonResponse(
        {
          error:
            'Indikator, Periode, Penanggung Jawab, serta nilai Target & Realisasi valid wajib diisi.',
        },
        400,
      );
    }

    const now = new Date().toISOString();
    const updatedBy = `${currentUser.nama} (${currentUser.nip})`;
    const info = await env.DB.prepare(
      `INSERT INTO unit_capaian_program
       (unit_id, indikator, periode, target, realisasi, satuan, penanggung_jawab, catatan, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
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
      )
      .run();

    return jsonResponse({ id: Number(info.meta.last_row_id ?? 0) }, 201);
  }

  const capaianItemMatch = pathname.match(
    /^\/api\/units\/([^/]+)\/capaian\/(\d+)$/,
  );
  if (capaianItemMatch) {
    const unitId = decodeURIComponent(capaianItemMatch[1]);
    const recordId = Number(capaianItemMatch[2]);
    if (!isValidUnitId(unitId) || !Number.isInteger(recordId) || recordId <= 0) {
      return jsonResponse({ error: 'Parameter tidak valid.' }, 400);
    }

    if (method === 'PUT') {
      const body = await readJsonBody(request);
      const indikator = sanitizeText(body.indikator, 200);
      const periode = sanitizeText(body.periode, 60);
      const target = Number(body.target);
      const realisasi = Number(body.realisasi);
      const satuan = sanitizeText(body.satuan, 30) || '%';
      const penanggungJawab = sanitizeText(body.penanggungJawab, 120);
      const catatan = sanitizeText(body.catatan, 600);

      if (
        !indikator ||
        !periode ||
        !penanggungJawab ||
        !Number.isFinite(target) ||
        target < 0 ||
        !Number.isFinite(realisasi) ||
        realisasi < 0
      ) {
        return jsonResponse(
          {
            error:
              'Data capaian program tidak lengkap atau nilai numerik tidak valid.',
          },
          400,
        );
      }

      const now = new Date().toISOString();
      const updatedBy = `${currentUser.nama} (${currentUser.nip})`;
      const res = await env.DB.prepare(
        `UPDATE unit_capaian_program
         SET indikator = ?, periode = ?, target = ?, realisasi = ?, satuan = ?,
             penanggung_jawab = ?, catatan = ?, updated_by = ?, updated_at = ?
         WHERE id = ? AND unit_id = ?`,
      )
        .bind(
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
        )
        .run();

      if ((res.meta.changes ?? 0) === 0) {
        return jsonResponse(
          { error: 'Capaian program tidak ditemukan.' },
          404,
        );
      }
      return jsonResponse({ updated: true });
    }

    if (method === 'DELETE') {
      const res = await env.DB.prepare(
        'DELETE FROM unit_capaian_program WHERE id = ? AND unit_id = ?',
      )
        .bind(recordId, unitId)
        .run();

      if ((res.meta.changes ?? 0) === 0) {
        return jsonResponse(
          { error: 'Capaian program tidak ditemukan.' },
          404,
        );
      }
      const removed = await deleteAttachmentsForRecord(
        env.DB,
        unitId,
        'capaian',
        recordId,
      );
      await removeR2Objects(
        env,
        removed.map((a) => a.storedName),
      );
      return jsonResponse({ deleted: true });
    }
  }

  // c & d. Links CRUD
  const linksCollectionMatch = pathname.match(/^\/api\/units\/([^/]+)\/links$/);
  if (linksCollectionMatch && method === 'POST') {
    const unitId = decodeURIComponent(linksCollectionMatch[1]);
    if (!isValidUnitId(unitId)) {
      return jsonResponse({ error: 'Unit tidak ditemukan.' }, 404);
    }

    const body = await readJsonBody(request);
    const kind = body.kind === 'data' ? 'data' : 'laporan';
    const judul = sanitizeText(body.judul, 200);
    const kategori = sanitizeText(body.kategori, 80);
    const tanggal = sanitizeText(body.tanggal, 30);
    const rawUrl = sanitizeText(body.url, 1000);
    const safeUrl = rawUrl ? validateSafeUrl(rawUrl) : '';
    const keterangan = sanitizeText(body.keterangan, 600);

    if (!judul || !kategori || !tanggal || (rawUrl && !safeUrl)) {
      return jsonResponse(
        {
          error:
            'Judul, Kategori, Tanggal wajib diisi. Jika mengisi tautan utama, gunakan URL valid (http:// atau https://).',
        },
        400,
      );
    }

    const now = new Date().toISOString();
    const pengunggah = `${currentUser.nama} (${currentUser.nip})`;
    const info = await env.DB.prepare(
      `INSERT INTO unit_links
       (unit_id, kind, judul, kategori, tanggal, url, pengunggah, keterangan, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        unitId,
        kind,
        judul,
        kategori,
        tanggal,
        safeUrl ?? '',
        pengunggah,
        keterangan,
        now,
      )
      .run();

    return jsonResponse({ id: Number(info.meta.last_row_id ?? 0) }, 201);
  }

  const linkItemMatch = pathname.match(
    /^\/api\/units\/([^/]+)\/links\/(\d+)$/,
  );
  if (linkItemMatch) {
    const unitId = decodeURIComponent(linkItemMatch[1]);
    const recordId = Number(linkItemMatch[2]);
    if (!isValidUnitId(unitId) || !Number.isInteger(recordId) || recordId <= 0) {
      return jsonResponse({ error: 'Parameter tidak valid.' }, 400);
    }

    if (method === 'PUT') {
      const body = await readJsonBody(request);
      const judul = sanitizeText(body.judul, 200);
      const kategori = sanitizeText(body.kategori, 80);
      const tanggal = sanitizeText(body.tanggal, 30);
      const rawUrl = sanitizeText(body.url, 1000);
      const safeUrl = rawUrl ? validateSafeUrl(rawUrl) : '';
      const keterangan = sanitizeText(body.keterangan, 600);

      if (!judul || !kategori || !tanggal || (rawUrl && !safeUrl)) {
        return jsonResponse(
          {
            error:
              'Judul, Kategori, Tanggal wajib diisi. Jika mengisi tautan utama, gunakan URL valid (http:// atau https://).',
          },
          400,
        );
      }

      const now = new Date().toISOString();
      const pengunggah = `${currentUser.nama} (${currentUser.nip})`;
      const res = await env.DB.prepare(
        `UPDATE unit_links
         SET judul = ?, kategori = ?, tanggal = ?, url = ?, pengunggah = ?,
             keterangan = ?, updated_at = ?
         WHERE id = ? AND unit_id = ?`,
      )
        .bind(
          judul,
          kategori,
          tanggal,
          safeUrl ?? '',
          pengunggah,
          keterangan,
          now,
          recordId,
          unitId,
        )
        .run();

      if ((res.meta.changes ?? 0) === 0) {
        return jsonResponse({ error: 'Tautan tidak ditemukan.' }, 404);
      }
      return jsonResponse({ updated: true });
    }

    if (method === 'DELETE') {
      const res = await env.DB.prepare(
        'DELETE FROM unit_links WHERE id = ? AND unit_id = ?',
      )
        .bind(recordId, unitId)
        .run();

      if ((res.meta.changes ?? 0) === 0) {
        return jsonResponse({ error: 'Tautan tidak ditemukan.' }, 404);
      }
      const removed = await deleteAttachmentsForRecord(
        env.DB,
        unitId,
        'links',
        recordId,
      );
      await removeR2Objects(
        env,
        removed.map((a) => a.storedName),
      );
      return jsonResponse({ deleted: true });
    }
  }

  // --- Record Attachments Routes (Cloudflare R2 + D1) ---

  const uploadMatch = pathname.match(
    /^\/api\/units\/([^/]+)\/attachments\/upload$/,
  );
  if (uploadMatch && method === 'POST') {
    const unitId = decodeURIComponent(uploadMatch[1]);
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return jsonResponse(
        { error: 'Gagal membaca data unggahan multipart.' },
        400,
      );
    }

    const fileEntry = formData.get('file');
    if (!fileEntry || typeof fileEntry === 'string') {
      return jsonResponse(
        { error: 'Berkas tidak ditemukan pada unggahan.' },
        400,
      );
    }

    const uploadedFile = fileEntry as unknown as File;
    const useR2 = Boolean(env.UPLOADS_BUCKET);
    const maxBytes = useR2 ? MAX_UPLOAD_BYTES_R2 : MAX_UPLOAD_BYTES_D1;
    if (uploadedFile.size <= 0 || uploadedFile.size > maxBytes) {
      return jsonResponse(
        {
          error: useR2
            ? 'Ukuran berkas harus antara 1 byte hingga 15 MB.'
            : 'Ukuran berkas harus antara 1 byte hingga 10 MB.',
        },
        400,
      );
    }

    const recordTypeRaw = sanitizeText(formData.get('recordType'), 20);
    const recordId = Number(formData.get('recordId'));
    const kind = formData.get('kind') === 'photo' ? 'photo' : 'file';
    const label =
      sanitizeText(formData.get('label'), 180) ||
      sanitizeText(uploadedFile.name, 180) ||
      'Lampiran';

    if (
      !isValidUnitId(unitId) ||
      (recordTypeRaw !== 'general' &&
        recordTypeRaw !== 'capaian' &&
        recordTypeRaw !== 'links') ||
      !Number.isInteger(recordId) ||
      recordId <= 0
    ) {
      return jsonResponse(
        { error: 'Target entri lampiran tidak valid.' },
        400,
      );
    }

    if (!(await parentRecordExists(env, unitId, recordTypeRaw, recordId))) {
      return jsonResponse({ error: 'Entri induk tidak ditemukan.' }, 404);
    }

    const mimeType = (uploadedFile.type || '').toLowerCase();
    const ext = extractExtension(uploadedFile.name || '');

    if (kind === 'photo') {
      if (!PHOTO_EXT_BY_MIME[mimeType]) {
        return jsonResponse(
          { error: 'Format foto harus berupa JPG, PNG, WEBP, atau GIF.' },
          400,
        );
      }
    } else if (!DATA_FILE_ALLOWED_EXT.has(ext)) {
      return jsonResponse(
        {
          error:
            'Format file data didukung: PDF, DOC/DOCX, XLS/XLSX, CSV, PPT/PPTX, TXT, ZIP, JSON.',
        },
        400,
      );
    }

    const safeExt =
      kind === 'photo' ? PHOTO_EXT_BY_MIME[mimeType] || '.jpg' : ext;
    const contentType = mimeType || 'application/octet-stream';
    const buffer = await uploadedFile.arrayBuffer();
    const uploadedBy = `${currentUser.nama} (${currentUser.nip})`;

    if (env.UPLOADS_BUCKET) {
      const objectKey = `uploads/${unitId}/${crypto.randomUUID()}${safeExt}`;
      await env.UPLOADS_BUCKET.put(objectKey, buffer, {
        httpMetadata: { contentType },
      });

      try {
        const attachment = await createRecordAttachment(env.DB, {
          unitId,
          recordType: recordTypeRaw,
          recordId,
          kind,
          label,
          url: '',
          storedName: objectKey,
          mimeType: contentType,
          fileSize: uploadedFile.size,
          uploadedBy,
        });
        return jsonResponse({ attachment }, 201);
      } catch (err) {
        await removeR2Objects(env, [objectKey]);
        const msg =
          err instanceof Error ? err.message : 'Gagal menyimpan metadata berkas.';
        return jsonResponse({ error: msg }, 500);
      }
    }

    const d1Key = `d1://${unitId}/${crypto.randomUUID()}${safeExt}`;
    const attachment = await createRecordAttachment(env.DB, {
      unitId,
      recordType: recordTypeRaw,
      recordId,
      kind,
      label,
      url: '',
      storedName: d1Key,
      mimeType: contentType,
      fileSize: uploadedFile.size,
      uploadedBy,
    });

    try {
      await saveAttachmentChunks(env.DB, attachment.id, buffer);
      return jsonResponse({ attachment }, 201);
    } catch (err) {
      await deleteAttachmentChunks(env.DB, attachment.id).catch(() => {});
      await env.DB.prepare('DELETE FROM record_attachments WHERE id = ?')
        .bind(attachment.id)
        .run()
        .catch(() => {});
      const msg =
        err instanceof Error ? err.message : 'Gagal menyimpan berkas ke database D1.';
      return jsonResponse({ error: msg }, 500);
    }
  }

  const urlAttachMatch = pathname.match(
    /^\/api\/units\/([^/]+)\/attachments\/url$/,
  );
  if (urlAttachMatch && method === 'POST') {
    const unitId = decodeURIComponent(urlAttachMatch[1]);
    const body = await readJsonBody(request);
    const recordTypeRaw = sanitizeText(body.recordType, 20);
    const recordId = Number(body.recordId);
    const safeUrl = validateSafeUrl(String(body.url ?? ''));
    const label = sanitizeText(body.label, 180);

    if (
      !isValidUnitId(unitId) ||
      (recordTypeRaw !== 'general' &&
        recordTypeRaw !== 'capaian' &&
        recordTypeRaw !== 'links') ||
      !Number.isInteger(recordId) ||
      recordId <= 0 ||
      !safeUrl
    ) {
      return jsonResponse(
        {
          error:
            'Target entri dan URL valid (https:// atau http://) wajib diisi.',
        },
        400,
      );
    }

    if (!(await parentRecordExists(env, unitId, recordTypeRaw, recordId))) {
      return jsonResponse({ error: 'Entri induk tidak ditemukan.' }, 404);
    }

    const uploadedBy = `${currentUser.nama} (${currentUser.nip})`;
    const attachment = await createRecordAttachment(env.DB, {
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
    return jsonResponse({ attachment }, 201);
  }

  const attachmentContentMatch = pathname.match(
    /^\/api\/attachments\/(\d+)\/content$/,
  );
  if (attachmentContentMatch && method === 'GET') {
    const id = Number(attachmentContentMatch[1]);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonResponse({ error: 'ID lampiran tidak valid.' }, 400);
    }

    const att = await env.DB.prepare(
      `SELECT id, unit_id as unitId, record_type as recordType, record_id as recordId,
       kind, label, url, stored_name as storedName, mime_type as mimeType,
       file_size as fileSize, uploaded_by as uploadedBy, created_at as createdAt
       FROM record_attachments WHERE id = ?`,
    )
      .bind(id)
      .first<RecordAttachment>();

    if (!att || !att.storedName) {
      return jsonResponse({ error: 'Berkas lampiran tidak ditemukan.' }, 404);
    }

    const safeDownloadName =
      att.label.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'lampiran';
    const headers = new Headers();
    headers.set('X-Content-Type-Options', 'nosniff');
    if (att.kind === 'photo') {
      headers.set('Content-Disposition', 'inline');
    } else {
      headers.set(
        'Content-Disposition',
        `attachment; filename="${safeDownloadName}"`,
      );
    }

    if (att.storedName.startsWith('d1://')) {
      const bytes = await readAttachmentBytes(env.DB, att.id);
      if (!bytes) {
        return jsonResponse(
          { error: 'Isi berkas tidak ditemukan di database D1.' },
          404,
        );
      }
      headers.set('Content-Type', att.mimeType || 'application/octet-stream');
      return new Response(bytes as BodyInit, { status: 200, headers });
    }

    if (!env.UPLOADS_BUCKET) {
      return jsonResponse(
        { error: 'Penyimpanan R2 tidak diaktifkan untuk berkas ini.' },
        404,
      );
    }

    const object = await env.UPLOADS_BUCKET.get(att.storedName);
    if (!object) {
      return jsonResponse(
        { error: 'Berkas fisik tidak ditemukan di penyimpanan R2.' },
        404,
      );
    }

    headers.set(
      'Content-Type',
      att.mimeType ||
        object.httpMetadata?.contentType ||
        'application/octet-stream',
    );
    return new Response(object.body, { status: 200, headers });
  }

  const attachmentDeleteMatch = pathname.match(/^\/api\/attachments\/(\d+)$/);
  if (attachmentDeleteMatch && method === 'DELETE') {
    const id = Number(attachmentDeleteMatch[1]);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonResponse({ error: 'ID lampiran tidak valid.' }, 400);
    }

    const existing = await env.DB.prepare(
      `SELECT id, stored_name as storedName FROM record_attachments WHERE id = ?`,
    )
      .bind(id)
      .first<{ id: number; storedName: string }>();

    if (!existing) {
      return jsonResponse({ error: 'Lampiran tidak ditemukan.' }, 404);
    }

    await deleteAttachmentChunks(env.DB, id);
    await env.DB.prepare('DELETE FROM record_attachments WHERE id = ?')
      .bind(id)
      .run();
    await removeR2Objects(env, [existing.storedName]);
    return jsonResponse({ deleted: true });
  }

  // --- Gemini AI Analysis Route ---

  if (pathname === '/api/ai/analyze' && method === 'POST') {
    const body = await readJsonBody(request);
    const question = sanitizeText(body.question, 2000);
    const scopeRaw = sanitizeText(body.unitId, 60);

    if (!question) {
      return jsonResponse(
        { error: 'Pertanyaan atau topik analisis wajib diisi.' },
        400,
      );
    }

    const apiKey = (env.GEMINI_API_KEY ?? '').trim();
    if (!apiKey) {
      return jsonResponse(
        { error: 'Konfigurasi layanan AI belum tersedia di server.' },
        503,
      );
    }

    let contextPayload = '';
    if (scopeRaw !== 'all' && isValidUnitId(scopeRaw)) {
      const unit = UNIT_MAP[scopeRaw];
      const records = await getUnitRecords(env.DB, scopeRaw);
      contextPayload = JSON.stringify(
        { scope: unit.name, ...records },
        null,
        2,
      );
    } else {
      const [summary, capaianRes] = await Promise.all([
        getUnitSummaryStats(env.DB),
        env.DB.prepare(
          `SELECT unit_id as unitId, indikator, periode, target, realisasi, satuan, catatan
           FROM unit_capaian_program ORDER BY unit_id, id DESC LIMIT 60`,
        ).all(),
      ]);
      contextPayload = JSON.stringify(
        { summary, allCapaian: capaianRes.results },
        null,
        2,
      );
    }

    try {
      const geminiRes = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-carbon:generateContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [
                {
                  text: 'Anda adalah Konsultan Manajemen Kesehatan Masyarakat & Tata Kelola Puskesmas Indonesia (ahli Integrasi Layanan Primer/ILP Kemenkes, BOK, UKM, Zona Integritas WBK/WBBM, dan Kepatuhan Pelayanan Publik Ombudsman). Berikan analisis mendalam, terstruktur, berbasis data yang diberikan, dalam Bahasa Indonesia yang formal dan aplikatif. Sertakan temuan kesenjangan (gap), akar masalah, dan langkah tindak lanjut konkret.',
                },
              ],
            },
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Berikut adalah data terkini dari database SIMDATA Puskesmas Kebonagung:\n\n${contextPayload}\n\nPermintaan analisis dari ${currentUser.nama} (${currentUser.jabatan}):\n${question}`,
                  },
                ],
              },
            ],
            generationConfig: {
              thinkingConfig: {
                thinkingLevel: 'HIGH',
              },
            },
          }),
        },
      );

      if (!geminiRes.ok) {
        const errBody = await geminiRes.text();
        return jsonResponse(
          {
            error: `Gagal menjalankan analisis mendalam (${geminiRes.status}): ${errBody.slice(0, 200)}`,
          },
          502,
        );
      }

      const geminiJson = (await geminiRes.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const textOut =
        geminiJson.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? '')
          .join('\n')
          .trim() || 'Analisis tidak menghasilkan keluaran teks.';

      return jsonResponse({ analysis: textOut, model: 'gemini-4-carbon' });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memproses analisis AI.';
      return jsonResponse(
        { error: `Gagal menjalankan analisis mendalam: ${msg}` },
        502,
      );
    }
  }

  return jsonResponse({ error: 'Endpoint API tidak ditemukan.' }, 404);
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    _ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApiRequest(request, env);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan internal server.';
        return jsonResponse({ error: msg }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};
