import { useEffect, useState } from 'react';
import type { Complaint, Role, User } from '@/types';

import { LoginScreen } from '@/components/LoginScreen';
import { Sidebar, Topbar } from '@/components/Layout';
import { NAV_ITEMS, type PageId } from '@/nav';

import { StudentDashboard } from '@/pages/StudentDashboard';
import { AIAssistant } from '@/pages/AIAssistant';
import { StaffDashboard } from '@/pages/StaffDashboard';
import { AdminDashboard } from '@/pages/AdminDashboard';
import { AnalyticsDashboard } from '@/pages/AnalyticsDashboard';
import { SuperAdminDashboard } from '@/pages/SuperAdminDashboard';
import { MaintenanceDashboard } from '@/pages/MaintenanceDashboard';
import { SecurityDashboard } from '@/pages/SecurityDashboard';

import { getCurrentProfile, signOut } from '@/lib/auth';
import { api } from '@/lib/api';
import { getUnionComplaints } from '@/lib/complaints';

import { HallBookingPage } from '@/modules/hall-booking/HallBookingPage';
import { ClassroomPage } from '@/modules/classrooms/ClassroomPage';
import { GatePassPage } from '@/modules/gate-pass/GatePassPage';
import { LatecomerPage } from '@/modules/latecomers/LatecomerPage';
import { EventsPage } from '@/modules/events/EventsPage';
import { HelpChatbot } from '@/components/HelpChatbot';
import { ToastHost } from '@/components/ui/ToastHost';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState<PageId>('student');
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [mobileNav, setMobileNav] = useState(false);

  const role: Role | null = user?.role ?? null;

  // Load complaints for roles that need the overview
  useEffect(() => {
    if (!user || !['campus_admin', 'super_admin'].includes(user.role)) return;
    let active = true;
    void (async () => {
      try {
        const data = await getUnionComplaints();
        if (active) setComplaints(data);
      } catch (err) {
        console.error('Unable to load complaints:', err);
      }
    })();
    return () => { active = false; };
  }, [user]);

  // Auth state
  useEffect(() => {
    let mounted = true;

    // With PKCE flow (sb_publishable_ keys) the session is restored via the
    // INITIAL_SESSION event fired by onAuthStateChange. Subscribe first so we
    // never miss that event. A fallback timer stops the spinner if no session
    // exists at all (unauthenticated page load).
    const { data: { subscription } } = api.auth.onAuthStateChange(
      (event: string, session: unknown) => {
        if (event === 'SIGNED_OUT' || !session) {
          if (mounted) {
            setUser(null);
            setPage('student');
            setComplaints([]);
            setLoading(false);
          }
          return;
        }
        // INITIAL_SESSION fires when the client restores a persisted session on
        // page load (both implicit and PKCE flows). Handle it the same as
        // SIGNED_IN so that a page refresh does not leave the user logged out.
        if (
          event === 'INITIAL_SESSION' ||
          event === 'SIGNED_IN' ||
          event === 'TOKEN_REFRESHED' ||
          event === 'USER_UPDATED'
        ) {
          void getCurrentProfile()
            .then((profile) => {
              if (!mounted) return;
              if (profile) {
                setUser(profile);
                // Only set the page on initial load, not on token refresh.
                if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
                  const first = NAV_ITEMS.find((n) => n.roles.includes(profile.role));
                  setPage(first?.id ?? 'student');
                }
              }
            })
            .catch((err) => console.error('Profile refresh failed:', err))
            .finally(() => { if (mounted) setLoading(false); });
        }
      }
    );

    // If no auth event fires within 3 s (completely unauthenticated), stop
    // the loading spinner so the login screen appears.
    const fallbackTimer = setTimeout(() => {
      if (mounted) setLoading(false);
    }, 3000);

    return () => {
      mounted = false;
      clearTimeout(fallbackTimer);
      subscription.unsubscribe();
    };
  }, []);

  const login = async () => {
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('Your user profile could not be found.');
    setUser(profile);
    const first = NAV_ITEMS.find((n) => n.roles.includes(profile.role));
    setPage(first?.id ?? 'student');
  };

  const logout = async () => {
    try {
      await signOut();
      setUser(null);
      setPage('student');
      setComplaints([]);
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  const updateComplaint = (
    id: string,
    patch: Partial<Complaint>,
    action: string,
    remark?: string
  ) => {
    setComplaints((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        return {
          ...c,
          ...patch,
          history: [
            ...c.history,
            { id: `h-${Date.now()}`, date: new Date().toISOString(), actor: user?.name ?? '', action, remark },
          ],
        };
      })
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F0F7]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#7650A8] mx-auto mb-4" />
          <p className="text-sm text-[#786D83]">Loading Vaishnav One...</p>
        </div>
      </div>
    );
  }

  if (!user || !role) {
    return <LoginScreen onLogin={login} />;
  }

  return (
    <>
      <ToastHost />
    <div className="flex h-screen overflow-hidden bg-[#F8F7FB]">
      <Sidebar
        user={user}
        activePage={page}
        onNavigate={setPage}
        mobileOpen={mobileNav}
        setMobileOpen={setMobileNav}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar user={user} activePage={page} onLogout={logout} onMenu={() => setMobileNav(true)} />

        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-7 sm:py-7 lg:px-8">
          <div className="mx-auto min-h-full max-w-[1440px] animate-fade-in">

            {/* ── Super Admin ─────────────────────────────────────────── */}
            {page === 'super-admin' && role === 'super_admin' && (
              <SuperAdminDashboard />
            )}

            {/* ── Campus Admin overview ────────────────────────────────── */}
            {page === 'campus-admin' && role === 'campus_admin' && (
              <AdminDashboard
                complaints={complaints}
                onUpdateComplaint={updateComplaint}
              />
            )}

            {/* ── Student: my complaints ───────────────────────────────── */}
            {page === 'student' && role === 'student' && (
              <StudentDashboard
                studentId={user.id}
                studentName={user.name}
                onGoAssistant={() => setPage('ai-assistant')}
              />
            )}

            {/* ── AI Complaint Assistant ───────────────────────────────── */}
            {page === 'ai-assistant' && (
              <AIAssistant role={role!} />
            )}

            {/* ── Staff / HOD: complaints ──────────────────────────────── */}
            {page === 'staff-complaints' &&
              (role === 'staff' || role === 'hod') && (
                <StaffDashboard
                  staffId={user.id}
                  staffName={user.name}
                  role={role === 'hod' ? 'hod' : 'staff'}
                />
              )}

            {/* ── Maintenance: assigned complaints ────────────────────── */}
            {page === 'maintenance' && role === 'maintenance' && (
              <MaintenanceDashboard
                userId={user.id}
                userName={user.name}
              />
            )}

            {/* ── Security: gate pass scanner ──────────────────────────── */}
            {page === 'security' && role === 'security' && (
              <SecurityDashboard />
            )}

            {/* ── Analytics ────────────────────────────────────────────── */}
            {page === 'analytics' && (
              <AnalyticsDashboard complaints={complaints} />
            )}

            {/* ── Hall Booking ─────────────────────────────────────────── */}
            {page === 'hall-booking' && (
              <HallBookingPage userId={user.id} role={role} />
            )}

            {/* ── Classroom Management ─────────────────────────────────── */}
            {page === 'classrooms' && (
              <ClassroomPage role={role} />
            )}

            {/* ── Gate Pass ────────────────────────────────────────────── */}
            {page === 'gate-pass' && (
              <GatePassPage userId={user.id} userName={user.name} role={role} />
            )}

            {/* ── Latecomer Management ─────────────────────────────────── */}
            {page === 'latecomers' && (
              <LatecomerPage userId={user.id} role={role} />
            )}

            {/* ── Events ───────────────────────────────────────────────── */}
            {page === 'events' && (
              <EventsPage role={role} userName={user.name} />
            )}

          </div>
        </main>
      </div>
      <HelpChatbot role={role} currentModule={String(page)} />
    </div>
    </>
  );
}
