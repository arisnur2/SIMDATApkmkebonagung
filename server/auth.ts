import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type { AuthAccountType, EmployeeUser, UserRole } from '../src/types.ts';
import {
  findEmployeeByNip,
  findPortalAccountById,
  getAdminCredential,
} from './db.ts';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

interface TokenPayload {
  uid: number;
  nip: string;
  userId?: string;
  nama: string;
  jabatan: string;
  role: UserRole;
  authType?: AuthAccountType;
  credVersion?: string;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  user?: EmployeeUser;
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function signData(data: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(data)
    .digest('base64url');
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function verifyConstantTimeText(input: string, expected: string): boolean {
  const hashA = crypto.createHash('sha256').update(input, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function issueSessionToken(
  user: EmployeeUser,
  credVersion?: string,
): string {
  const payload: TokenPayload = {
    uid: user.id,
    nip: user.nip,
    userId: user.userId,
    nama: user.nama,
    jabatan: user.jabatan,
    role: user.role,
    authType: user.authType ?? (user.role === 'admin' ? 'admin' : 'employee'),
    credVersion,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = signData(encoded);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): EmployeeUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = signData(encoded);
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(encoded)) as TokenPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (!parsed.nip || !parsed.nama) return null;

    if (parsed.role === 'admin') {
      const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
      if (!envPasscode) {
        const claimed = getAdminCredential();
        if (!claimed) return null;
        if (parsed.credVersion && claimed.updatedAt !== parsed.credVersion) {
          return null;
        }
        return {
          id: 0,
          nip: claimed.nip,
          userId: claimed.userId,
          nama: claimed.nama,
          jabatan: 'Administrator Sistem',
          role: 'admin',
          authType: 'admin',
          createdAt: claimed.createdAt,
        };
      }

      return {
        id: parsed.uid || 0,
        nip: parsed.nip,
        userId: parsed.userId,
        nama: parsed.nama,
        jabatan: parsed.jabatan || 'Administrator Sistem',
        role: 'admin',
        authType: 'admin',
        createdAt: new Date(parsed.exp - TOKEN_TTL_MS).toISOString(),
      };
    }

    if (parsed.authType === 'portal') {
      const account = findPortalAccountById(parsed.uid);
      if (!account) return null;
      if (parsed.userId && account.userId !== parsed.userId) return null;
      if (parsed.credVersion && account.updatedAt !== parsed.credVersion) {
        return null;
      }
      return {
        id: account.id,
        nip: account.userId,
        userId: account.userId,
        nama: account.nama,
        jabatan: account.jabatan,
        role: 'employee',
        authType: 'portal',
        createdAt: account.createdAt,
      };
    }

    const existing = findEmployeeByNip(parsed.nip);
    if (!existing) return null;

    return {
      id: existing.id,
      nip: existing.nip,
      nama: existing.nama,
      jabatan: existing.jabatan,
      role: 'employee',
      authType: 'employee',
      createdAt: existing.createdAt,
    };
  } catch {
    return null;
  }
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Sesi tidak ditemukan. Silakan masuk dengan NIP dan Nama Karyawan.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({
      error: 'Sesi telah berakhir atau tidak valid. Silakan masuk kembali.',
    });
    return;
  }

  req.user = user;
  next();
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({
      error: 'Akses ditolak. Hanya Administrator yang dapat melakukan tindakan ini.',
    });
    return;
  }
  next();
}
