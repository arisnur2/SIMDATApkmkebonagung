import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  Eye,
  EyeOff,
  IdCard,
  KeyRound,
  LogIn,
  Mail,
  Shield,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import {
  ApiError,
  claimAdmin,
  fetchAdminStatus,
  loginAdmin,
  loginEmployee,
  loginWithCredentials,
  registerEmployee,
  type AuthSession,
} from '../lib/api.ts';

interface AuthGateProps {
  onAuthenticated: (session: AuthSession) => void;
}

type AuthMode = 'login' | 'register' | 'admin';
type LoginMethod = 'credentials' | 'nip';

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('credentials');

  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [nip, setNip] = useState('');
  const [nama, setNama] = useState('');
  const [jabatan, setJabatan] = useState('');

  const [adminIdentifier, setAdminIdentifier] = useState('');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);

  const [adminStatus, setAdminStatus] = useState<{
    configured: boolean;
    mode: 'env' | 'claimed' | 'unclaimed';
  } | null>(null);
  const [loadingAdminStatus, setLoadingAdminStatus] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestRegister, setSuggestRegister] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (mode !== 'admin') return;
    let cancelled = false;
    setLoadingAdminStatus(true);
    fetchAdminStatus()
      .then((status) => {
        if (!cancelled) {
          setAdminStatus(status);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAdminStatus({ configured: false, mode: 'unclaimed' });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingAdminStatus(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuggestRegister(false);
    setLoading(true);

    try {
      if (mode === 'login') {
        if (loginMethod === 'credentials') {
          const session = await loginWithCredentials({ userId, password });
          onAuthenticated(session);
        } else {
          const session = await loginEmployee({ nip, nama });
          onAuthenticated(session);
        }
      } else if (mode === 'register') {
        const session = await registerEmployee({ nip, nama, jabatan });
        onAuthenticated(session);
      } else {
        if (adminStatus?.mode === 'unclaimed') {
          if (passcode.length < 8) {
            setError('Kata sandi Admin harus terdiri dari minimal 8 karakter.');
            setLoading(false);
            return;
          }
          if (passcode !== confirmPasscode) {
            setError('Konfirmasi kata sandi Admin tidak cocok.');
            setLoading(false);
            return;
          }
          const session = await claimAdmin({
            userId: adminIdentifier,
            nip: adminIdentifier,
            nama,
            passcode,
          });
          onAuthenticated(session);
        } else {
          const session = await loginAdmin({
            identifier: adminIdentifier,
            passcode,
          });
          onAuthenticated(session);
        }
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.code === 'NIP_NOT_FOUND') {
          setSuggestRegister(true);
        }
        if (err.code === 'ADMIN_UNCLAIMED') {
          setAdminStatus({ configured: false, mode: 'unclaimed' });
        }
      } else {
        setError('Terjadi kendala koneksi ke server.');
      }
    } finally {
      setLoading(false);
    }
  }

  function switchMode(next: AuthMode) {
    setMode(next);
    setError(null);
    setSuggestRegister(false);
    setPassword('');
    setPasscode('');
    setConfirmPasscode('');
    setShowPassword(false);
    setShowAdminPass(false);
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Left Visual & Institutional Overview */}
      <div className="lg:w-1/2 xl:w-[46%] relative bg-[#0F2F2E] text-white flex flex-col justify-between overflow-hidden min-h-[300px] lg:min-h-screen">
        {!imgFailed ? (
          <img
            src="/src/assets/images/puskesmas_kebonagung_facade_1796641169167.jpg"
            alt="Gedung Puskesmas Kebonagung"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0F766E] via-[#134E4A] to-[#0F172A]" />
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F1E]/95 via-[#0B1F1E]/55 to-[#0B1F1E]/60" />

        <div className="relative z-10 p-8 lg:p-12 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#0F766E] border border-white/20 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="font-display font-semibold text-base tracking-tight text-white">
              Puskesmas Kebonagung
            </p>
            <p className="text-xs text-slate-300">
              Sistem Manajemen Database Terpadu
            </p>
          </div>
        </div>

        <div className="relative z-10 p-8 lg:p-12 max-w-xl">
          <p className="text-xs font-medium tracking-wide text-teal-200 mb-3">
            Portal Internal Kepegawaian &amp; Program
          </p>
          <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
            Basis Data Terpadu Layanan Primer dan Mutu Puskesmas Kebonagung
          </h1>
          <p className="mt-4 text-sm lg:text-base text-slate-200 leading-relaxed">
            Kelola dokumen umum, capaian indikator program, tautan laporan kegiatan, dan repositori data untuk seluruh Kluster ILP 1–5, Mutu, Audit Internal, BOK, UKM, Zona Integritas, serta Ombudsman.
          </p>

          <div className="mt-8 pt-6 border-t border-white/15 grid grid-cols-3 gap-6">
            <div>
              <p className="font-mono-tabular text-xl font-semibold text-white">
                5 Kluster
              </p>
              <p className="text-xs text-slate-300 mt-1">Data ILP Terintegrasi</p>
            </div>
            <div>
              <p className="font-mono-tabular text-xl font-semibold text-white">
                4 Modul
              </p>
              <p className="text-xs text-slate-300 mt-1">Umum, Capaian &amp; Tautan</p>
            </div>
            <div>
              <p className="font-mono-tabular text-xl font-semibold text-white">
                11 Unit
              </p>
              <p className="text-xs text-slate-300 mt-1">ILP, Mutu, Audit &amp; Program</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Form */}
      <div className="flex-1 auth-backdrop-surface flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-[460px] bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 shadow-[0_20px_50px_-28px_rgba(15,23,42,0.18)]">
          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
              {mode === 'login'
                ? 'Masuk ke Database'
                : mode === 'register'
                  ? 'Pendaftaran Karyawan'
                  : adminStatus?.mode === 'unclaimed'
                    ? 'Aktivasi Akun Admin'
                    : 'Login Administrator'}
            </h2>
            <p className="mt-1.5 text-sm text-[#475569]">
              {mode === 'login'
                ? loginMethod === 'credentials'
                  ? 'Masuk menggunakan User ID dan Password akun Puskesmas Kebonagung.'
                  : 'Gunakan NIP / Nomor Identitas Karyawan dan Nama Karyawan Anda yang telah terdaftar.'
                : mode === 'register'
                  ? 'Daftarkan NIP / Nomor Identitas Karyawan dan Nama Karyawan untuk memperoleh akses pengelolaan database.'
                  : adminStatus?.mode === 'unclaimed'
                    ? 'Atur akun Administrator pertama kali untuk mengelola daftar karyawan serta mengubah User ID dan Password login.'
                    : 'Masuk ke akun Administrator untuk mengelola karyawan serta mengubah User ID dan Password.'}
            </p>
          </div>

          {/* 3-Tab Mode Switcher */}
          <div
            role="tablist"
            aria-label="Mode Autentikasi"
            className="grid grid-cols-3 gap-1 p-1 bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-[#0F172A] border border-[#E2E8F0]'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              Masuk
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-[#0F172A] border border-[#E2E8F0]'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Daftar Baru
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'admin'}
              onClick={() => switchMode('admin')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'admin'
                  ? 'bg-white text-[#0F766E] border border-[#E2E8F0] font-semibold'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              Login Admin
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
                <div className="flex-1">
                  <p className="font-medium">{error}</p>
                  {suggestRegister && mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="mt-2 text-xs font-semibold text-[#0F766E] underline hover:text-[#115E59] cursor-pointer"
                    >
                      Lanjutkan ke Pendaftaran Karyawan dengan NIP ini
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {mode === 'login' && (
            <div className="mb-4 flex items-center justify-between gap-2 text-xs">
              <span className="text-[#64748B]">Metode masuk:</span>
              <div className="inline-flex rounded-md border border-[#E2E8F0] bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('credentials');
                    setError(null);
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                    loginMethod === 'credentials'
                      ? 'bg-[#0F766E] text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  User ID &amp; Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('nip');
                    setError(null);
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                    loginMethod === 'nip'
                      ? 'bg-[#0F766E] text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  NIP &amp; Nama
                </button>
              </div>
            </div>
          )}

          {mode === 'admin' && loadingAdminStatus ? (
            <div className="py-10 text-center text-sm text-[#64748B]">
              Memeriksa status aktivasi Administrator...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* LOGIN: User ID & Password */}
              {mode === 'login' && loginMethod === 'credentials' && (
                <>
                  <div>
                    <label
                      htmlFor="auth-userid"
                      className="block text-sm font-medium text-[#0F172A] mb-1.5"
                    >
                      User ID
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-userid"
                        type="text"
                        required
                        value={userId}
                        onChange={(e) => setUserId(e.target.value)}
                        placeholder="Masukkan User ID (contoh: unit@domain.com)"
                        autoComplete="username"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-password"
                      className="block text-sm font-medium text-[#0F172A] mb-1.5"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan Password akun Anda"
                        autoComplete="current-password"
                        className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={
                          showPassword
                            ? 'Sembunyikan password'
                            : 'Tampilkan password'
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* LOGIN (NIP method) OR REGISTER */}
              {((mode === 'login' && loginMethod === 'nip') ||
                mode === 'register') && (
                <>
                  <div>
                    <label
                      htmlFor="auth-nip"
                      className="block text-sm font-medium text-[#0F172A] mb-1.5"
                    >
                      NIP / Nomor Identitas Karyawan
                    </label>
                    <div className="relative">
                      <IdCard className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-nip"
                        type="text"
                        required
                        value={nip}
                        onChange={(e) => setNip(e.target.value)}
                        placeholder="Contoh: 198509122011012008 atau ADM-001"
                        autoComplete="username"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono-tabular bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                      />
                    </div>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Masukkan NIP ASN, PPPK, atau Nomor Identitas tanpa spasi.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-nama"
                      className="block text-sm font-medium text-[#0F172A] mb-1.5"
                    >
                      Nama Karyawan
                    </label>
                    <input
                      id="auth-nama"
                      type="text"
                      required
                      value={nama}
                      onChange={(e) => setNama(e.target.value)}
                      placeholder="Nama lengkap sesuai data kepegawaian"
                      autoComplete="name"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                    />
                  </div>
                </>
              )}

              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-jabatan"
                    className="block text-sm font-medium text-[#0F172A] mb-1.5"
                  >
                    Jabatan / Unit Kerja{' '}
                    <span className="text-[#64748B] font-normal">(opsional)</span>
                  </label>
                  <input
                    id="auth-jabatan"
                    type="text"
                    value={jabatan}
                    onChange={(e) => setJabatan(e.target.value)}
                    placeholder="Contoh: PJ Kluster 2 KIA, Bendahara BOK, Sanitarian"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                  />
                </div>
              )}

              {/* ADMIN LOGIN / CLAIM */}
              {mode === 'admin' && (
                <>
                  <div>
                    <label
                      htmlFor="auth-admin-id"
                      className="block text-sm font-medium text-[#0F172A] mb-1.5"
                    >
                      User ID / NIP Administrator
                    </label>
                    <div className="relative">
                      <IdCard className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-admin-id"
                        type="text"
                        required={adminStatus?.mode !== 'env'}
                        value={adminIdentifier}
                        onChange={(e) => setAdminIdentifier(e.target.value)}
                        placeholder="Contoh: admin@puskesmas.go.id atau NIP Admin"
                        autoComplete="username"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                      />
                    </div>
                  </div>

                  {adminStatus?.mode === 'unclaimed' && (
                    <div>
                      <label
                        htmlFor="auth-admin-nama"
                        className="block text-sm font-medium text-[#0F172A] mb-1.5"
                      >
                        Nama Administrator
                      </label>
                      <input
                        id="auth-admin-nama"
                        type="text"
                        required
                        value={nama}
                        onChange={(e) => setNama(e.target.value)}
                        placeholder="Nama lengkap Administrator"
                        autoComplete="name"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="auth-passcode"
                      className="block text-sm font-medium text-[#0F172A] mb-1.5"
                    >
                      {adminStatus?.mode === 'unclaimed'
                        ? 'Buat Kata Sandi Admin (min. 8 karakter)'
                        : 'Kata Sandi Admin'}
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-passcode"
                        type={showAdminPass ? 'text' : 'password'}
                        required
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="Masukkan kata sandi Administrator"
                        autoComplete={
                          adminStatus?.mode === 'unclaimed'
                            ? 'new-password'
                            : 'current-password'
                        }
                        className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPass((v) => !v)}
                        aria-label={
                          showAdminPass
                            ? 'Sembunyikan kata sandi'
                            : 'Tampilkan kata sandi'
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      >
                        {showAdminPass ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {adminStatus?.mode === 'unclaimed' && (
                    <div>
                      <label
                        htmlFor="auth-passcode-confirm"
                        className="block text-sm font-medium text-[#0F172A] mb-1.5"
                      >
                        Konfirmasi Kata Sandi Admin
                      </label>
                      <input
                        id="auth-passcode-confirm"
                        type={showAdminPass ? 'text' : 'password'}
                        required
                        value={confirmPasscode}
                        onChange={(e) => setConfirmPasscode(e.target.value)}
                        placeholder="Ulangi kata sandi Administrator"
                        autoComplete="new-password"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
                      />
                    </div>
                  )}
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-2.5 px-4 bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading
                  ? 'Memverifikasi...'
                  : mode === 'login'
                    ? 'Masuk ke SIMDATA'
                    : mode === 'register'
                      ? 'Daftarkan & Masuk'
                      : adminStatus?.mode === 'unclaimed'
                        ? 'Aktifkan Admin & Masuk'
                        : 'Masuk sebagai Admin'}
              </button>
            </form>
          )}

          <div className="mt-8 pt-6 border-t border-[#E2E8F0] flex items-start gap-3 text-xs text-[#475569]">
            <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Setiap pembaruan data umum, capaian program, maupun tautan laporan tercatat atas nama dan identitas pengguna yang masuk untuk menjaga akuntabilitas tata kelola Puskesmas Kebonagung.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
