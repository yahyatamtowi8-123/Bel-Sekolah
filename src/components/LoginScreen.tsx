import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Mail,
  Phone,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type {
  AppearanceSettings,
  AuthSession,
  SchoolAccount,
} from '../types/bell';
import {
  evaluateSchoolLoginEligibility,
  findMatchingSchoolAccount,
  generateUsernameFromSchoolName,
  hashPassword,
  isMasterAdminEmail,
  validateRegistrationInput,
  verifyPassword,
} from '../utils/authLogic';
import { signInWithGoogleOnce, signOutFirebase } from '../utils/firebaseSync';
import { BackgroundAccentLayer } from './BackgroundAccentLayer';
import { getThemeMeta } from '../utils/appearanceMeta';

interface LoginScreenProps {
  schoolAccounts: SchoolAccount[];
  appearance: AppearanceSettings;
  showAuthorCredit: boolean;
  masterLogoDataUrl?: string | null;
  externalRedirectError?: string | null;
  onRegisterSchool: (newAccount: SchoolAccount) => Promise<void> | void;
  onSyncAccountsLookup: (identifier?: string) => Promise<SchoolAccount[]>;
  onLoginSuccess: (session: AuthSession) => void;
}

export function LoginScreen({
  schoolAccounts,
  appearance,
  showAuthorCredit,
  masterLogoDataUrl,
  externalRedirectError,
  onRegisterSchool,
  onSyncAccountsLookup,
  onLoginSuccess,
}: LoginScreenProps) {
  const [viewMode, setViewMode] = useState<'login' | 'register'>('login');

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [submittingLogin, setSubmittingLogin] = useState(false);
  const [submittingGoogle, setSubmittingGoogle] = useState(false);

  // Separate registration page state
  const [schoolName, setSchoolName] = useState('');
  const [npsn, setNpsn] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regErrors, setRegErrors] = useState<Record<string, string>>({});
  const [submittingReg, setSubmittingReg] = useState(false);

  const themeMeta = getThemeMeta(appearance.themeId);

  const generatedUsername = useMemo(() => {
    if (!schoolName.trim()) return '';
    return generateUsernameFromSchoolName(
      schoolName,
      schoolAccounts.map((a) => a.username)
    );
  }, [schoolName, schoolAccounts]);

  const handlePasswordLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginNotice(null);

    const rawIdent = identifier.trim();
    if (!rawIdent || !password) {
      setLoginError('Masukkan username/email dan password Anda.');
      return;
    }

    setSubmittingLogin(true);
    try {
      let latestAccounts = schoolAccounts;
      try {
        const refreshed = await onSyncAccountsLookup(rawIdent);
        if (refreshed.length > 0) {
          latestAccounts = refreshed;
        }
      } catch {
        // Offline fallback to cached local accounts
      }

      const account = findMatchingSchoolAccount(latestAccounts, rawIdent);

      const passwordValid = account
        ? await verifyPassword(password, account.passwordHash)
        : false;
      const eligibility = evaluateSchoolLoginEligibility(account, passwordValid);

      if (!eligibility.ok || !account) {
        setLoginError(
          eligibility.message ?? 'Username atau password tidak sesuai.'
        );
        return;
      }

      onLoginSuccess({
        role: 'school_admin',
        userId: account.id,
        username: account.username,
        email: account.email,
        schoolId: account.id,
        schoolName: account.schoolName,
        loggedInAt: new Date().toISOString(),
      });
    } finally {
      setSubmittingLogin(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoginError(null);
    setLoginNotice(null);
    setSubmittingGoogle(true);
    try {
      const { user, redirected } = await signInWithGoogleOnce();
      if (redirected) {
        return;
      }
      if (!user) {
        setLoginError('Gagal memperoleh sesi Google. Silakan coba lagi.');
        return;
      }
      if (!isMasterAdminEmail(user.email)) {
        await signOutFirebase().catch(() => {});
        setLoginError(
          'Akun Google ini tidak terdaftar untuk akses pengelola sistem aplikasi.'
        );
        return;
      }

      onLoginSuccess({
        role: 'master_admin',
        userId: user.uid,
        username: user.email ?? 'admin',
        email: user.email ?? '',
        schoolName: 'Pusat Kontrol Sistem Bel',
        loggedInAt: new Date().toISOString(),
      });
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const msg = err instanceof Error ? err.message : String(err);
      const host =
        typeof window !== 'undefined' ? window.location.hostname : '';
      if (
        code === 'auth/popup-closed-by-user' ||
        msg.includes('popup-closed-by-user')
      ) {
        setLoginError('Jendela login Google ditutup sebelum selesai.');
      } else if (
        code === 'auth/popup-blocked' ||
        msg.includes('popup-blocked')
      ) {
        setLoginError(
          'Pop-up login diblokir oleh browser HP/Tablet. Izinkan pop-up untuk situs ini lalu coba tekan kembali.'
        );
      } else if (
        code === 'auth/unauthorized-domain' ||
        msg.includes('unauthorized-domain')
      ) {
        setLoginError(
          `Domain "${host}" belum diotorisasi di Firebase Console → Authentication → Authorized Domains.`
        );
      } else if (
        msg.includes('disallowed_useragent') ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        setLoginError(
          'Browser dalam aplikasi (seperti WhatsApp/IG) memblokir login Google. Buka tautan ini langsung di Google Chrome atau Safari.'
        );
      } else if (
        code === 'auth/network-request-failed' ||
        msg.includes('network-request-failed')
      ) {
        setLoginError(
          'Koneksi internet terputus saat menghubungi Google. Periksa jaringan Anda lalu coba lagi.'
        );
      } else {
        setLoginError(
          'Gagal masuk menggunakan akun Google. Pastikan pop-up diizinkan dan buka di Chrome/Safari.'
        );
      }
    } finally {
      setSubmittingGoogle(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginNotice(null);

    const validation = validateRegistrationInput({
      schoolName,
      npsn,
      email: regEmail,
      phone,
      password: regPassword,
      confirmPassword,
    });

    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanNpsn = npsn.trim();

    if (schoolAccounts.some((acc) => acc.email.toLowerCase() === cleanEmail)) {
      validation.email = 'Email sekolah ini sudah terdaftar.';
    }
    if (schoolAccounts.some((acc) => acc.npsn.trim() === cleanNpsn)) {
      validation.npsn = 'NPSN ini sudah terdaftar sebelumnya.';
    }

    if (Object.keys(validation).length > 0) {
      setRegErrors(validation);
      return;
    }

    setRegErrors({});
    setSubmittingReg(true);
    try {
      const username = generateUsernameFromSchoolName(
        schoolName,
        schoolAccounts.map((a) => a.username)
      );
      const passwordHash = await hashPassword(regPassword);
      const nowIso = new Date().toISOString();
      const id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `sch-${crypto.randomUUID().slice(0, 12)}`
          : `sch-${Date.now()}`;

      const newAccount: SchoolAccount = {
        id,
        username,
        schoolName: schoolName.trim(),
        npsn: cleanNpsn,
        email: cleanEmail,
        phone: phone.trim(),
        passwordHash,
        status: 'pending',
        role: 'school_admin',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await onRegisterSchool(newAccount);

      setIdentifier(username);
      setPassword('');
      setSchoolName('');
      setNpsn('');
      setRegEmail('');
      setPhone('');
      setRegPassword('');
      setConfirmPassword('');
      setViewMode('login');
      setLoginNotice(
        `Pendaftaran berhasil! Username otomatis Anda: "${username}". Akun sedang menunggu konfirmasi sebelum dapat masuk.`
      );
    } finally {
      setSubmittingReg(false);
    }
  };

  const renderBrandLogo = () => (
    <div className="mx-auto h-16 w-16 rounded-2xl border border-blue-200 dark:border-sky-500/30 bg-white dark:bg-slate-900 shadow-sm flex items-center justify-center overflow-hidden">
      {masterLogoDataUrl ? (
        <img
          src={masterLogoDataUrl}
          alt="Logo Aplikasi Bel Sekolah"
          data-testid="login-brand-logo"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain p-2"
        />
      ) : (
        <Bell
          data-testid="login-brand-bell-fallback"
          className="h-8 w-8 text-blue-700 dark:text-sky-400"
          aria-hidden="true"
        />
      )}
    </div>
  );

  // Separate Page View for New Account Registration
  if (viewMode === 'register') {
    return (
      <div
        data-testid="register-page"
        className="min-h-screen relative flex flex-col items-center justify-center px-4 py-10 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
      >
        <BackgroundAccentLayer
          accent={appearance.bgAccent}
          isDark={themeMeta.isDark}
        />

        <div className="relative z-10 w-full max-w-lg space-y-6">
          <div className="flex items-center justify-between">
            <button
              type="button"
              data-testid="back-to-login-btn"
              onClick={() => {
                setViewMode('login');
                setRegErrors({});
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Kembali ke Halaman Login
            </button>
          </div>

          <div className="text-center space-y-2.5">
            {renderBrandLogo()}
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Pendaftaran Akun Sekolah Baru
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                Lengkapi biodata sekolah di bawah ini. Username akan dibuat otomatis sesuai nama sekolah Anda.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm shadow-lg p-6">
            <form
              data-testid="register-school-form"
              onSubmit={(e) => void handleRegisterSubmit(e)}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="reg-school-name"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Nama Sekolah
                </label>
                <div className="relative">
                  <Building2
                    className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-school-name"
                    type="text"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="Contoh: SMA Negeri 1 Nusantara"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 dark:focus:border-sky-400 focus:outline-none"
                  />
                </div>
                {regErrors.schoolName && (
                  <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                    {regErrors.schoolName}
                  </p>
                )}
                {generatedUsername && (
                  <div
                    data-testid="auto-username-preview"
                    className="mt-2 rounded-lg border border-blue-200 dark:border-sky-800/60 bg-blue-50/70 dark:bg-sky-950/30 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300"
                  >
                    Username otomatis:{' '}
                    <code className="font-mono font-bold text-blue-700 dark:text-sky-400">
                      {generatedUsername}
                    </code>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="reg-npsn"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    NPSN (8 Digit)
                  </label>
                  <div className="relative">
                    <ShieldCheck
                      className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="reg-npsn"
                      type="text"
                      inputMode="numeric"
                      maxLength={8}
                      value={npsn}
                      onChange={(e) => setNpsn(e.target.value.replace(/\D/g, ''))}
                      placeholder="12345678"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-blue-600 dark:focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                  {regErrors.npsn && (
                    <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                      {regErrors.npsn}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-phone"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Nomor HP
                  </label>
                  <div className="relative">
                    <Phone
                      className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="reg-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="081234567890"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 dark:focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                  {regErrors.phone && (
                    <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                      {regErrors.phone}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Email Sekolah / Operator
                </label>
                <div className="relative">
                  <Mail
                    className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-email"
                    type="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="operator@sekolah.sch.id"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 dark:focus:border-sky-400 focus:outline-none"
                  />
                </div>
                {regErrors.email && (
                  <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                    {regErrors.email}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <KeyRound
                      className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="reg-password"
                      type={showRegPassword ? 'text' : 'password'}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Min. 6 karakter"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-9 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 dark:focus:border-sky-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword((v) => !v)}
                      aria-label={showRegPassword ? 'Sembunyikan password' : 'Lihat password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showRegPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {regErrors.password && (
                    <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                      {regErrors.password}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-confirm-password"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Konfirmasi Ulang Password
                  </label>
                  <input
                    id="reg-confirm-password"
                    type={showRegPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 dark:focus:border-sky-400 focus:outline-none"
                  />
                  {regErrors.confirmPassword && (
                    <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                      {regErrors.confirmPassword}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingReg}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white transition-colors disabled:opacity-60 cursor-pointer"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                {submittingReg
                  ? 'Mendaftarkan Akun...'
                  : 'Daftarkan Akun Sekolah'}
              </button>
            </form>
          </div>

          {showAuthorCredit && (
            <p className="text-center text-[10.5px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap tracking-tight">
              Application Created By: Tamtowi Yahya
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="login-screen"
      className="min-h-screen relative flex flex-col items-center justify-center px-4 py-10 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
    >
      <BackgroundAccentLayer
        accent={appearance.bgAccent}
        isDark={themeMeta.isDark}
      />

      <div className="relative z-10 w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2.5">
          {renderBrandLogo()}
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Bel Sekolah Otomatis Dwibahasa
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
              Masuk untuk mengelola jadwal, siaran langsung, dan sistem audio sekolah Anda.
            </p>
          </div>
        </div>

        {/* Single Unified Login Card (Confidential Google Sign-In) */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm shadow-lg p-6 space-y-5">
          {(loginError || externalRedirectError) && (
            <div
              role="alert"
              data-testid="login-error"
              className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:text-red-200 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{loginError || externalRedirectError}</span>
            </div>
          )}

          {loginNotice && (
            <div
              role="status"
              data-testid="login-notice"
              className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex items-start gap-2"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{loginNotice}</span>
            </div>
          )}

          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div>
              <label
                htmlFor="login-identifier"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Username atau Email
              </label>
              <input
                id="login-identifier"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Contoh: smanegeri1nusantara"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 dark:focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password akun"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3.5 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 dark:focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingLogin}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 px-4 py-2.5 text-sm font-bold text-white transition-colors disabled:opacity-60 cursor-pointer"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {submittingLogin ? 'Memverifikasi Akun...' : 'Masuk'}
            </button>
          </form>

          {/* Neutral Google Sign-In Section — ZERO mention of Master Admin */}
          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            <span className="mx-3 text-[11px] font-medium text-slate-400">
              atau
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          </div>

          <button
            type="button"
            data-testid="google-signin-btn"
            disabled={submittingGoogle}
            onClick={() => void handleGoogleLogin()}
            className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>
              {submittingGoogle ? 'Menghubungkan Google...' : 'Masuk dengan Akun Google'}
            </span>
          </button>

          {/* Navigates directly to separate Registration Page */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              data-testid="open-register-page-btn"
              onClick={() => {
                setLoginError(null);
                setRegErrors({});
                setViewMode('register');
              }}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <UserPlus className="h-4 w-4 text-blue-700 dark:text-sky-400" aria-hidden="true" />
              Belum punya akun? Daftar Akun Baru
            </button>
          </div>
        </div>

        {showAuthorCredit && (
          <p className="text-center text-[10.5px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap tracking-tight">
            Application Created By: Tamtowi Yahya
          </p>
        )}
      </div>
    </div>
  );
}
