import type { AuthAccountType, EmployeeUser, UserRole } from '../src/types.ts';
import type { WorkerEnv } from './types.ts';

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 100000;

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

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecodeToBytes(input: string): Uint8Array | null {
  try {
    const padded = input
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(input.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function hashPasswordPbkdf2(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derivedBits))}`;
}

export async function verifyPasswordPbkdf2(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  if (
    !Number.isInteger(iterations) ||
    iterations < 10000 ||
    iterations > 100000 ||
    !salt ||
    !expected
  ) {
    return false;
  }

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    expected.length * 8,
  );
  return timingSafeEqualBytes(new Uint8Array(derivedBits), expected);
}

export async function verifyConstantTimeText(
  input: string,
  expected: string,
): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', textEncoder.encode(input)),
    crypto.subtle.digest('SHA-256', textEncoder.encode(expected)),
  ]);
  return timingSafeEqualBytes(new Uint8Array(hashA), new Uint8Array(hashB));
}

export async function getOrCreateSessionSecret(env: WorkerEnv): Promise<string> {
  const envSecret = (env.SESSION_SECRET ?? '').trim();
  if (envSecret.length >= 16) {
    return envSecret;
  }

  const row = await env.DB.prepare(
    'SELECT value FROM system_config WHERE key = ?',
  )
    .bind('session_secret')
    .first<{ value: string }>();

  if (row?.value && row.value.length >= 32) {
    return row.value;
  }

  const generated = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare(
    'INSERT OR IGNORE INTO system_config (key, value) VALUES (?, ?)',
  )
    .bind('session_secret', generated)
    .run();

  const stored = await env.DB.prepare(
    'SELECT value FROM system_config WHERE key = ?',
  )
    .bind('session_secret')
    .first<{ value: string }>();
  return stored?.value || generated;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function issueSessionToken(
  secret: string,
  user: EmployeeUser,
  credVersion?: string,
): Promise<string> {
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
  const encoded = base64UrlEncodeBytes(
    textEncoder.encode(JSON.stringify(payload)),
  );
  const key = await importHmacKey(secret);
  const sigBuf = await crypto.subtle.sign(
    'HMAC',
    key,
    textEncoder.encode(encoded),
  );
  const sig = base64UrlEncodeBytes(new Uint8Array(sigBuf));
  return `${encoded}.${sig}`;
}

export async function verifySessionToken(
  secret: string,
  env: WorkerEnv,
  token: string,
): Promise<EmployeeUser | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const sigBytes = base64UrlDecodeToBytes(providedSig);
  if (!sigBytes) return null;

  const key = await importHmacKey(secret);
  const isValid = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes as BufferSource,
    textEncoder.encode(encoded),
  );
  if (!isValid) return null;

  const payloadBytes = base64UrlDecodeToBytes(encoded);
  if (!payloadBytes) return null;

  try {
    const parsed = JSON.parse(textDecoder.decode(payloadBytes)) as TokenPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (!parsed.nip || !parsed.nama) return null;

    if (parsed.role === 'admin') {
      const envPasscode = (env.ADMIN_PASSCODE ?? '').trim();
      if (!envPasscode) {
        const claimed = await env.DB.prepare(
          `SELECT id, nip, user_id as userId, nama, created_at as createdAt, updated_at as updatedAt
           FROM admin_credentials WHERE id = 1`,
        ).first<{
          id: number;
          nip: string;
          userId: string;
          nama: string;
          createdAt: string;
          updatedAt: string;
        }>();
        if (!claimed) return null;
        const effectiveUpdatedAt = claimed.updatedAt || claimed.createdAt;
        if (parsed.credVersion && effectiveUpdatedAt !== parsed.credVersion) {
          return null;
        }
        return {
          id: 0,
          nip: claimed.nip,
          userId: claimed.userId || claimed.nip.toLowerCase(),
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
      const account = await env.DB.prepare(
        `SELECT id, user_id as userId, nama, jabatan, created_at as createdAt, updated_at as updatedAt
         FROM portal_accounts WHERE id = ?`,
      )
        .bind(parsed.uid)
        .first<{
          id: number;
          userId: string;
          nama: string;
          jabatan: string;
          createdAt: string;
          updatedAt: string;
        }>();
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

    const existing = await env.DB.prepare(
      `SELECT id, nip, nama, jabatan, created_at as createdAt
       FROM employees WHERE nip = ?`,
    )
      .bind(parsed.nip)
      .first<{
        id: number;
        nip: string;
        nama: string;
        jabatan: string;
        createdAt: string;
      }>();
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
