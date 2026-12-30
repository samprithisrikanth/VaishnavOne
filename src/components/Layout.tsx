import { HelpChatbot } from "@/components/HelpChatbot";
import { Loader } from '@/components/ui/Loader';
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Menu, X, LogOut, Bell, Flower2, ChevronRight, UserRound, KeyRound, ChevronDown } from "lucide-react";
import type { User } from "@/types";
import { ROLE_LABELS } from "@/types";
import type { PageId, NavItem } from "@/nav";
import { NAV_ITEMS, PAGE_TITLES, groupsFor } from "@/nav";
import { Avatar } from "@/components/ui/Badges";
import { api } from "@/lib/api";

// ─── Sidebar ──────────────────────────────────────────────────────────────────

export function Sidebar({
  user,
  activePage,
  onNavigate,
  mobileOpen,
  setMobileOpen,
}: {
  user: User;
  activePage: PageId;
  onNavigate: (p: PageId) => void;
  mobileOpen: boolean;
  setMobileOpen: (v: boolean) => void;
}) {
  const groups = groupsFor(user.role);
  const selectedPage = user.role === "campus_admin" && activePage === "meeting-announcements" ? "official-information" : activePage;
  const currentGroup = groups?.find(group => group.items.includes(selectedPage))?.label;
  const [expandedGroup, setExpandedGroup] = useState(currentGroup);
  useEffect(() => setExpandedGroup(currentGroup), [activePage, currentGroup]);
  useEffect(() => {
    if (!mobileOpen) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMobileOpen(false); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [mobileOpen, setMobileOpen]);
  const isAdmin = user.role === "campus_admin" || user.role === "super_admin";
  const items = NAV_ITEMS.filter(item => item.roles.includes(user.role));
  const securityDirectItems = user.role === "security"
    ? items.filter(item => !groups?.some(group => group.items.includes(item.id)))
    : [];

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const active = selectedPage === item.id;
    return (
      <button
        key={item.id}
        onClick={() => {
          onNavigate(item.id);
          setMobileOpen(false);
        }}
        aria-current={active ? "page" : undefined}
        className={`
          group relative w-full flex items-center gap-2 px-2 py-1.5 rounded-xl text-[13px] font-medium
          transition-all duration-150
          ${active ? "bg-white/[0.12] text-white shadow-sm ring-1 ring-white/10" : "text-brand-200 hover:bg-white/10 hover:text-white"}
        `}
      >
        {active && <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-accent-300" />}
        <div className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 transition-colors ${active ? "bg-brand-500/30" : "bg-transparent group-hover:bg-white/8"}`}>
          <Icon className={`h-[17px] w-[17px] ${active ? "text-accent-300" : "text-brand-400"}`} strokeWidth={2} />
        </div>
        <span className="flex-1 text-left">{item.label}</span>
        {active && <ChevronRight className="h-4 w-4 text-brand-300 shrink-0" />}
      </button>
    );
  };

  return (
    <>
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 vo-scrim lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`
          fixed lg:static z-40 inset-y-0 left-0 w-64
          flex flex-col
          workspace-sidebar text-brand-100 shadow-[8px_0_32px_rgba(31,18,47,0.08)]
          transition-[transform,visibility] duration-300 ease-in-out
          ${mobileOpen ? "translate-x-0" : "-translate-x-full invisible lg:visible lg:translate-x-0"}
        `}
      >
        {/* Logo */}
        <div className="flex items-center justify-between px-4 h-[76px] border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm">
              <Flower2 className="h-5 w-5 text-brand-700" strokeWidth={1.8} />
            </div>
            <div className="leading-tight">
              <span className="block text-[15px] font-bold text-white tracking-tight">
                VaishnavOne
              </span>
              <span className="block text-[10px] font-medium tracking-[0.08em] text-brand-300 uppercase">
                Campus operations
              </span>
            </div>
          </div>
          <button
            className="lg:hidden text-brand-400 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Nav */}
        <nav aria-label="Workspace" className="flex-1 px-3 py-6 space-y-1.5 overflow-y-auto">
          <p className="px-4 mb-4 text-[10px] font-semibold text-brand-300 uppercase tracking-[0.18em]">
            Workspace
          </p>
          {groups ? (
            <>
              {groups.map((group) => {
                const GroupIcon = group.icon;
                const direct = group.items[0] === "today";
                const expanded = !direct && expandedGroup === group.label;
                const selected = currentGroup === group.label;
                return <section key={group.label}>
                  <button
                    type="button"
                    aria-expanded={direct ? undefined : expanded}
                    aria-current={direct && selected ? "page" : undefined}
                    onClick={() => {
                      if (direct) {
                        setExpandedGroup(undefined);
                        onNavigate("today");
                        setMobileOpen(false);
                      } else setExpandedGroup(expanded ? undefined : group.label);
                    }}
                    className={"vo-section flex w-full items-center gap-3.5 rounded-xl px-4 py-3.5 text-left text-sm font-semibold " +
                      (selected ? "vo-selected" : expanded ? "bg-white/10 text-white" : "text-brand-100")}>
                    <GroupIcon className="h-[19px] w-[19px]" strokeWidth={1.9} />
                    <span className="flex-1">{group.label}</span>
                    {!direct && <ChevronDown className={"h-4 w-4 opacity-75 transition-transform " + (expanded ? "rotate-180" : "")}/>}
                  </button>
                  {(expanded || (direct && user.role === "student")) && <div className="vo-submenu ml-6 mt-1.5 space-y-0.5 border-l border-white/15 pl-1.5">
                    {group.items.filter(id => id !== "today").map(id => {
                      const item = items.find(entry => entry.id === id);
                      if (!item) return null;
                      if (isAdmin && id === "canteen") return renderNavItem({ ...item, label: "Canteen Management" });
                      if (isAdmin && id === "apollo-shine") return renderNavItem({ ...item, label: "Apollo Shine" });
                      return renderNavItem(item);
                    })}
                  </div>}
                </section>;
              })}
              {securityDirectItems.map(renderNavItem)}
            </>
          ) : items.map(renderNavItem)}
        </nav>

        {/* User card */}
        <div className="p-3 border-t border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-white/6 hover:bg-white/10 transition cursor-default">
            <Avatar
              name={user.name}
              color={user.avatarColor}
              size="sm"
              imageUrl={
                user.role === "student"
                  ? "/student-default-profile.png"
                  : user.role === "staff"
                    ? "/staff-default-profile.png"
                    : user.role === "hod"
                      ? "/hod-default-profile.png"
                      : user.role === "canteen_staff"
                        ? "/canteen-staff-default-profile.png"
                        : user.role === "apollo_caretaker"
                          ? "/apollo-caretaker-default-profile.png"
                          : user.role === "security"
                            ? "/security-default-profile.png"
                            : user.role === "maintenance"
                              ? "/maintenance-default-profile.png"
                              : user.role === "librarian"
                                ? "/librarian-default-profile.png"
                                : user.role === "campus_admin"
                                  ? "/campus-admin-default-profile.png"
                                  : user.role === "super_admin"
                                    ? "/super-admin-default-profile.png"
                                    : user.role === "event_coordinator"
                                      ? "/event-coordinator-default-profile.png"
                                      : undefined
              }
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white truncate leading-tight">
                {user.name}
              </p>
              <p className="text-[11px] text-brand-400 truncate mt-0.5">
                {ROLE_LABELS[user.role] ?? user.role}
              </p>
            </div>
            <div
              className="h-2 w-2 rounded-full bg-emerald-400 shrink-0 ring-1 ring-brand-950"
              title="Online"
            />
          </div>
        </div>
      </aside>
    </>
  );
}

// ─── Topbar ───────────────────────────────────────────────────────────────────

interface CampusNotification {
  id: string;
  is_read: boolean;
  message?: string;
  title?: string;
  created_at?: string;
  user_id?: string;
}

export function Topbar({
  user,
  activePage,
  onLogout,
  onMenu,
  onNavigateProfile,
  onNavigatePassword,
}: {
  user: User;
  activePage: PageId;
  onLogout: () => void;
  onMenu: () => void;
  onNavigateProfile: () => void;
  onNavigatePassword: () => void;
}) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [notifications, setNotifications] = useState<CampusNotification[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  useEffect(() => {
    if (
      user.role === "apollo_caretaker" ||
      user.notificationPreferences?.in_app_enabled === false
    ) {
      setNotifications([]);
      return;
    }
    let active = true;
    const streamController = new AbortController();
    const load = async () => {
      setNotifLoading(true);
      const { data, error } = await api
        .from("event_notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(12);
      if (active && !error)
        setNotifications((data || []) as CampusNotification[]);
      if (active) setNotifLoading(false);
    };
    void api
      .subscribeNotifications((notification: CampusNotification) => {
        if (!active) return;
        setNotifications((items) =>
          [
            notification,
            ...items.filter((item) => item.id !== notification.id),
          ].slice(0, 12),
        );
      }, streamController.signal)
      .catch((error: Error) => {
        if (active && error.name !== "AbortError")
          console.warn(
            "Live notifications disconnected; polling remains active.",
          );
      });
    void load();
    const timer = window.setInterval(() => {
      void load();
    }, 30000);
    return () => {
      active = false;
      streamController.abort();
      window.clearInterval(timer);
    };
  }, [user.id, user.role, user.notificationPreferences?.in_app_enabled]);
  async function markNotificationRead(item: CampusNotification) {
    if (item.is_read) return;
    await api
      .from("event_notifications")
      .update({ is_read: true })
      .eq("id", item.id);
    setNotifications((items) =>
      items.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)),
    );
  }

  return (
    <header className="relative z-20 h-[76px] bg-white/90 backdrop-blur-sm border-b border-slate-200/80 flex items-center justify-between px-4 sm:px-7 shrink-0">
      {/* Left */}
      <div className="flex items-center gap-3">
        <button
          className="lg:hidden p-2 rounded-xl text-slate-500 hover:bg-brand-50 hover:text-brand-600 transition"
          onClick={onMenu}
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 lg:hidden">
          <div className="h-7 w-7 rounded-lg bg-brand-600 flex items-center justify-center">
            <Flower2 className="h-4 w-4 text-white" strokeWidth={1.8} />
          </div>
          <span className="text-sm font-bold text-brand-900 tracking-tight max-[360px]:hidden">
            VaishnavOne
          </span>
        </div>
        <div className="hidden lg:block min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-500">
              Workspace
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
            <span className="truncate text-sm font-semibold text-slate-900">
              {activePage === "latecomers"
                ? user.role === "hod"
                  ? "Latecomer Management"
                  : user.role === "campus_admin" || user.role === "super_admin"
                    ? "Recurring Latecomers"
                    : "Latecomer Management"
                : PAGE_TITLES[user.role === "campus_admin" && activePage === "meeting-announcements" ? "official-information" : activePage]}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {ROLE_LABELS[user.role]} · VaishnavOne
          </p>
        </div>
      </div>

      {/* Right */}
      <div className="flex items-center gap-1">
        {!["apollo_caretaker", "librarian", "canteen_staff"].includes(user.role) &&
          <HelpChatbot user={user} currentModule={activePage} />}
        {/* Notification bell */}
        {user.role !== "apollo_caretaker" &&
          user.notificationPreferences?.in_app_enabled !== false && (
            <div className="relative">
              <button
                className="relative p-2 rounded-xl text-slate-500 hover:bg-brand-50 hover:text-brand-600 transition"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[9px] font-bold text-white ring-2 ring-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen &&
                createPortal(
                  <>
                    <button
                      aria-label="Close notifications"
                      className="fixed inset-0 z-[9998] vo-menu-scrim"
                      onClick={() => setNotifOpen(false)}
                    />
                    <div className="fixed right-4 top-16 z-[9999] w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl animate-scale-in">
                      <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-brand-50 to-white px-4 py-3">
                        <p className="text-sm font-semibold text-slate-900">
                          Notifications
                        </p>
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-600">
                          {unreadCount}
                        </span>
                      </div>
                      <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
                        {notifLoading && (
                          <p className="px-4 py-5 text-center text-xs text-slate-400">
                            <Loader />
                          </p>
                        )}
                        {!notifLoading && notifications.length === 0 && (
                          <p className="px-4 py-8 text-center text-sm text-slate-400">
                            You're all caught up.
                          </p>
                        )}
                        {notifications.map((item) => (
                          <button
                            key={item.id}
                            onClick={() => void markNotificationRead(item)}
                            className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50 ${item.is_read ? "bg-white" : "bg-brand-50/40"}`}
                          >
                            <span
                              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.is_read ? "bg-slate-300" : "bg-amber-400"}`}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm leading-snug text-slate-700">
                                {item.message || item.title}
                              </span>
                              <span className="mt-0.5 block text-xs text-slate-400">
                                {item.created_at
                                  ? new Date(item.created_at).toLocaleString()
                                  : "Recently"}
                              </span>
                            </span>
                          </button>
                        ))}
                      </div>
                      <div className="border-t border-slate-100 px-4 py-2.5">
                        <button
                          onClick={() => {
                            void Promise.all(
                              notifications
                                .filter((n) => !n.is_read)
                                .map(markNotificationRead),
                            );
                          }}
                          className="w-full text-center text-xs font-medium text-brand-600 hover:text-brand-700"
                        >
                          Mark all as read
                        </button>
                      </div>
                    </div>
                  </>,
                  document.body,
                )}
            </div>
          )}

        {/* Divider */}
        <div className="hidden sm:block h-6 w-px bg-slate-200 mx-1" />

        {/* User menu */}
        <button type="button" aria-label="Open user menu" aria-expanded={userOpen} onClick={() => setUserOpen((open) => !open)} className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-slate-50 transition">
          <Avatar
            name={user.name}
            color={user.avatarColor}
            size="sm"
            imageUrl={
              user.role === "student"
                ? "/student-default-profile.png"
                : user.role === "staff"
                  ? "/staff-default-profile.png"
                  : user.role === "hod"
                    ? "/hod-default-profile.png"
                    : user.role === "canteen_staff"
                      ? "/canteen-staff-default-profile.png"
                      : user.role === "apollo_caretaker"
                        ? "/apollo-caretaker-default-profile.png"
                        : user.role === "security"
                          ? "/security-default-profile.png"
                          : user.role === "maintenance"
                            ? "/maintenance-default-profile.png"
                            : user.role === "librarian"
                              ? "/librarian-default-profile.png"
                              : user.role === "campus_admin"
                                ? "/campus-admin-default-profile.png"
                                : user.role === "super_admin"
                                  ? "/super-admin-default-profile.png"
                                  : user.role === "event_coordinator"
                                    ? "/event-coordinator-default-profile.png"
                                    : undefined
            }
          />
          <div className="hidden sm:block leading-tight max-w-[150px]">
            <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
            <p className="truncate text-xs text-slate-400">
              {ROLE_LABELS[user.role] ?? user.role}
            </p>
          </div>
          <ChevronDown className={`hidden sm:block h-4 w-4 text-slate-400 transition-transform ${userOpen ? "rotate-180" : ""}`}/>
        </button>
        {userOpen && createPortal(<>
          <button aria-label="Close user menu" className="fixed inset-0 z-[9997] vo-menu-scrim" onClick={() => setUserOpen(false)}/>
          <div role="menu" className="animate-scale-in fixed right-3 top-[66px] z-[9999] w-56 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl sm:right-5">
            <button role="menuitem" onClick={() => { setUserOpen(false); onNavigateProfile(); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-800"><UserRound size={17}/>Profile</button>
            <button role="menuitem" onClick={() => { setUserOpen(false); onNavigatePassword(); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-800"><KeyRound size={17}/>Password</button>
            <div className="my-1 border-t border-slate-100"/>
            <button role="menuitem" onClick={() => { setUserOpen(false); onLogout(); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-rose-700 hover:bg-rose-50"><LogOut size={17}/>Sign out</button>
          </div>
        </>, document.body)}
      </div>
    </header>
  );
}

// ─── Notification item ────────────────────────────────────────────────────────
