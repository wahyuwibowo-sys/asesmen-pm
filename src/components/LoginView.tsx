import React, { useEffect, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import {
  AlertCircle,
  Cloud,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  LogIn,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { DEFAULT_CAMPUS_HERO, INITIAL_DATABASE } from '../data/seedData';
import { auth, googleProvider } from '../firebase';
import { AppDatabase, SchoolSettings, User, UserRole } from '../types';
import { SchoolLogo } from './SchoolLogo';

interface LoginViewProps {
  school: SchoolSettings;
  externalError?: string;
  onClearExternalError?: () => void;
  onSchoolLoginSuccess: (payload: { token: string; user: User; db: AppDatabase }) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin Sekolah',
  guru: 'Guru Mapel',
  murid: 'Murid',
};

const DEMO_SCHOOL_USERS = INITIAL_DATABASE.users.filter((u) => u.role !== 'admin');

export const LoginView: React.FC<LoginViewProps> = ({
  school,
  externalError,
  onClearExternalError,
  onSchoolLoginSuccess,
}) => {
  const [loginMode, setLoginMode] = useState<'school' | 'admin'>('school');
  const [roleFilter, setRoleFilter] = useState<'semua' | 'guru' | 'murid'>('semua');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Admin Login States (Google OR Local Admin Passcode/Password)
  const [isSigningInAdmin, setIsSigningInAdmin] = useState(false);
  const [adminStatusLoading, setAdminStatusLoading] = useState(true);
  const [adminAuthStatus, setAdminAuthStatus] = useState<{
    envConfigured: boolean;
    hasClaimedPassword: boolean;
  }>({ envConfigured: false, hasClaimedPassword: false });
  const [adminUsername, setAdminUsername] = useState('admin');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [claimPassword, setClaimPassword] = useState('');
  const [claimConfirm, setClaimConfirm] = useState('');
  const [isSubmittingAdminLocal, setIsSubmittingAdminLocal] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const displayedError = errorMsg || externalError || '';
  const hasLocalAdminCredential =
    adminAuthStatus.envConfigured || adminAuthStatus.hasClaimedPassword;

  useEffect(() => {
    let active = true;
    fetch('/api/auth/admin-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { envConfigured?: boolean; hasClaimedPassword?: boolean } | null) => {
        if (!active || !data) return;
        setAdminAuthStatus({
          envConfigured: Boolean(data.envConfigured),
          hasClaimedPassword: Boolean(data.hasClaimedPassword),
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setAdminStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const performLoginRequest = async (payload: {
    username: string;
    password: string;
    roleFilter: string;
  }) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const rawText = await res.text();
    let data: {
      token?: string;
      user?: User;
      db?: AppDatabase;
      error?: string;
      code?: string;
    } = {};
    try {
      data = rawText ? (JSON.parse(rawText) as typeof data) : {};
    } catch {
      data = {};
    }

    if (!res.ok || !data.token || !data.user || !data.db) {
      if (data.code === 'ADMIN_NOT_CLAIMED') {
        setLoginMode('admin');
      } else if (res.status === 403 && data.error?.includes('Guru Mapel')) {
        setLoginMode('school');
        setRoleFilter('guru');
        setUsername(payload.username);
      }
      setErrorMsg(
        data.error ||
          (res.status >= 500
            ? `Server autentikasi mengalami gangguan (${res.status}). Silakan coba beberapa saat lagi.`
            : res.status === 404
              ? 'Endpoint autentikasi (/api/auth/login) tidak ditemukan pada deployment.'
              : 'Gagal masuk. Periksa username dan kata sandi Anda.')
      );
      return;
    }

    onSchoolLoginSuccess({
      token: data.token,
      user: data.user,
      db: data.db,
    });
  };

  const handleSchoolSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    onClearExternalError?.();
    if (!username.trim() || !password) {
      setErrorMsg('Username dan kata sandi wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      await performLoginRequest({
        username: username.trim(),
        password,
        roleFilter,
      });
    } catch {
      setErrorMsg(
        'Tidak dapat terhubung ke server autentikasi. Periksa koneksi internet lalu coba lagi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdminLocalLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    onClearExternalError?.();
    if (!adminUsername.trim() || !adminPassword) {
      setErrorMsg('Username dan kata sandi Admin wajib diisi.');
      return;
    }
    setIsSubmittingAdminLocal(true);
    try {
      await performLoginRequest({
        username: adminUsername.trim(),
        password: adminPassword,
        roleFilter: 'admin',
      });
    } catch {
      setErrorMsg(
        'Tidak dapat terhubung ke server autentikasi. Periksa koneksi internet lalu coba lagi.'
      );
    } finally {
      setIsSubmittingAdminLocal(false);
    }
  };

  const handleAdminClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    onClearExternalError?.();
    const clean = claimPassword.trim();
    if (clean.length < 6) {
      setErrorMsg('Kata sandi Admin minimal 6 karakter.');
      return;
    }
    if (clean !== claimConfirm.trim()) {
      setErrorMsg('Konfirmasi kata sandi Admin tidak cocok.');
      return;
    }

    setIsSubmittingAdminLocal(true);
    try {
      const res = await fetch('/api/auth/admin-claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: clean }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: User;
        db?: AppDatabase;
        error?: string;
      };
      if (!res.ok || !data.token || !data.user || !data.db) {
        setErrorMsg(data.error || 'Gagal mengaktifkan kata sandi Admin.');
        return;
      }
      setAdminAuthStatus((prev) => ({ ...prev, hasClaimedPassword: true }));
      onSchoolLoginSuccess({
        token: data.token,
        user: data.user,
        db: data.db,
      });
    } catch {
      setErrorMsg('Tidak dapat terhubung ke server autentikasi.');
    } finally {
      setIsSubmittingAdminLocal(false);
    }
  };

  const handleAdminGoogleSignIn = async () => {
    setErrorMsg('');
    onClearExternalError?.();
    setIsSigningInAdmin(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg(
          'Jendela masuk Google ditutup sebelum selesai. Anda dapat mencoba lagi atau masuk dengan kata sandi Admin di bawah.'
        );
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg(
          'Pop-up Google diblokir peramban. Izinkan pop-up atau gunakan akses Admin dengan kata sandi di bawah.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setErrorMsg(
          `Domain "${host || 'pratinjau'}" belum terdaftar di Firebase Authorized Domains. Gunakan login Admin dengan username & kata sandi di atas, atau daftarkan domain ini di Firebase Console.`
        );
      } else {
        setErrorMsg(
          err instanceof Error
            ? `Gagal masuk Admin dengan Google: ${err.message}`
            : 'Gagal menghubungkan akun email Admin ke Firebase.'
        );
      }
    } finally {
      setIsSigningInAdmin(false);
    }
  };

  const handleQuickFill = (u: User) => {
    setLoginMode('school');
    setUsername(u.username);
    setPassword(u.password);
    setRoleFilter(u.role === 'guru' ? 'guru' : 'murid');
    setErrorMsg('');
    onClearExternalError?.();
    setShowDemoModal(false);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Institutional Showcase Panel */}
      <div className="relative lg:col-span-7 bg-[#0f2942] text-white flex flex-col justify-between overflow-hidden min-h-[280px] lg:min-h-screen">
        {!heroImgFailed ? (
          <img
            src={DEFAULT_CAMPUS_HERO}
            alt={`Lingkungan Sekolah ${school.schoolName}`}
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0a1b2e] via-[#0f2942] to-[#0f766e]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a1b2e]/95 via-[#0f2942]/75 to-[#0a1b2e]/50" />

        {/* Top Institutional Header */}
        <div className="relative z-10 p-6 sm:p-10 flex items-center gap-4">
          <div className="p-2 bg-white/95 rounded-2xl shadow-md">
            <SchoolLogo
              customLogoDataUrl={school.customLogoDataUrl}
              schoolName={school.schoolName}
              size="lg"
            />
          </div>
          <div>
            <p className="text-xs font-medium text-teal-200 tracking-wide">
              Tahun Pelajaran {school.academicYear} · Semester {school.semester}
            </p>
            <h2 className="text-lg sm:text-xl font-bold text-white leading-tight mt-0.5">
              {school.schoolName}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5 line-clamp-1">{school.address}</p>
          </div>
        </div>

        {/* Bottom Pedagogical Overview */}
        <div className="relative z-10 p-6 sm:p-10 lg:pb-12 max-w-2xl">
          <p className="text-xs font-semibold text-teal-300 mb-2">
            Platform Evaluasi Terpadu Kurikulum Nasional
          </p>
          <h1 className="text-2xl sm:text-4xl font-bold text-white leading-tight [text-wrap:balance]">
            Sistem Asesmen Pembelajaran Mendalam
          </h1>
          <p className="text-sm sm:text-base text-slate-200 mt-3 leading-relaxed">
            Mengukur capaian belajar secara utuh melalui tiga tahapan berkesinambungan yang terstruktur
            dan bebas gangguan.
          </p>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 pt-6 border-t border-white/15">
            <div>
              <p className="text-xs font-mono text-teal-300">01. Memahami</p>
              <p className="text-sm font-semibold text-white mt-0.5">Asesmen Awal</p>
              <p className="text-xs text-slate-300 mt-0.5">Pemetaan kesiapan belajar awal murid</p>
            </div>
            <div>
              <p className="text-xs font-mono text-teal-300">02. Mengaplikasi</p>
              <p className="text-sm font-semibold text-white mt-0.5">Formatif & Refleksi</p>
              <p className="text-xs text-slate-300 mt-0.5">Studi kasus nyata dan jurnal metakognitif</p>
            </div>
            <div>
              <p className="text-xs font-mono text-teal-300">03. Mengevaluasi</p>
              <p className="text-sm font-semibold text-white mt-0.5">Sumatif Terkendali</p>
              <p className="text-xs text-slate-300 mt-0.5">Ujian bertoken dengan pengawas tab</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Login Card Panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 bg-slate-50">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Masuk ke Portal</h2>
              <p className="text-xs text-slate-600 mt-1">
                Pilih tab Guru & Murid atau Admin Sekolah untuk masuk ke dashboard.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDemoModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Info className="w-4 h-4" />
              Akun Demo
            </button>
          </div>

          {/* Primary Login Mode Switcher: Guru/Murid vs Admin Sekolah */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setLoginMode('school');
                setErrorMsg('');
                onClearExternalError?.();
              }}
              className={`py-2 px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                loginMode === 'school'
                  ? 'bg-white text-[#0f2942] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Guru & Murid
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMode('admin');
                setErrorMsg('');
                onClearExternalError?.();
              }}
              className={`py-2 px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                loginMode === 'admin'
                  ? 'bg-white text-[#0f2942] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Admin Sekolah
            </button>
          </div>

          {loginMode === 'school' ? (
            <form onSubmit={handleSchoolSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Filter Peran
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
                  {(
                    [
                      { id: 'semua', label: 'Semua' },
                      { id: 'guru', label: 'Guru' },
                      { id: 'murid', label: 'Murid' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setRoleFilter(tab.id);
                        setErrorMsg('');
                      }}
                      className={`py-1.5 px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        roleFilter === tab.id
                          ? 'bg-white text-[#0f2942] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="login-username" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Contoh: guru.ika atau murid.rizky"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 transition-colors"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Kata Sandi
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full pl-3.5 pr-11 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-700 rounded-lg"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {displayedError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700 leading-relaxed">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <p>{displayedError}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 bg-[#0f2942] hover:bg-[#163a5c] disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 min-h-[44px]"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Memverifikasi Akun...
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    Masuk ke Portal
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-4 pt-1">
              {adminStatusLoading ? (
                <div className="py-4 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                  Memeriksa status akses Admin...
                </div>
              ) : hasLocalAdminCredential ? (
                <form onSubmit={handleAdminLocalLogin} className="space-y-3">
                  <div>
                    <label
                      htmlFor="admin-username"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Username Admin
                    </label>
                    <input
                      id="admin-username"
                      type="text"
                      autoComplete="username"
                      required
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      placeholder="admin"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-password"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Kata Sandi Admin
                    </label>
                    <div className="relative">
                      <input
                        id="admin-password"
                        type={showAdminPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Masukkan kata sandi Admin"
                        className="w-full pl-3.5 pr-11 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword((prev) => !prev)}
                        aria-label={showAdminPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-700 rounded-lg"
                      >
                        {showAdminPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmittingAdminLocal}
                    className="w-full py-2.5 px-4 bg-[#0f2942] hover:bg-[#163a5c] disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 min-h-[44px]"
                  >
                    {isSubmittingAdminLocal ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Memverifikasi Admin...
                      </>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4" />
                        Masuk sebagai Admin
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <form
                  onSubmit={handleAdminClaimSubmit}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Atur Kata Sandi Admin Pertama Kali
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Buat kata sandi untuk username <span className="font-mono font-semibold text-slate-900">admin</span> agar dapat langsung masuk.
                    </p>
                  </div>
                  <div>
                    <label
                      htmlFor="claim-admin-pass"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Kata Sandi Baru (min. 6 karakter)
                    </label>
                    <input
                      id="claim-admin-pass"
                      type="password"
                      required
                      minLength={6}
                      value={claimPassword}
                      onChange={(e) => setClaimPassword(e.target.value)}
                      placeholder="Buat kata sandi Admin"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="claim-admin-confirm"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Ulangi Kata Sandi
                    </label>
                    <input
                      id="claim-admin-confirm"
                      type="password"
                      required
                      minLength={6}
                      value={claimConfirm}
                      onChange={(e) => setClaimConfirm(e.target.value)}
                      placeholder="Ketik ulang kata sandi"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmittingAdminLocal}
                    className="w-full py-2.5 px-4 bg-[#0f2942] hover:bg-[#163a5c] disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 min-h-[42px]"
                  >
                    {isSubmittingAdminLocal ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Menyimpan Kata Sandi...
                      </>
                    ) : (
                      <>
                        <KeyRound className="w-4 h-4" />
                        Aktifkan & Masuk Admin
                      </>
                    )}
                  </button>
                </form>
              )}

              {displayedError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700 leading-relaxed">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <p>{displayedError}</p>
                </div>
              )}

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink mx-3 text-[11px] font-medium text-slate-500">
                  atau sinkronisasi cloud
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <button
                type="button"
                disabled={isSigningInAdmin}
                onClick={handleAdminGoogleSignIn}
                className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-300 disabled:opacity-60 text-slate-800 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 min-h-[42px]"
              >
                {isSigningInAdmin ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                    Menghubungkan Email Google...
                  </>
                ) : (
                  <>
                    <Cloud className="w-4 h-4 text-teal-600" />
                    Masuk Admin dengan Email Google
                  </>
                )}
              </button>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex items-start gap-2.5 text-xs text-slate-500 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <p>
              Akun Guru dan Murid dibuat serta dikelola oleh Admin Sekolah. Pendaftaran mandiri
              murid dinonaktifkan demi keamanan data asesmen.
            </p>
          </div>
        </div>
      </div>

      {/* Info Akun Demo Modal (Guru & Murid Only) */}
      {showDemoModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-teal-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Akun Siap Uji Coba (Guru & Murid)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Klik Gunakan untuk mengisi form masuk. Akun Admin tersedia pada tab Admin Sekolah.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDemoModal(false)}
                aria-label="Tutup"
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto divide-y divide-slate-100">
              {DEMO_SCHOOL_USERS.map((u) => (
                <div key={u.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <span className="truncate">{u.name}</span>
                      <span className="text-xs font-medium text-teal-700">
                        · {ROLE_LABELS[u.role]}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">
                      Username: <span className="text-slate-800 font-semibold">{u.username}</span> ·
                      Sandi: <span className="text-slate-800 font-semibold">{u.password}</span>
                      {u.kelas ? ` · Kelas ${u.kelas}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickFill(u)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Gunakan
                  </button>
                </div>
              ))}
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
              <span>Token Ujian Sumatif Bawaan:</span>
              <span className="font-mono font-semibold text-[#0f2942]">
                Informatika/KKA: KKA2026 · Matematika: MAT2026
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
