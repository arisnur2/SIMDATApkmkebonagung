import type {
  AdminAccountSummary,
  EmployeeUser,
  PortalAccountSummary,
  RecordAttachment,
  RecordTableType,
  UnitDetailPayload,
  UnitId,
  UnitSummaryStats,
  UnitDefinition,
} from '../types.ts';

export interface AuthSession {
  user: EmployeeUser;
  token: string;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  };

  if (!response.ok) {
    throw new ApiError(
      data.error || 'Terjadi kesalahan saat menghubungi server.',
      response.status,
      data.code,
    );
  }

  return data as T;
}

export async function registerEmployee(payload: {
  nip: string;
  nama: string;
  jabatan: string;
}): Promise<AuthSession> {
  return requestJson<AuthSession>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginEmployee(payload: {
  nip: string;
  nama: string;
}): Promise<AuthSession> {
  return requestJson<AuthSession>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginWithCredentials(payload: {
  userId: string;
  password: string;
}): Promise<AuthSession> {
  return requestJson<AuthSession>('/api/auth/login-credentials', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminStatus(): Promise<{
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
}> {
  return requestJson('/api/auth/admin/status', { method: 'GET' });
}

export async function claimAdmin(payload: {
  userId: string;
  nip?: string;
  nama: string;
  passcode: string;
}): Promise<AuthSession> {
  return requestJson<AuthSession>('/api/auth/admin/claim', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginAdmin(payload: {
  identifier: string;
  nama?: string;
  passcode: string;
}): Promise<AuthSession> {
  return requestJson<AuthSession>('/api/auth/admin/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchPortalAccounts(
  token: string,
): Promise<{ accounts: PortalAccountSummary[] }> {
  return requestJson('/api/admin/portal-accounts', { method: 'GET' }, token);
}

export async function createPortalAccount(
  token: string,
  payload: {
    userId: string;
    nama: string;
    jabatan: string;
    password: string;
  },
): Promise<{ account: PortalAccountSummary }> {
  return requestJson(
    '/api/admin/portal-accounts',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export async function updatePortalAccount(
  token: string,
  id: number,
  payload: {
    userId: string;
    nama: string;
    jabatan: string;
    password?: string;
  },
): Promise<{ account: PortalAccountSummary }> {
  return requestJson(
    `/api/admin/portal-accounts/${id}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    token,
  );
}

export async function deletePortalAccount(
  token: string,
  id: number,
): Promise<{ deleted: boolean }> {
  return requestJson(
    `/api/admin/portal-accounts/${id}`,
    { method: 'DELETE' },
    token,
  );
}

export async function fetchAdminAccount(
  token: string,
): Promise<{ account: AdminAccountSummary }> {
  return requestJson('/api/admin/admin-account', { method: 'GET' }, token);
}

export async function updateAdminAccount(
  token: string,
  payload: {
    userId: string;
    nip?: string;
    nama: string;
    currentPassword: string;
    newPassword?: string;
  },
): Promise<{
  account: AdminAccountSummary;
  user: EmployeeUser;
  token: string;
}> {
  return requestJson(
    '/api/admin/admin-account',
    { method: 'PUT', body: JSON.stringify(payload) },
    token,
  );
}

export async function fetchAdminEmployees(
  token: string,
): Promise<{ employees: EmployeeUser[] }> {
  return requestJson('/api/admin/employees', { method: 'GET' }, token);
}

export async function createAdminEmployee(
  token: string,
  payload: { nip: string; nama: string; jabatan: string },
): Promise<{ employee: EmployeeUser }> {
  return requestJson(
    '/api/admin/employees',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export async function deleteAdminEmployee(
  token: string,
  id: number,
): Promise<{ deleted: boolean }> {
  return requestJson(
    `/api/admin/employees/${id}`,
    { method: 'DELETE' },
    token,
  );
}

export async function fetchOverview(token: string): Promise<{
  units: UnitDefinition[];
  stats: UnitSummaryStats[];
  employeeCount: number;
}> {
  return requestJson('/api/overview', { method: 'GET' }, token);
}

export async function fetchUnitDetail(
  token: string,
  unitId: UnitId,
): Promise<UnitDetailPayload> {
  return requestJson(`/api/units/${encodeURIComponent(unitId)}`, { method: 'GET' }, token);
}

export async function createGeneralData(
  token: string,
  unitId: UnitId,
  payload: {
    kodeDokumen: string;
    judul: string;
    penanggungJawab: string;
    nipPj: string;
    periode: string;
    sasaran: string;
    ringkasan: string;
    status: 'Aktif' | 'Dalam Review' | 'Arsip';
  },
): Promise<{ id: number }> {
  return requestJson(
    `/api/units/${encodeURIComponent(unitId)}/general`,
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export async function updateGeneralData(
  token: string,
  unitId: UnitId,
  id: number,
  payload: {
    kodeDokumen: string;
    judul: string;
    penanggungJawab: string;
    nipPj: string;
    periode: string;
    sasaran: string;
    ringkasan: string;
    status: 'Aktif' | 'Dalam Review' | 'Arsip';
  },
): Promise<{ updated: boolean }> {
  return requestJson(
    `/api/units/${encodeURIComponent(unitId)}/general/${id}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    token,
  );
}

export async function deleteGeneralData(
  token: string,
  unitId: UnitId,
  id: number,
): Promise<{ deleted: boolean }> {
  return requestJson(
    `/api/units/${encodeURIComponent(unitId)}/general/${id}`,
    { method: 'DELETE' },
    token,
  );
}

export async function createCapaian(
  token: string,
  unitId: UnitId,
  payload: {
    indikator: string;
    periode: string;
    target: number;
    realisasi: number;
    satuan: string;
    penanggungJawab: string;
    catatan: string;
  },
): Promise<{ id: number }> {
  return requestJson(
    `/api/units/${encodeURIComponent(unitId)}/capaian`,
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export async function updateCapaian(
  token: string,
  unitId: UnitId,
  id: number,
  payload: {
    indikator: string;
    periode: string;
    target: number;
    realisasi: number;
    satuan: string;
    penanggungJawab: string;
    catatan: string;
  },
): Promise<{ updated: boolean }> {
  return requestJson(
    `/api/units/${encodeURIComponent(unitId)}/capaian/${id}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    token,
  );
}

export async function deleteCapaian(
  token: string,
  unitId: UnitId,
  id: number,
): Promise<{ deleted: boolean }> {
  return requestJson(
    `/api/units/${encodeURIComponent(unitId)}/capaian/${id}`,
    { method: 'DELETE' },
    token,
  );
}

export async function createUnitLink(
  token: string,
  unitId: UnitId,
  payload: {
    kind: 'laporan' | 'data';
    judul: string;
    kategori: string;
    tanggal: string;
    url: string;
    keterangan: string;
  },
): Promise<{ id: number }> {
  return requestJson(
    `/api/units/${encodeURIComponent(unitId)}/links`,
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export async function updateUnitLink(
  token: string,
  unitId: UnitId,
  id: number,
  payload: {
    judul: string;
    kategori: string;
    tanggal: string;
    url: string;
    keterangan: string;
  },
): Promise<{ updated: boolean }> {
  return requestJson(
    `/api/units/${encodeURIComponent(unitId)}/links/${id}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    token,
  );
}

export async function deleteUnitLink(
  token: string,
  unitId: UnitId,
  id: number,
): Promise<{ deleted: boolean }> {
  return requestJson(
    `/api/units/${encodeURIComponent(unitId)}/links/${id}`,
    { method: 'DELETE' },
    token,
  );
}

export async function uploadAttachmentFile(
  token: string,
  unitId: UnitId,
  payload: {
    recordType: RecordTableType;
    recordId: number;
    kind: 'file' | 'photo';
    file: File;
    label?: string;
  },
): Promise<{ attachment: RecordAttachment }> {
  const formData = new FormData();
  formData.append('recordType', payload.recordType);
  formData.append('recordId', String(payload.recordId));
  formData.append('kind', payload.kind);
  if (payload.label) {
    formData.append('label', payload.label);
  }
  formData.append('file', payload.file);

  const response = await fetch(
    `/api/units/${encodeURIComponent(unitId)}/attachments/upload`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    },
  );

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    attachment?: RecordAttachment;
  };
  if (!response.ok || !data.attachment) {
    throw new ApiError(
      data.error || 'Gagal mengunggah berkas ke server.',
      response.status,
    );
  }
  return { attachment: data.attachment };
}

export async function addAttachmentUrl(
  token: string,
  unitId: UnitId,
  payload: {
    recordType: RecordTableType;
    recordId: number;
    url: string;
    label?: string;
  },
): Promise<{ attachment: RecordAttachment }> {
  return requestJson(
    `/api/units/${encodeURIComponent(unitId)}/attachments/url`,
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export async function deleteAttachment(
  token: string,
  id: number,
): Promise<{ deleted: boolean }> {
  return requestJson(`/api/attachments/${id}`, { method: 'DELETE' }, token);
}

export async function fetchAttachmentBlob(
  token: string,
  id: number,
): Promise<Blob> {
  const response = await fetch(`/api/attachments/${id}/content`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) {
    throw new ApiError('Gagal memuat berkas lampiran.', response.status);
  }
  return response.blob();
}

export async function runDeepAnalysis(
  token: string,
  payload: { unitId: UnitId | 'all'; question: string },
): Promise<{ analysis: string; model: string }> {
  return requestJson(
    '/api/ai/analyze',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}
