import { useRef, useState, type FormEvent } from 'react';
import { Loader } from '@/components/ui/Loader';
import { api } from '@/lib/api';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Mail,
  Lock,
  ShieldCheck,
  Building2,
  Workflow,
  BrainCircuit,
  CheckCircle2,
  Flower2,
} from 'lucide-react';
import { signIn } from '@/lib/auth';
import type { User as AppUser } from '@/types';

type AuthMode = 'login' | 'contact' | 'reset';

const showDemoAccess = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_ACCESS === 'true';
const demoRoles = ['Student', 'Staff', 'HOD', 'Librarian', 'Canteen Staff', 'Event Coordinator', 'Apollo Shine Caretaker', 'Maintenance Staff', 'Security', 'Super Admin', 'Campus Admin'];
const demoEmails: Record<string, string> = {
  Student: 'student.demo@sdnbvc.edu.in',
  Staff: 'staff.demo@sdnbvc.edu.in',
  HOD: 'hod.demo@sdnbvc.edu.in',
  Librarian: 'librarian.demo@sdnbvc.edu.in',
  'Canteen Staff': 'canteenstaff.demo@sdnbvc.edu.in',
  'Event Coordinator': 'eventcoordinator.demo@sdnbvc.edu.in',
  'Apollo Shine Caretaker': 'caretaker.demo@sdnbvc.edu.in',
  'Maintenance Staff': 'maintenancestaff.demo@sdnbvc.edu.in',
  Security: 'security.demo@sdnbvc.edu.in',
  'Super Admin': 'superadmin.demo@sdnbvc.edu.in',
  'Campus Admin': 'campusadmin.demo@sdnbvc.edu.in',
};

const features = [
  {
    icon: Building2,
    title: 'Connected campus',
    description: 'Access campus services and facilities easily.',
  },
  {
    icon: Workflow,
    title: 'Easy management',
    description: 'Handle requests, bookings and approvals.',
  },
  {
    icon: BrainCircuit,
    title: 'Smart assistance',
    description: 'Get helpful answers and campus insights.',
  },
];

// Shared input class
const inputBase =
  'h-11 w-full rounded-lg border bg-white pl-10 pr-4 text-sm text-[#30243D] outline-none transition placeholder:text-[#9C92A8] disabled:cursor-not-allowed disabled:opacity-60 ' +
  'border-[#E2DCEB] hover:border-[#B7A6CB] focus:border-[#7650A8] focus:ring-2 focus:ring-[#7650A8]/12';

export function LoginScreen({ onLogin, resetToken, onResetComplete, onResetCancel }: { onLogin: (user?: AppUser) => Promise<void> | void; resetToken?: string; onResetComplete?: () => void; onResetCancel?: () => void }) {
  const [demoRole, setDemoRole] = useState('');
  const [mode, setMode]               = useState<AuthMode>(resetToken ? 'reset' : 'login');
  const [email, setEmail]             = useState('');
  const [password, setPassword]       = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPw]     = useState(false);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState('');
  const [message, setMessage]         = useState('');
  const passwordRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (mode === 'login' && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (mode === 'reset' && password.length < 8) {
      setError('New password must contain at least 8 characters.');
      return;
    }
    if (mode === 'reset' && new TextEncoder().encode(password).length > 72) {
      setError('Please shorten your password. It can contain up to 72 UTF-8 bytes.');
      return;
    }
    if (mode === 'reset' && password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'reset') {
        if (!resetToken) throw new Error('This password reset link is invalid or expired.');
        const result = await api.auth.resetPassword(resetToken, password);
        if (result.error) throw new Error(result.error.message || 'Unable to reset your password.');
        setMessage('Your password has been reset. Sign in with your new password.');
        setMode('login');
        setPassword('');
        setConfirmPassword('');
        onResetComplete?.();
      } else {
        const data = await signIn(email.trim().toLowerCase(), password);
        await onLogin(data.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const changeMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setMessage('');
    setPassword('');
    setConfirmPassword('');
    setShowPw(false);
  };



  return (
    /* Full viewport — no overflow on the outer shell */
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top_left,#e8ddf8,transparent_65%)] bg-[#F3F0F7] flex items-center justify-center p-4 font-sans">

      <div className="
        w-full max-w-[1200px] overflow-hidden bg-white
        rounded-3xl shadow-[0_12px_60px_rgba(40,22,64,0.14)]
        flex flex-col lg:flex-row
        min-h-0
      ">

        {/* ── LEFT BRANDING PANEL ─────────────────────────────── */}
        <aside className="
          hidden lg:flex flex-col justify-between bg-cover bg-center
          w-[44%] shrink-0
          bg-[#281640] text-white
          px-10 py-8
        " style={{ backgroundImage: "linear-gradient(rgba(40,22,64,.68), rgba(40,22,64,.78)), url('/vaishnav-campus-building.png')" }}>
          {/* Logo card */}
          <div className="rounded-xl bg-white overflow-hidden shadow-md">
            <img
              src="/vaishnav-one-logo.png"
              alt="VaishnavOne – SDNB Vaishnav College for Women"
              className="w-full h-auto object-contain max-h-[110px] p-3"
            />
          </div>

          {/* Headline */}
          <div className="mt-6 flex-1 flex flex-col justify-center">
            <h1 className="text-[32px] xl:text-[36px] font-bold leading-[1.25] tracking-tight">
              Your Campus.
              <span className="block text-[#DCA6E4] mt-1">
                One Connected Experience.
              </span>
            </h1>

            <p className="mt-4 text-[14px] leading-[1.8] text-[#D0C4DA] max-w-[380px]">
              VaishnavOne brings students, staff and campus administration
              together through one unified platform for smarter campus operations.
            </p>

            {/* Features */}
            <div className="mt-6 divide-y divide-white/10">
              {features.map((f) => {
                const Icon = f.icon;
                return (
                  <div key={f.title} className="group flex items-start gap-3.5 py-4">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.08] text-[#DCA6E4] group-hover:bg-white/[0.14] transition-colors">
                      <Icon className="h-[18px] w-[18px]" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#F5F0F8]">{f.title}</p>
                      <p className="text-[12px] text-[#C0B2CE] mt-0.5">{f.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-white/15 pt-4 mt-2">
            <p className="text-xs text-[#C0B2CE]">© 2026 VaishnavOne</p>
            <div className="flex items-center gap-1.5 text-xs text-[#C0B2CE]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#DCA6E4]" />
              Secure campus access
            </div>
          </div>
        </aside>

        {/* ── RIGHT LOGIN PANEL ────────────────────────────────── */}
        <main className="
          flex-1 flex items-center justify-center
          bg-[#FCFAFD]
          px-6 py-8 sm:px-10
        ">
          <div className="w-full max-w-[400px]">

            {/* Mobile logo */}
            <div className="mb-6 lg:hidden flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-[#F0E8F6] flex items-center justify-center">
                <Flower2 className="h-5 w-5 text-[#7650A8]" />
              </div>
              <div>
                <p className="text-base font-bold text-[#281640] leading-tight">VaishnavOne</p>
                <p className="text-[10px] font-medium text-[#78698A] tracking-widest uppercase">
                  Campus Platform
                </p>
              </div>
            </div>

            {/* Heading */}
            <div className="mb-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7650A8] mb-1">
                {mode === 'login' ? 'Your campus workspace' : mode === 'contact' ? 'Account support' : 'Choose a new password'}
              </p>
              <h2 className="text-[26px] font-bold leading-tight tracking-tight text-[#281640]">
                {mode === 'login' ? 'Welcome back' : mode === 'contact' ? 'Contact admin' : 'Reset your password'}
              </h2>
              <p className="mt-1.5 text-sm text-[#786D83]">
                {mode === 'login'
                  ? 'Sign in to access your VaishnavOne dashboard.'
                  : mode === 'contact'
                    ? 'Ask your campus administrator for help changing your VaishnavOne password.'
                    : 'Choose a new password for your VaishnavOne account.'}
              </p>
            </div>

            {/* Success banner */}
            {message && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2.5 rounded-lg border border-[#CDB7DF] bg-[#F7F1FA] p-3 text-sm text-[#62427F]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                {message}
              </div>
            )}

            {/* Error banner */}
            {error && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            {/* Form */}
            {mode === 'contact' ? (
              <section className="rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50 to-white p-5">
                <div className="mb-3 flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-100 text-brand-700"><Building2 size={20} /></span>
                  <h3 className="font-semibold text-brand-950">College enquiry desk</h3>
                </div>
                <p className="text-sm leading-6 text-slate-700">Email the desk or visit the college office. Include your registered sign-in email so they can direct your request to the administrator. Keep your password private.</p>
                <a href="mailto:query@sdnbvc.edu.in?subject=VaishnavOne%20password%20change%20request" className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-brand-700 px-3 py-3 text-sm font-semibold text-white transition hover:bg-brand-800 focus-visible:outline-brand-600">
                  <Mail size={16} />query@sdnbvc.edu.in
                </a>
              </section>
            ) : <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'login' && showDemoAccess && <div className="rounded-lg border border-[#E2DCEB] bg-[#F7F1FA] p-3">
                <label htmlFor="demo-role" className="mb-1.5 block text-sm font-semibold text-[#463750]">Demo role</label>
                <select id="demo-role" value={demoRole} onChange={e => { setDemoRole(e.target.value); setEmail(demoEmails[e.target.value] || ''); }} className="h-11 w-full rounded-lg border border-[#E2DCEB] bg-white px-3 text-sm text-[#30243D]">
                  <option value="">Select a demo role...</option>
                  {demoRoles.map(role => <option key={role} value={role}>{role}</option>)}
                </select>
                <p className="mt-1 text-xs text-[#786D83]">Select a role to fill its email, then enter your password.</p>
              </div>}

              {/* Email */}
              {mode !== 'reset' && <div>
                <label htmlFor="email" className="block text-[13px] font-semibold text-[#463750] mb-1.5">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#988BA3]" />
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    autoComplete="email"
                    required
                    disabled={loading}
                    className={inputBase}
                  />
                </div>
              </div>}


              {/* Password */}
              {(mode === 'login' || mode === 'reset') && <div>
                <label htmlFor="password" className="block text-[13px] font-semibold text-[#463750] mb-1.5">
                  {mode === 'reset' ? 'New password' : 'Password'}
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#988BA3]" />
                  <input
                    id="password"
                      ref={passwordRef}
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'reset' ? 'Enter a new password' : 'Enter your password'}
                    autoComplete={mode === 'reset' ? 'new-password' : 'current-password'}
                    minLength={8}
                    maxLength={128}
                    required
                    disabled={loading}
                    className={`${inputBase} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-[#988BA3] hover:bg-[#F0E8F6] hover:text-[#7650A8] transition-colors"
                  >
                    {showPassword
                      ? <EyeOff className="h-4 w-4" />
                      : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-[#92869D]">Minimum 8 characters.</p>
              </div>}

              {mode === 'reset' && <div>
                <label htmlFor="confirm-password" className="mb-1.5 block text-[13px] font-semibold text-[#463750]">Confirm new password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#988BA3]" />
                  <input id="confirm-password" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required disabled={loading} className={inputBase} />
                </div>
              </div>}

              {mode === 'login' && <div className="-mt-2 text-right">
                <button type="button" onClick={() => changeMode('contact')} className="text-sm font-semibold text-[#7650A8] hover:text-[#4D2F75] hover:underline" disabled={loading}>Contact admin for password help</button>
              </div>}

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="
                  group mt-1 flex h-11 w-full items-center justify-center gap-2
                  rounded-lg bg-[#7650A8] px-5 text-sm font-semibold text-white
                  transition-colors hover:bg-[#613D91] active:bg-[#4D2F75]
                  focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#7650A8]/20
                  disabled:cursor-not-allowed disabled:opacity-60
                "
              >
                {loading ? (
                  <Loader />
                ) : (
                  <>
                    {mode === 'login' ? 'Sign in to workspace' : 'Reset password'}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </>
                )}
              </button>
            </form>}

            {mode !== 'login' && <div className="mt-5 text-center">
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  changeMode('login');
                  if (mode === 'reset') onResetCancel?.();
                }}
                className="
                  mt-1.5 inline-flex items-center gap-1 text-sm font-semibold
                  text-[#7650A8] hover:text-[#4D2F75] hover:underline
                  transition-colors disabled:opacity-50
                "
              >
                Back to sign in
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>}

              <div className="mt-5 border-t border-[#EAE3EF] pt-4 flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#7650A8]" />
                <p className="text-[11px] leading-5 text-[#92869D]">
                  Secure campus access. Student accounts are provisioned by
                  campus administrators.
                </p>
              </div>

          </div>
        </main>
      </div>
    </div>
  );
}
