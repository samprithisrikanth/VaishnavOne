import { useEffect, useRef, useState } from 'react';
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
import { AdminHome } from '@/pages/AdminHome';
import { MaintenanceDashboard } from '@/pages/MaintenanceDashboard';
import { SecurityDashboard } from '@/pages/SecurityDashboard';

import { getCurrentProfile, signOut } from '@/lib/auth';
import { canAccessModule } from '@/lib/permissions';
import { api } from '@/lib/api';
import { getUnionComplaints } from '@/lib/complaints';

import { HallBookingPage } from '@/modules/hall-booking/HallBookingPage';
import { ClassroomPage } from '@/modules/classrooms/ClassroomPage';
import { GatePassPage } from '@/modules/gate-pass/GatePassPage';
import { LatecomerPage } from '@/modules/latecomers/LatecomerPage';
import { EventsPage } from '@/modules/events/EventsPage';
import { HelpChatbot } from '@/components/HelpChatbot';
import { ToastHost } from '@/components/ui/ToastHost';
import { OfficialInformationPage } from '@/modules/official-information/OfficialInformationPage';
import { MeetingAnnouncementsPage } from '@/modules/meeting-announcements/MeetingAnnouncementsPage';
import { ApolloShinePage } from '@/modules/apollo-shine/ApolloShinePage';
import { AcademicPage } from '@/modules/academics/AcademicPage';
import { LibraryPage } from '@/modules/library/LibraryPage';
import { CanteenPage } from '@/modules/canteen/CanteenPage';
import { StudentProfilePage } from '@/modules/student-profile/StudentProfilePage';
import { MyProfilePage } from '@/modules/profile/MyProfilePage';
import { SubstituteManagementPage } from '@/modules/substitutes/SubstituteManagementPage';
import { LeavePage } from '@/modules/leaves/LeavePage';
import { MentorConnectPage } from '@/modules/mentor-connect/MentorConnectPage';
import { ScholarshipPage } from '@/modules/scholarships/ScholarshipPage';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState<PageId>('my-profile');
  const [profileSection, setProfileSection] = useState<'profile' | 'password'>('profile');
  const [profileNavigationRequest, setProfileNavigationRequest] = useState(0);
  const [passwordResetToken, setPasswordResetToken] = useState(() => new URLSearchParams(window.location.search).get('resetToken') || '');
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [mobileNav, setMobileNav] = useState(false);
  const authRevision = useRef(0);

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
          authRevision.current += 1;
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
          const revision = ++authRevision.current;
          void getCurrentProfile()
            .then((profile) => {
              if (!mounted || revision !== authRevision.current) return;
              if (profile) {
                setUser(profile);
                // Only set the page on initial load, not on token refresh.
                if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
                  const first = NAV_ITEMS.find((n) => n.roles.includes(profile.role));
                  setPage(first?.id ?? 'student');
                }
              } else {
                setUser(null);
                setPage('student');
                setComplaints([]);
              }
            })
            .catch((err) => {
              if (mounted && revision === authRevision.current) console.error('Profile refresh failed:', err);
            })
            .finally(() => {
              if (mounted && revision === authRevision.current) setLoading(false);
            });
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

  const login = async (authenticatedUser?: User) => {
    const revision = ++authRevision.current;
    const profile = authenticatedUser ?? await getCurrentProfile();
    if (revision !== authRevision.current) return;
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

  if (passwordResetToken) {
    return <LoginScreen
      onLogin={login}
      resetToken={passwordResetToken}
      onResetComplete={() => {
        const url = new URL(window.location.href);
        url.searchParams.delete('resetToken');
        window.history.replaceState({}, '', url.toString());
        setPasswordResetToken('');
        setUser(null);
        void logout();
      }}
      onResetCancel={() => {
        const url = new URL(window.location.href);
        url.searchParams.delete('resetToken');
        window.history.replaceState({}, '', url.toString());
        setPasswordResetToken('');
      }}
    />;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F0F7]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#7650A8] mx-auto mb-4" />
          <p className="text-sm text-[#786D83]">Loading VaishnavOne...</p>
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
        <Topbar
          user={user}
          activePage={page}
          onLogout={logout}
          onMenu={() => setMobileNav(true)}
          onNavigateProfile={() => { setProfileSection('profile'); setProfileNavigationRequest((request) => request + 1); setPage('my-profile'); }}
          onNavigatePassword={() => { setProfileSection('password'); setProfileNavigationRequest((request) => request + 1); setPage('my-profile'); }}
        />

        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-7 sm:py-7 lg:px-8">
          <div className="mx-auto min-h-full max-w-[1440px] animate-fade-in">

            {/* ── Super Admin ─────────────────────────────────────────── */}
            {page === 'super-admin' && role === 'super_admin' && (
              <AdminHome user={user} />
            )}

            {page === 'user-management' && role === 'super_admin' && (
              <SuperAdminDashboard />
            )}

            {page === 'my-profile' && role && (
              <MyProfilePage user={user} onUserUpdate={setUser} onLogout={() => void logout()} initialSection={profileSection} navigationRequest={profileNavigationRequest} />
            )}

            {/* ── Campus Admin overview ────────────────────────────────── */}
            {page === 'campus-admin' && role === 'campus_admin' && (
              <AdminHome user={user} />
            )}

            {page === 'admin-complaints' && role && ['campus_admin', 'super_admin'].includes(role) && (
              <AdminDashboard
                complaints={complaints}
                onUpdateComplaint={updateComplaint}
                view="complaints"
              />
            )}

            {/* ── Student: my complaints ───────────────────────────────── */}
            {page === 'student' && role === 'student' && (
              <StudentDashboard
                studentId={user.id}
                studentName={user.name}
              />
            )}

            {page === 'official-information' && (
              <OfficialInformationPage user={user} />
            )}

            {page === 'meeting-announcements' && role && ['campus_admin', 'super_admin'].includes(role) && (
              <MeetingAnnouncementsPage user={user} />
            )}

            {page === 'student-profile' && role === 'student' && (
              <StudentProfilePage user={user} />
            )}

            {page === 'academic-hub' && role && ['staff','hod'].includes(role) && (
              <AcademicPage user={user} />
            )}

            {page === 'library' && role && (
              <LibraryPage user={user} onNavigate={setPage} />
            )}
            {page === 'library-add-book' && ['librarian', 'campus_admin', 'super_admin'].includes(role) && (
              <LibraryPage user={user} view="add-book" onNavigate={setPage} />
            )}
            {['canteen','canteen-cafeteria','canteen-foodies-gram'].includes(page) && role && ['student', 'staff', 'hod', 'campus_admin', 'super_admin', 'canteen_staff'].includes(role) && (
              <CanteenPage key={page} user={user} initialOutlet={page==='canteen-cafeteria'?'cafeteria':page==='canteen-foodies-gram'?'foodies-gram':undefined} />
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
            {page === 'analytics' && role && (
              <AnalyticsDashboard
                complaints={complaints}
                role={role}
                departmentId={user.department}
              />
            )}

            {/* ── Hall Booking ─────────────────────────────────────────── */}
            {page === 'hall-booking' && role && canAccessModule(role, 'hall-booking', 'view') && (
              <HallBookingPage userId={user.id} role={role} />
            )}

            {/* ── Classroom Management ─────────────────────────────────── */}
            {page === 'classrooms' && role && canAccessModule(role, 'classrooms', 'view') && (
              <ClassroomPage role={role} />
            )}
            {page === 'substitutes' && role && ['staff','hod'].includes(role) && <SubstituteManagementPage role={role} />}
            {page === 'leaves' && role && ['student','staff','hod','campus_admin','super_admin'].includes(role) && <LeavePage user={user} />}
            {page === 'scholarships' && role && ['student','staff','hod','campus_admin','super_admin'].includes(role) && <ScholarshipPage role={role} />}
            {page === 'mentor-connect' && role && ['super_admin','campus_admin','hod','staff','student'].includes(role) && <MentorConnectPage role={role} />}

            {/* ── Gate Pass ────────────────────────────────────────────── */}
            {page === 'gate-pass' && (
              <GatePassPage userId={user.id} userName={user.name} userShift={user.shift} role={role} />
            )}

            {/* ── Latecomer Management ─────────────────────────────────── */}
            {page === 'latecomers' && (
              <LatecomerPage userId={user.id} role={role} />
            )}

            {/* ── Events ───────────────────────────────────────────────── */}
            {page === 'events' && (
              <EventsPage role={role} userName={user.name} />
            )}

            {page === 'apollo-shine' && ['student', 'staff'].includes(role) && (
              <ApolloShinePage user={user} />
            )}
            {page === 'apollo-shine' && role === 'hod' && (
              <ApolloShinePage user={user} view="announcements" />
            )}
            {page === 'apollo-shine' && ['campus_admin', 'super_admin'].includes(role) && (
              <ApolloShinePage user={user} view="medicine-stocks" />
            )}
            {page === 'health-care' && role === 'apollo_caretaker' && (
              <ApolloShinePage user={user} view="health-care" />
            )}
            {page === 'apollo-updates' && role === 'apollo_caretaker' && (
              <ApolloShinePage user={user} view="updates" />
            )}
            {page === 'apollo-medicine-stocks' && role === 'apollo_caretaker' && (
              <ApolloShinePage user={user} view="medicine-stocks" />
            )}

          </div>
        </main>
      </div>
      {!['apollo_caretaker', 'librarian'].includes(role) && <HelpChatbot role={role} currentModule={String(page)} />}
    </div>
    </>
  );
}
