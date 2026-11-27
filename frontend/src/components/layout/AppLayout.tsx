import React, { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bell,
  ChevronDown,
  ChevronRight,
  Cpu,
  FileCheck2,
  FileText,
  Home,
  Layers,
  LogOut,
  Menu,
  ScrollText,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  User as UserIcon,
  Users,
  X,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { cn, formatDateTime, ROLE_LABELS } from "@/lib/utils";
import { ClassificationBadge, DecisionBadge, RoleBadge } from "@/components/ui/Badges";
import { Modal } from "@/components/ui/Modal";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: string[];
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Bosh sahifa", icon: Home },
  {
    to: "/users",
    label: "Foydalanuvchilar",
    icon: Users,
    roles: ["SUPER_ADMINISTRATOR", "SECURITY_ADMINISTRATOR", "AUDITOR"],
  },
  { to: "/documents", label: "Hujjatlar", icon: FileText },
  { to: "/simulator", label: "MAC Simulator", icon: Cpu },
  { to: "/access-requests", label: "Kirish so‘rovlari", icon: FileCheck2 },
  {
    to: "/audit-logs",
    label: "Audit jurnali",
    icon: ScrollText,
    roles: ["SUPER_ADMINISTRATOR", "SECURITY_ADMINISTRATOR", "AUDITOR"],
  },
  { to: "/analytics", label: "Tahlillar", icon: BarChart3 },
  { to: "/classifications", label: "Tasniflash darajalari", icon: Layers },
  { to: "/settings", label: "Sozlamalar", icon: Settings },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState("");

  const { data: overview } = useQuery({
    queryKey: ["analytics-overview-topbar"],
    queryFn: api.analytics.overview,
    staleTime: 30000,
  });

  if (!user) return null;

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.roles || item.roles.includes(user.role)
  );

  const currentNav = NAV_ITEMS.find((n) => n.to === location.pathname) ?? NAV_ITEMS[0];

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = globalQuery.trim();
    if (!q) return;
    navigate(`/documents?search=${encodeURIComponent(q)}`);
    setGlobalQuery("");
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const recentAlerts = overview?.recent_events.slice(0, 4) ?? [];

  return (
    <div className="min-h-screen flex bg-[#F4F7FB]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Dark Navy Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 bg-[#0B192C] text-slate-200 flex flex-col border-r border-slate-800/80 transition-transform duration-200 lg:static lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex items-center justify-between px-5 h-16 border-b border-slate-800/90">
          <Link to="/" className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-lg shadow-blue-950/50">
              <Shield className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-wide text-white">MIL-SECURE</div>
              <div className="text-[10px] text-blue-300/80 leading-tight">MAC O‘quv Platformasi</div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
            aria-label="Menyuni yopish"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Asosiy menyu">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all",
                    isActive
                      ? "bg-blue-600 text-white shadow-md shadow-blue-950/40"
                      : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 m-3 rounded-xl bg-slate-900/80 border border-slate-800">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>O‘quv simulyatsiyasi</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
            Barcha foydalanuvchilar, hujjatlar va tasniflar faqat ta’limiy sintetik ma’lumotlardir.
          </p>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Menyuni ochish"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Breadcrumbs */}
            <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-sm">
              <Link to="/" className="text-slate-400 hover:text-slate-700 font-medium">
                MIL-SECURE
              </Link>
              <ChevronRight className="h-4 w-4 text-slate-300" />
              <span className="font-semibold text-slate-800 truncate">{currentNav.label}</span>
            </nav>
          </div>

          {/* Search Bar */}
          <form onSubmit={handleGlobalSearch} className="hidden md:flex items-center flex-1 max-w-md">
            <div className="relative w-full">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Hujjatlardan qidirish..."
                className="w-full pl-9 pr-4 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>
          </form>

          {/* Right Controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden xl:inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-semibold text-amber-800">
              O‘QUV SIMULYATSIYASI
            </span>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileMenuOpen(false);
                }}
                className="relative p-2 rounded-xl text-slate-600 hover:bg-slate-100"
                aria-label="Bildirishnomalar"
              >
                <Bell className="h-5 w-5" />
                {(overview?.pending_requests ?? 0) > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-red-500" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white border border-slate-200 shadow-xl p-3 z-50">
                  <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-900">So‘nggi xavfsizlik hodisalari</span>
                    <span className="text-[11px] text-blue-600 font-semibold">
                      {overview?.pending_requests ?? 0} kutilayotgan so‘rov
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {recentAlerts.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center">Hodisalar yo‘q</p>
                    ) : (
                      recentAlerts.map((ev) => (
                        <div key={ev.id} className="py-2.5 px-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800 truncate">{ev.action}</span>
                            <DecisionBadge decision={ev.decision} />
                          </div>
                          <p className="text-slate-500 mt-0.5 line-clamp-2">{ev.reason}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 pl-2 pr-2.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50"
              >
                <div className="h-8 w-8 rounded-lg bg-navy-900 text-white flex items-center justify-center text-xs font-bold">
                  {user.full_name.slice(0, 2).toUpperCase()}
                </div>
                <div className="hidden sm:block text-left">
                  <div className="text-xs font-bold text-slate-900 leading-tight">{user.full_name}</div>
                  <div className="text-[11px] text-slate-500 leading-tight">
                    {ROLE_LABELS[user.role]} • {user.clearance_level}-daraja
                  </div>
                </div>
                <ChevronDown className="h-4 w-4 text-slate-400" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white border border-slate-200 shadow-xl p-2 z-50">
                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                    <p className="text-xs font-bold text-slate-900">{user.full_name}</p>
                    <p className="text-[11px] text-slate-500">@{user.username}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <RoleBadge role={user.role} />
                      <ClassificationBadge level={user.clearance_level} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setProfileModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 rounded-xl hover:bg-slate-100"
                  >
                    <UserIcon className="h-4 w-4" />
                    Mening profilim
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-red-600 rounded-xl hover:bg-red-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Tizimdan chiqish
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* User Profile Modal */}
      <Modal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        title="Foydalanuvchi profili"
        subtitle="Joriy autentifikatsiya qilingan hisob ma’lumotlari"
      >
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <div className="text-xs text-slate-500">To‘liq ism</div>
              <div className="font-semibold text-slate-900">{user.full_name}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Foydalanuvchi nomi</div>
              <div className="font-mono text-slate-900">@{user.username}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Bo‘lim</div>
              <div className="font-medium text-slate-900">{user.department}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Rol</div>
              <div className="mt-0.5"><RoleBadge role={user.role} /></div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Ruxsat darajasi (Clearance)</div>
              <div className="mt-0.5"><ClassificationBadge level={user.clearance_level} /></div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Ro‘yxatdan o‘tgan sana</div>
              <div className="text-slate-700">{formatDateTime(user.created_at)}</div>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Eslatma: Xavfsizlik siyosatiga ko‘ra foydalanuvchi o‘z ruxsat darajasi yoki rolini mustaqil o‘zgartira olmaydi.
          </p>
        </div>
      </Modal>
    </div>
  );
}
