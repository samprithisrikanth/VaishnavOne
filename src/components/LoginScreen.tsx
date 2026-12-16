import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Lock,
  User,
  ShieldCheck,
  Building2,
  Workflow,
  BrainCircuit,
  CheckCircle2,
  Flower2,
} from 'lucide-react';
import { signIn, signUp } from '@/lib/auth';
import type { User as AppUser } from '@/types';

type AuthMode = 'login' | 'signup';
type DepartmentOption = { id: string; name: string; code?: string };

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

const demoAccounts = [
  { role: 'Super Admin', email: 'superadmin@demo.vaishnavone.test' },
  { role: 'Campus Admin', email: 'campusadmin@demo.vaishnavone.test' },
  { role: 'HOD · CS', email: 'hod.cs@demo.vaishnavone.test' },
  { role: 'HOD · Bcom', email: 'hod.bcom@demo.vaishnavone.test' },
  { role: 'Faculty / Staff · CS', email: 'staff.cs@demo.vaishnavone.test' },
  { role: 'Student · CS', email: 'student.cs@demo.vaishnavone.test' },
  { role: 'Student · Bcom', email: 'student.bcom@demo.vaishnavone.test' },
  { role: 'Security', email: 'security@demo.vaishnavone.test' },
  { role: 'Maintenance · CS', email: 'maintenance.cs@demo.vaishnavone.test' },
  { role: 'Maintenance · Bcom', email: 'maintenance.bcom@demo.vaishnavone.test' },
  { role: 'Event Coordinator · CS', email: 'events.cs@demo.vaishnavone.test' },
  { role: 'Apollo Shine Caretaker', email: 'medical_caretaker@demo.vaishnavone.test' },
];



// Shared input class
const inputBase =
  'h-11 w-full rounded-lg border bg-white pl-10 pr-4 text-sm text-[#30243D] outline-none transition placeholder:text-[#9C92A8] disabled:cursor-not-allowed disabled:opacity-60 ' +
  'border-[#E2DCEB] hover:border-[#B7A6CB] focus:border-[#7650A8] focus:ring-2 focus:ring-[#7650A8]/12';

export function LoginScreen({ onLogin }: { onLogin: (user?: AppUser) => Promise<void> | void }) {
  const [mode, setMode]               = useState<AuthMode>('login');
  const [name, setName]               = useState('');
  const [email, setEmail]             = useState('');
  const [password, setPassword]       = useState('');
  const [showPassword, setShowPw]     = useState(false);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState('');
  const [message, setMessage]         = useState('');
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [departmentId, setDepartmentId] = useState('');
  const [registerNumber, setRegisterNumber] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [section, setSection] = useState('');
  const [demoHint, setDemoHint] = useState('');
  const passwordRef = useRef<HTMLInputElement>(null);
  const showDemoAccess = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_ACCESS === 'true';

  useEffect(() => {
    let active = true;
    void api.auth.getDepartments().then((result: { data?: DepartmentOption[] }) => {
      if (!active) return;
      const rows = result.data ?? [];
      setDepartments(rows);
      setDepartmentId(rows[0]?.id ?? '');
    }).catch(() => { if (active) setDepartments([]); });
    return () => { active = false; };
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (mode === 'signup' && !name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (mode === 'signup' && !departmentId) {
      setError('Create or select your campus department before creating a student account.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const data = await signUp(name.trim(), email.trim().toLowerCase(), password, departmentId, { registerNumber, academicYear, section });
        if (!data.session) {
          setMessage('Account created! Please check your email to confirm before signing in.');
          setMode('login');
          setPassword('');
          return;
        }
        await onLogin(data.user);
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
    setShowPw(false);
    setDemoHint('');
  };

  const chooseDemoAccount = (account: (typeof demoAccounts)[number]) => {
    setEmail(account.email);
    setPassword('');
    setError('');
    setMessage('');
    setDemoHint(`${account.role} selected. Enter the shared password used when the demo data was seeded.`);
    window.requestAnimationFrame(() => passwordRef.current?.focus());
  };

  return (
    /* Full viewport — no overflow on the outer shell */
    <div className="min-h-screen bg-[#F3F0F7] flex items-center justify-center p-4 font-sans">

      <div className="
        w-full max-w-[1200px] overflow-hidden bg-white
        rounded-2xl shadow-[0_12px_60px_rgba(40,22,64,0.14)]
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
                {mode === 'login' ? 'Your campus workspace' : 'Get started'}
              </p>
              <h2 className="text-[26px] font-bold leading-tight tracking-tight text-[#281640]">
                {mode === 'login' ? 'Welcome back' : 'Create your account'}
              </h2>
              <p className="mt-1.5 text-sm text-[#786D83]">
                {mode === 'login'
                  ? 'Sign in to access your VaishnavOne dashboard.'
                  : 'Create a student account to access campus services.'}
              </p>
            </div>

            {mode === 'login' && showDemoAccess && (
              <section
                aria-label="Demo account access"
                className="mb-5 rounded-xl border border-[#DCCAF0] bg-[#F8F3FC] p-3.5 shadow-sm shadow-[#7650A8]/5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#30243D]">Quick demo access</h3>
                    <p className="mt-0.5 text-[11px] text-[#86788F]">Choose a role to fill its demo email.</p>
                  </div>
                  <span className="rounded-full bg-[#EEE3F8] px-2.5 py-1 text-[10px] font-semibold text-[#68409A]">{demoAccounts.length} accounts</span>
                </div>
                <div className="mt-3">
                  <label htmlFor="demo-role" className="sr-only">Choose a demo role</label>
                  <select
                    id="demo-role"
                    value={demoAccounts.some((account) => account.email === email) ? email : ''}
                    disabled={loading}
                    onChange={(event) => {
                      const account = demoAccounts.find((item) => item.email === event.target.value);
                      if (account) chooseDemoAccount(account);
                    }}
                    className="h-11 w-full rounded-lg border border-[#CBB5DD] bg-white px-3 text-sm font-medium text-[#4D2F75] outline-none transition hover:border-[#9E78C2] focus:border-[#7650A8] focus:ring-2 focus:ring-[#7650A8]/20 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <option value="">Select a demo role…</option>
                    {demoAccounts.map((account) => (
                      <option key={account.email} value={account.email}>
                        {account.role}
                      </option>
                    ))}
                  </select>
                </div>
                {demoHint && <p className="mt-2 text-[11px] leading-4 text-[#7650A8]" role="status">{demoHint}</p>}
              </section>
            )}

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
            <form onSubmit={handleSubmit} className="space-y-4">

              {/* Full name (signup only) */}
              {mode === 'signup' && (
                <div>
                  <label htmlFor="full-name" className="block text-[13px] font-semibold text-[#463750] mb-1.5">
                    Full name
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#988BA3]" />
                    <input
                      id="full-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      autoComplete="name"
                      required
                      disabled={loading}
                      className={inputBase}
                    />
                  </div>
                </div>
              )}

              {mode === 'signup' && (
                <div className="grid grid-cols-3 gap-2">
                  <label className="min-w-0 text-[11px] font-semibold text-[#463750]">
                    Register no. <span className="font-normal text-[#988BA3]">(optional)</span>
                    <input value={registerNumber} onChange={(e) => setRegisterNumber(e.target.value)} maxLength={40} disabled={loading} className="mt-1 h-10 w-full rounded-lg border border-[#E2DCEB] bg-white px-2 text-sm font-normal text-[#30243D] outline-none focus:border-[#7650A8]" placeholder="Register no." />
                  </label>
                  <label className="min-w-0 text-[11px] font-semibold text-[#463750]">
                    Year <span className="font-normal text-[#988BA3]">(optional)</span>
                    <input value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} maxLength={30} disabled={loading} className="mt-1 h-10 w-full rounded-lg border border-[#E2DCEB] bg-white px-2 text-sm font-normal text-[#30243D] outline-none focus:border-[#7650A8]" placeholder="e.g. II" />
                  </label>
                  <label className="min-w-0 text-[11px] font-semibold text-[#463750]">
                    Section <span className="font-normal text-[#988BA3]">(optional)</span>
                    <input value={section} onChange={(e) => setSection(e.target.value)} maxLength={20} disabled={loading} className="mt-1 h-10 w-full rounded-lg border border-[#E2DCEB] bg-white px-2 text-sm font-normal text-[#30243D] outline-none focus:border-[#7650A8]" placeholder="e.g. A" />
                  </label>
                </div>
              )}

              {mode === 'signup' && (
                <div>
                  <label htmlFor="department" className="block text-[13px] font-semibold text-[#463750] mb-1.5">Department</label>
                  <select id="department" value={departmentId} onChange={(e)=>setDepartmentId(e.target.value)} required disabled={loading || departments.length===0} className="h-11 w-full rounded-lg border border-[#E2DCEB] bg-white px-3 text-sm text-[#30243D]">
                    <option value="">Select your department</option>
                    {departments.map((d)=><option key={d.id} value={d.id}>{d.name}{d.code?` (${d.code})`:''}</option>)}
                  </select>
                  {departments.length===0 && <p className="mt-1 text-[11px] text-amber-700">No departments are configured yet. Ask the Super Admin to create departments first.</p>}
                </div>
              )}

              {/* Email */}
              <div>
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
                    placeholder="name@college.edu"
                    autoComplete="email"
                    required
                    disabled={loading}
                    className={inputBase}
                  />
                </div>
              </div>


              {/* Password */}
              <div>
                <label htmlFor="password" className="block text-[13px] font-semibold text-[#463750] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#988BA3]" />
                  <input
                    id="password"
                      ref={passwordRef}
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    minLength={8}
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
              </div>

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
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Please wait...
                  </>
                ) : (
                  <>
                    {mode === 'login' ? 'Sign in to workspace' : 'Create account'}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </>
                )}
              </button>
            </form>

            {/* Switch mode */}
            <div className="mt-5 text-center">
              <p className="text-sm text-[#786D83]">
                {mode === 'login'
                  ? "Don't have a student account?"
                  : 'Already have an account?'}
              </p>
              <button
                type="button"
                disabled={loading}
                onClick={() => changeMode(mode === 'login' ? 'signup' : 'login')}
                className="
                  mt-1.5 inline-flex items-center gap-1 text-sm font-semibold
                  text-[#7650A8] hover:text-[#4D2F75] hover:underline
                  transition-colors disabled:opacity-50
                "
              >
                {mode === 'login' ? 'Create a student account' : 'Sign in instead'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Security note: the demo panel already explains demo sign-in. */}
            {!(mode === 'login' && showDemoAccess) && (
              <div className="mt-5 border-t border-[#EAE3EF] pt-4 flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#7650A8]" />
                <p className="text-[11px] leading-5 text-[#92869D]">
                  Secure access for students, staff, security, maintenance and
                  administrators. Non-student accounts are provisioned through
                  the Super Admin panel.
                </p>
              </div>
            )}

          </div>
        </main>
      </div>
    </div>
  );
}
