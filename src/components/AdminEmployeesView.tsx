import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Pencil,
  Plus,
  Search,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import {
  createAdminEmployee,
  createPortalAccount,
  deleteAdminEmployee,
  deletePortalAccount,
  fetchAdminAccount,
  fetchAdminEmployees,
  fetchPortalAccounts,
  updateAdminAccount,
  updatePortalAccount,
  type AuthSession,
} from '../lib/api.ts';
import type {
  AdminAccountSummary,
  EmployeeUser,
  PortalAccountSummary,
} from '../types.ts';

interface AdminEmployeesViewProps {
  token: string;
  syncTrigger?: number;
  onEmployeeChanged: () => Promise<void>;
  onSessionRefreshed: (session: AuthSession) => void;
}

type AdminTab = 'credentials' | 'employees';

export function AdminEmployeesView({
  token,
  syncTrigger = 0,
  onEmployeeChanged,
  onSessionRefreshed,
}: AdminEmployeesViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('credentials');

  // Portal User ID & Password states
  const [portalAccounts, setPortalAccounts] = useState<PortalAccountSummary[]>([]);
  const [adminAccount, setAdminAccount] = useState<AdminAccountSummary | null>(
    null,
  );
  const [credLoading, setCredLoading] = useState(true);
  const [credError, setCredError] = useState<string | null>(null);
  const [credSuccess, setCredSuccess] = useState<string | null>(null);

  // Edit portal account state
  const [editingPortalId, setEditingPortalId] = useState<number | null>(null);
  const [editUserId, setEditUserId] = useState('');
  const [editNama, setEditNama] = useState('');
  const [editJabatan, setEditJabatan] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editPasswordConfirm, setEditPasswordConfirm] = useState('');
  const [showEditPass, setShowEditPass] = useState(false);
  const [savingPortal, setSavingPortal] = useState(false);

  // Add new portal account state
  const [showAddPortal, setShowAddPortal] = useState(false);
  const [newPortalUserId, setNewPortalUserId] = useState('');
  const [newPortalNama, setNewPortalNama] = useState('');
  const [newPortalJabatan, setNewPortalJabatan] = useState('');
  const [newPortalPassword, setNewPortalPassword] = useState('');
  const [newPortalPasswordConfirm, setNewPortalPasswordConfirm] = useState('');

  // Edit Admin account state
  const [showEditAdmin, setShowEditAdmin] = useState(false);
  const [adminUserId, setAdminUserId] = useState('');
  const [adminNip, setAdminNip] = useState('');
  const [adminNama, setAdminNama] = useState('');
  const [adminCurrentPass, setAdminCurrentPass] = useState('');
  const [adminNewPass, setAdminNewPass] = useState('');
  const [adminNewPassConfirm, setAdminNewPassConfirm] = useState('');
  const [showAdminPasses, setShowAdminPasses] = useState(false);
  const [savingAdmin, setSavingAdmin] = useState(false);

  // Employees states
  const [employees, setEmployees] = useState<EmployeeUser[]>([]);
  const [empLoading, setEmpLoading] = useState(true);
  const [empError, setEmpError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [showAddEmp, setShowAddEmp] = useState(false);
  const [newNip, setNewNip] = useState('');
  const [newNama, setNewNama] = useState('');
  const [newJabatan, setNewJabatan] = useState('');
  const [savingEmp, setSavingEmp] = useState(false);
  const [confirmDeleteEmp, setConfirmDeleteEmp] =
    useState<EmployeeUser | null>(null);
  const [confirmDeletePortal, setConfirmDeletePortal] =
    useState<PortalAccountSummary | null>(null);

  const loadCredentials = useCallback(
    async (silent = false) => {
      if (!silent) {
        setCredLoading(true);
        setCredError(null);
      }
      try {
        const [portalRes, adminRes] = await Promise.all([
          fetchPortalAccounts(token),
          fetchAdminAccount(token),
        ]);
        setPortalAccounts(portalRes.accounts);
        setAdminAccount(adminRes.account);
        if (!silent) {
          setAdminUserId(adminRes.account.userId);
          setAdminNip(adminRes.account.nip);
          setAdminNama(adminRes.account.nama);
        }
      } catch (err: unknown) {
        if (!silent) {
          setCredError(
            err instanceof Error
              ? err.message
              : 'Gagal memuat pengaturan kredensial.',
          );
        }
      } finally {
        if (!silent) {
          setCredLoading(false);
        }
      }
    },
    [token],
  );

  const loadEmployees = useCallback(
    async (silent = false) => {
      if (!silent) {
        setEmpLoading(true);
        setEmpError(null);
      }
      try {
        const res = await fetchAdminEmployees(token);
        setEmployees(res.employees);
      } catch (err: unknown) {
        if (!silent) {
          setEmpError(
            err instanceof Error
              ? err.message
              : 'Gagal memuat daftar karyawan.',
          );
        }
      } finally {
        if (!silent) {
          setEmpLoading(false);
        }
      }
    },
    [token],
  );

  useEffect(() => {
    loadCredentials(false);
    loadEmployees(false);
  }, [loadCredentials, loadEmployees]);

  useEffect(() => {
    if (syncTrigger === 0) return;
    loadCredentials(true);
    loadEmployees(true);
  }, [syncTrigger, loadCredentials, loadEmployees]);

  function startEditPortal(acc: PortalAccountSummary) {
    setEditingPortalId(acc.id);
    setEditUserId(acc.userId);
    setEditNama(acc.nama);
    setEditJabatan(acc.jabatan);
    setEditPassword('');
    setEditPasswordConfirm('');
    setShowEditPass(false);
    setCredError(null);
    setCredSuccess(null);
  }

  async function handleSavePortalEdit(e: FormEvent) {
    e.preventDefault();
    if (editingPortalId === null) return;
    setCredError(null);
    setCredSuccess(null);

    if (editPassword && editPassword.length < 8) {
      setCredError('Password baru harus terdiri dari minimal 8 karakter.');
      return;
    }
    if (editPassword !== editPasswordConfirm) {
      setCredError('Konfirmasi password baru tidak cocok.');
      return;
    }

    setSavingPortal(true);
    try {
      const res = await updatePortalAccount(token, editingPortalId, {
        userId: editUserId,
        nama: editNama,
        jabatan: editJabatan,
        password: editPassword || undefined,
      });
      setEditingPortalId(null);
      setEditPassword('');
      setEditPasswordConfirm('');
      await loadCredentials();
      setCredSuccess(
        `User ID (${res.account.userId}) dan kredensial login berhasil diperbarui.`,
      );
    } catch (err: unknown) {
      setCredError(
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui User ID dan Password.',
      );
    } finally {
      setSavingPortal(false);
    }
  }

  async function handleCreatePortal(e: FormEvent) {
    e.preventDefault();
    setCredError(null);
    setCredSuccess(null);

    if (newPortalPassword.length < 8) {
      setCredError('Password akun baru harus terdiri dari minimal 8 karakter.');
      return;
    }
    if (newPortalPassword !== newPortalPasswordConfirm) {
      setCredError('Konfirmasi password akun baru tidak cocok.');
      return;
    }

    setSavingPortal(true);
    try {
      const res = await createPortalAccount(token, {
        userId: newPortalUserId,
        nama: newPortalNama,
        jabatan: newPortalJabatan,
        password: newPortalPassword,
      });
      setShowAddPortal(false);
      setNewPortalUserId('');
      setNewPortalNama('');
      setNewPortalJabatan('');
      setNewPortalPassword('');
      setNewPortalPasswordConfirm('');
      await loadCredentials();
      setCredSuccess(`Akun login baru (${res.account.userId}) berhasil ditambahkan.`);
    } catch (err: unknown) {
      setCredError(
        err instanceof Error ? err.message : 'Gagal menambahkan akun User ID.',
      );
    } finally {
      setSavingPortal(false);
    }
  }

  async function handleDeletePortal(acc: PortalAccountSummary) {
    setConfirmDeletePortal(null);
    setCredError(null);
    setCredSuccess(null);
    try {
      await deletePortalAccount(token, acc.id);
      await loadCredentials();
      setCredSuccess(`Akun login ${acc.userId} berhasil dihapus.`);
    } catch (err: unknown) {
      setCredError(
        err instanceof Error ? err.message : 'Gagal menghapus akun login.',
      );
    }
  }

  async function handleSaveAdminAccount(e: FormEvent) {
    e.preventDefault();
    setCredError(null);
    setCredSuccess(null);

    if (adminNewPass && adminNewPass.length < 8) {
      setCredError('Password Admin baru harus terdiri dari minimal 8 karakter.');
      return;
    }
    if (adminNewPass !== adminNewPassConfirm) {
      setCredError('Konfirmasi password Admin baru tidak cocok.');
      return;
    }

    setSavingAdmin(true);
    try {
      const res = await updateAdminAccount(token, {
        userId: adminUserId,
        nip: adminNip,
        nama: adminNama,
        currentPassword: adminCurrentPass,
        newPassword: adminNewPass || undefined,
      });
      setAdminAccount(res.account);
      setAdminCurrentPass('');
      setAdminNewPass('');
      setAdminNewPassConfirm('');
      setShowEditAdmin(false);
      onSessionRefreshed({ user: res.user, token: res.token });
      setCredSuccess(
        `Kredensial Administrator (${res.account.userId}) berhasil diperbarui.`,
      );
    } catch (err: unknown) {
      setCredError(
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui kredensial Admin.',
      );
    } finally {
      setSavingAdmin(false);
    }
  }

  async function handleCreateEmp(e: FormEvent) {
    e.preventDefault();
    setSavingEmp(true);
    setEmpError(null);
    try {
      await createAdminEmployee(token, {
        nip: newNip,
        nama: newNama,
        jabatan: newJabatan,
      });
      setNewNip('');
      setNewNama('');
      setNewJabatan('');
      setShowAddEmp(false);
      await loadEmployees();
      await onEmployeeChanged();
    } catch (err: unknown) {
      setEmpError(
        err instanceof Error ? err.message : 'Gagal menambahkan karyawan.',
      );
    } finally {
      setSavingEmp(false);
    }
  }

  async function handleDeleteEmp(emp: EmployeeUser) {
    setConfirmDeleteEmp(null);
    setEmpError(null);
    try {
      await deleteAdminEmployee(token, emp.id);
      await loadEmployees();
      await onEmployeeChanged();
    } catch (err: unknown) {
      setEmpError(
        err instanceof Error ? err.message : 'Gagal menghapus data karyawan.',
      );
    }
  }

  const normalized = query.trim().toLowerCase();
  const filteredEmployees = employees.filter(
    (emp) =>
      !normalized ||
      emp.nip.toLowerCase().includes(normalized) ||
      emp.nama.toLowerCase().includes(normalized) ||
      emp.jabatan.toLowerCase().includes(normalized),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E2E8F0]">
        <div>
          <p className="text-xs font-medium text-[#0F766E] mb-1.5">
            Panel Administrator · Akun &amp; Manajemen Akses
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
            Pengaturan Login &amp; Karyawan
          </h1>
          <p className="mt-1.5 text-sm text-[#475569] max-w-2xl">
            Kelola User ID dan Password untuk masuk ke portal database Puskesmas Kebonagung, perbarui kredensial Administrator, serta kelola daftar karyawan.
          </p>
        </div>

        <div className="inline-flex p-1 bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('credentials')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              activeTab === 'credentials'
                ? 'bg-white text-[#0F766E] border border-[#E2E8F0] font-semibold'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            User ID &amp; Password
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('employees')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              activeTab === 'employees'
                ? 'bg-white text-[#0F766E] border border-[#E2E8F0] font-semibold'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Daftar Karyawan ({employees.length})
          </button>
        </div>
      </div>

      {activeTab === 'credentials' ? (
        <div className="space-y-6">
          {credError && (
            <div
              role="alert"
              className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{credError}</span>
            </div>
          )}

          {credSuccess && (
            <div
              role="status"
              className="p-4 rounded-lg bg-[#F0FDFA] border border-[#99F6E4] text-[#115E59] text-sm flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#0F766E]" />
              <span>{credSuccess}</span>
            </div>
          )}

          {/* Portal Login Credentials Section */}
          <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="p-5 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#0F766E]" />
                  Akun Login Menu Utama (User ID &amp; Password)
                </h2>
                <p className="text-xs text-[#64748B] mt-1">
                  Admin dapat mengubah User ID maupun Password akun login pengguna dari sini.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddPortal((v) => !v);
                  setCredError(null);
                  setCredSuccess(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                {showAddPortal ? 'Tutup Form' : 'Tambah User ID'}
              </button>
            </div>

            {showAddPortal && (
              <form
                onSubmit={handleCreatePortal}
                className="p-5 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-4"
              >
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Tambah Akun User ID &amp; Password Baru
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      User ID Baru
                    </label>
                    <input
                      type="text"
                      required
                      value={newPortalUserId}
                      onChange={(e) => setNewPortalUserId(e.target.value)}
                      placeholder="Contoh: mutu.kebonagung@gmail.com"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Nama Tampilan Akun
                    </label>
                    <input
                      type="text"
                      required
                      value={newPortalNama}
                      onChange={(e) => setNewPortalNama(e.target.value)}
                      placeholder="Contoh: Tim Mutu Puskesmas Kebonagung"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Unit / Jabatan (opsional)
                    </label>
                    <input
                      type="text"
                      value={newPortalJabatan}
                      onChange={(e) => setNewPortalJabatan(e.target.value)}
                      placeholder="Contoh: Tim Mutu & Audit Internal"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Password (min. 8 karakter)
                      </label>
                      <input
                        type="password"
                        required
                        value={newPortalPassword}
                        onChange={(e) => setNewPortalPassword(e.target.value)}
                        placeholder="Minimal 8 karakter"
                        autoComplete="new-password"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Konfirmasi Password
                      </label>
                      <input
                        type="password"
                        required
                        value={newPortalPasswordConfirm}
                        onChange={(e) =>
                          setNewPortalPasswordConfirm(e.target.value)
                        }
                        placeholder="Ulangi password"
                        autoComplete="new-password"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                      />
                    </div>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddPortal(false)}
                    className="px-4 py-2 text-xs font-medium text-[#475569] bg-white border border-[#CBD5E1] rounded-lg cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingPortal}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    {savingPortal ? 'Menyimpan...' : 'Simpan Akun Baru'}
                  </button>
                </div>
              </form>
            )}

            {confirmDeletePortal && (
              <div
                role="alertdialog"
                className="m-4 p-4 bg-red-50 border border-red-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <p className="text-sm text-red-900">
                  Hapus akun login{' '}
                  <span className="font-semibold">
                    {confirmDeletePortal.userId}
                  </span>
                  ?
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDeletePortal(null)}
                    className="px-3 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded-md cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePortal(confirmDeletePortal)}
                    className="px-3 py-1.5 text-xs font-semibold bg-[#DC2626] text-white rounded-md cursor-pointer"
                  >
                    Ya, Hapus
                  </button>
                </div>
              </div>
            )}

            {credLoading ? (
              <div className="p-8 text-center text-sm text-[#64748B]">
                Memuat akun login...
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {portalAccounts.map((acc) => {
                  const isEditing = editingPortalId === acc.id;
                  return (
                    <div key={acc.id} className="p-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono-tabular text-sm font-bold text-[#0F172A]">
                              {acc.userId}
                            </span>
                            {acc.isPrimary && (
                              <>
                                <span aria-hidden="true" className="text-[#CBD5E1]">
                                  ·
                                </span>
                                <span className="text-xs font-semibold text-[#0F766E]">
                                  Akun Utama
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-xs text-[#475569]">
                            {acc.nama} · {acc.jabatan}
                          </p>
                          <p className="text-[11px] font-mono-tabular text-[#64748B]">
                            Diperbarui: {acc.updatedAt.slice(0, 10)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              isEditing
                                ? setEditingPortalId(null)
                                : startEditPortal(acc)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] hover:bg-[#CCFBF1] border border-[#99F6E4] rounded-lg transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            {isEditing
                              ? 'Batal Ubah'
                              : 'Ubah User ID & Password'}
                          </button>
                          {portalAccounts.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePortal(acc)}
                              aria-label={`Hapus ${acc.userId}`}
                              className="p-2 text-[#475569] hover:text-[#DC2626] border border-[#E2E8F0] rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isEditing && (
                        <form
                          onSubmit={handleSavePortalEdit}
                          className="mt-4 pt-4 border-t border-[#E2E8F0] space-y-4"
                        >
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-semibold text-[#334155] mb-1">
                                User ID Baru
                              </label>
                              <input
                                type="text"
                                required
                                value={editUserId}
                                onChange={(e) => setEditUserId(e.target.value)}
                                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-[#334155] mb-1">
                                Nama Tampilan
                              </label>
                              <input
                                type="text"
                                required
                                value={editNama}
                                onChange={(e) => setEditNama(e.target.value)}
                                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-[#334155] mb-1">
                                Unit / Jabatan
                              </label>
                              <input
                                type="text"
                                value={editJabatan}
                                onChange={(e) => setEditJabatan(e.target.value)}
                                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-[#334155] mb-1">
                                  Password Baru{' '}
                                  <span className="font-normal text-[#64748B]">
                                    (opsional)
                                  </span>
                                </label>
                                <div className="relative">
                                  <input
                                    type={showEditPass ? 'text' : 'password'}
                                    value={editPassword}
                                    onChange={(e) =>
                                      setEditPassword(e.target.value)
                                    }
                                    placeholder="Kosongkan jika tetap"
                                    autoComplete="new-password"
                                    className="w-full pl-3 pr-9 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setShowEditPass((v) => !v)
                                    }
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                                  >
                                    {showEditPass ? (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-[#334155] mb-1">
                                  Konfirmasi Password Baru
                                </label>
                                <input
                                  type={showEditPass ? 'text' : 'password'}
                                  value={editPasswordConfirm}
                                  onChange={(e) =>
                                    setEditPasswordConfirm(e.target.value)
                                  }
                                  placeholder="Ulangi password baru"
                                  autoComplete="new-password"
                                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                                />
                              </div>
                            </div>
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingPortalId(null)}
                              className="px-4 py-2 text-xs font-medium text-[#475569] border border-[#CBD5E1] rounded-lg cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="submit"
                              disabled={savingPortal}
                              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-lg cursor-pointer"
                            >
                              {savingPortal
                                ? 'Menyimpan...'
                                : 'Simpan User ID & Password'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Admin Self Credentials Section */}
          {adminAccount && (
            <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="p-5 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[#0F766E]" />
                    Kredensial Akun Administrator
                  </h2>
                  <p className="text-xs text-[#64748B] mt-1">
                    User ID / NIP Admin aktif:{' '}
                    <span className="font-mono-tabular font-semibold text-[#0F172A]">
                      {adminAccount.userId}
                    </span>{' '}
                    ({adminAccount.nama})
                  </p>
                </div>

                {adminAccount.mode === 'claimed' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowEditAdmin((v) => !v);
                      setCredError(null);
                      setCredSuccess(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#334155] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#CBD5E1] rounded-lg transition-colors cursor-pointer self-start sm:self-auto"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {showEditAdmin
                      ? 'Tutup Form Admin'
                      : 'Ubah User ID / Password Admin'}
                  </button>
                ) : (
                  <span className="text-xs text-[#64748B]">
                    Dikelola melalui Secrets Server
                  </span>
                )}
              </div>

              {showEditAdmin && adminAccount.mode === 'claimed' && (
                <form
                  onSubmit={handleSaveAdminAccount}
                  className="p-5 space-y-4 bg-[#F8FAFC]"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        User ID Admin
                      </label>
                      <input
                        type="text"
                        required
                        value={adminUserId}
                        onChange={(e) => setAdminUserId(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        NIP Admin
                      </label>
                      <input
                        type="text"
                        required
                        value={adminNip}
                        onChange={(e) => setAdminNip(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Nama Administrator
                      </label>
                      <input
                        type="text"
                        required
                        value={adminNama}
                        onChange={(e) => setAdminNama(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Password Admin Saat Ini (wajib)
                      </label>
                      <div className="relative">
                        <input
                          type={showAdminPasses ? 'text' : 'password'}
                          required
                          value={adminCurrentPass}
                          onChange={(e) => setAdminCurrentPass(e.target.value)}
                          placeholder="Masukkan password saat ini"
                          autoComplete="current-password"
                          className="w-full pl-3 pr-9 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAdminPasses((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                        >
                          {showAdminPasses ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Password Admin Baru{' '}
                        <span className="font-normal text-[#64748B]">
                          (opsional)
                        </span>
                      </label>
                      <input
                        type={showAdminPasses ? 'text' : 'password'}
                        value={adminNewPass}
                        onChange={(e) => setAdminNewPass(e.target.value)}
                        placeholder="Minimal 8 karakter"
                        autoComplete="new-password"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Konfirmasi Password Baru
                      </label>
                      <input
                        type={showAdminPasses ? 'text' : 'password'}
                        value={adminNewPassConfirm}
                        onChange={(e) =>
                          setAdminNewPassConfirm(e.target.value)
                        }
                        placeholder="Ulangi password baru"
                        autoComplete="new-password"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEditAdmin(false)}
                      className="px-4 py-2 text-xs font-medium text-[#475569] bg-white border border-[#CBD5E1] rounded-lg cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={savingAdmin}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      {savingAdmin
                        ? 'Menyimpan...'
                        : 'Simpan Kredensial Admin'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs text-[#475569]">
              <Users className="w-4 h-4 text-[#0F766E]" />
              <span>
                Total terdaftar:{' '}
                <strong className="font-mono-tabular text-[#0F172A]">
                  {employees.length}
                </strong>{' '}
                karyawan
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="relative w-56 sm:w-64">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari NIP atau nama..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowAddEmp((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {showAddEmp ? 'Tutup Form' : 'Tambah Karyawan'}
              </button>
            </div>
          </div>

          {empError && (
            <div
              role="alert"
              className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{empError}</span>
            </div>
          )}

          {showAddEmp && (
            <form
              onSubmit={handleCreateEmp}
              className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4"
            >
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                Daftarkan Akun Karyawan Baru (NIP &amp; Nama)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    NIP / Nomor Identitas
                  </label>
                  <input
                    type="text"
                    required
                    value={newNip}
                    onChange={(e) => setNewNip(e.target.value)}
                    placeholder="Contoh: 198803222014021003"
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Nama Karyawan
                  </label>
                  <input
                    type="text"
                    required
                    value={newNama}
                    onChange={(e) => setNewNama(e.target.value)}
                    placeholder="Nama lengkap karyawan"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Jabatan / Unit
                  </label>
                  <input
                    type="text"
                    value={newJabatan}
                    onChange={(e) => setNewJabatan(e.target.value)}
                    placeholder="Contoh: Bidan Koordinator"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddEmp(false)}
                  className="px-4 py-2 text-xs font-medium text-[#475569] border border-[#CBD5E1] rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEmp}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {savingEmp ? 'Menyimpan...' : 'Simpan Karyawan'}
                </button>
              </div>
            </form>
          )}

          {confirmDeleteEmp && (
            <div
              role="alertdialog"
              className="p-4 bg-red-50 border border-red-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <p className="text-sm text-red-900">
                Hapus akses login untuk{' '}
                <span className="font-semibold">
                  {confirmDeleteEmp.nama} ({confirmDeleteEmp.nip})
                </span>
                ?
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteEmp(null)}
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded-md cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteEmp(confirmDeleteEmp)}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#DC2626] text-white rounded-md cursor-pointer"
                >
                  Ya, Hapus
                </button>
              </div>
            </div>
          )}

          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            {empLoading ? (
              <div className="p-10 text-center text-sm text-[#64748B]">
                Memuat daftar karyawan...
              </div>
            ) : filteredEmployees.length === 0 ? (
              <div className="p-12 text-center">
                <p className="text-sm font-semibold text-[#0F172A]">
                  Belum ada karyawan terdaftar
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Karyawan dapat mendaftar sendiri dari halaman login atau ditambahkan langsung oleh Admin di sini.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                      <th className="py-3 px-4">NIP / Identitas</th>
                      <th className="py-3 px-4">Nama Karyawan</th>
                      <th className="py-3 px-4">Jabatan / Unit</th>
                      <th className="py-3 px-4">Tanggal Daftar</th>
                      <th className="py-3 px-4 text-right w-20">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-sm">
                    {filteredEmployees.map((emp) => (
                      <tr key={emp.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-[#0F766E] whitespace-nowrap">
                          {emp.nip}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#0F172A]">
                          {emp.nama}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#475569]">
                          {emp.jabatan}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-xs text-[#64748B] whitespace-nowrap">
                          {emp.createdAt.slice(0, 10)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEmp(emp)}
                            aria-label={`Hapus ${emp.nama}`}
                            className="p-1.5 text-[#475569] hover:text-[#DC2626] rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
