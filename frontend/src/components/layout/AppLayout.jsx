import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Home,
  ShoppingCart,
  Package,
  Wallet,
  Users,
  Truck,
  ClipboardList,
  BarChart3,
  Trash2,
  UserCog,
  ClipboardCheck,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Store,
  Wifi,
  WifiOff,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useOfflineSync } from "@/context/OfflineSyncContext";

const PRIMARY_NAV = [
  { to: "/", label: "Beranda", icon: Home, end: true },
  { to: "/pos", label: "Penjualan", icon: ShoppingCart },
  { to: "/products", label: "Barang", icon: Package },
  { to: "/finance", label: "Keuangan", icon: Wallet },
];

const SECONDARY_NAV = [
  { to: "/purchases", label: "Pembelian", icon: ClipboardList },
  { to: "/customers", label: "Pelanggan", icon: Users },
  { to: "/suppliers", label: "Supplier", icon: Truck },
  { to: "/stock-opname", label: "Stok Opname", icon: ClipboardCheck },
  { to: "/reports", label: "Laba & HPP", icon: BarChart3 },
  { to: "/users", label: "Pengguna", icon: UserCog },
  { to: "/trash", label: "Tong Sampah", icon: Trash2 },
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const { isOnline, pendingCount, syncing, syncPendingSales } = useOfflineSync();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const renderNavLink = (item, isMobile = false) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        onClick={() => isMobile && setMobileOpen(false)}
        className={({ isActive }) =>
          `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
            isActive
              ? "bg-[#1B4332] text-white shadow-sm"
              : "text-slate-600 hover:bg-emerald-50/80 hover:text-[#1B4332]"
          } ${collapsed && !isMobile ? "justify-center px-2" : ""}`
        }
        title={collapsed && !isMobile ? item.label : undefined}
      >
        <Icon className="w-5 h-5 shrink-0" />
        {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
      </NavLink>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#F6F8F7]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-white border-r border-slate-200/80 transition-all duration-300 sticky top-0 h-screen z-30 ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        <div className="flex items-center justify-between px-4 h-16 border-b border-slate-100">
          <div className={`flex items-center gap-2.5 overflow-hidden ${collapsed ? "justify-center w-full" : ""}`}>
            <div className="w-9 h-9 rounded-xl bg-[#1B4332] text-white flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            {!collapsed && (
              <div className="leading-tight">
                <h1 className="font-bold text-slate-800 text-sm">Vipers Kasir</h1>
                <p className="text-[11px] text-slate-400">POS & Keuangan</p>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              title="Perkecil Sidebar"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="mx-auto mt-3 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
            title="Perluas Sidebar"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          <div className="space-y-1">
            {!collapsed && (
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Menu Utama
              </p>
            )}
            {PRIMARY_NAV.map((item) => renderNavLink(item))}
          </div>

          <div className="space-y-1">
            {!collapsed && (
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Operasional & Laporan
              </p>
            )}
            {SECONDARY_NAV.map((item) => renderNavLink(item))}
          </div>
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2">
          {!collapsed && (
            <div className="px-3 py-2 rounded-xl bg-slate-50 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {isOnline ? (
                  <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                )}
                <span className={`text-[11px] font-semibold ${isOnline ? "text-emerald-700" : "text-amber-700"}`}>
                  {isOnline ? "Online" : "Offline (SQLite)"}
                </span>
              </div>
              {pendingCount > 0 && (
                <button
                  type="button"
                  disabled={!isOnline || syncing}
                  onClick={syncPendingSales}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 text-[10px] font-bold hover:bg-amber-200 disabled:opacity-50"
                  title="Sync transaksi offline"
                >
                  <RefreshCw className={`w-3 h-3 ${syncing ? "animate-spin" : ""}`} />
                  {pendingCount}
                </button>
              )}
            </div>
          )}
          {!collapsed && (
            <div className="px-3 py-2 rounded-xl bg-slate-50">
              <p className="text-xs font-bold text-slate-800 truncate">{user?.name || "Pemilik"}</p>
              <p className="text-[11px] text-slate-500 capitalize">{user?.role || "owner"}</p>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 transition ${
              collapsed ? "justify-center" : ""
            }`}
            title="Keluar"
          >
            <LogOut className="w-5 h-5 shrink-0" />
            {!collapsed && <span>Keluar</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      <div
        className={`fixed inset-0 z-40 lg:hidden transition-opacity duration-300 ${
          mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      >
        <div
          className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs"
          onClick={() => setMobileOpen(false)}
        />
        <aside
          className={`relative w-72 max-w-[82vw] h-full bg-white shadow-2xl flex flex-col transition-transform duration-300 ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between px-4 h-16 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#1B4332] text-white flex items-center justify-center">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-bold text-slate-800 text-sm">Vipers Kasir</h1>
                <p className="text-[11px] text-slate-400">{user?.name} · {user?.role}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            <div className="space-y-1">
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Menu Utama
              </p>
              {PRIMARY_NAV.map((item) => renderNavLink(item, true))}
            </div>
            <div className="space-y-1">
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Operasional & Laporan
              </p>
              {SECONDARY_NAV.map((item) => renderNavLink(item, true))}
            </div>
          </nav>

          <div className="p-3 border-t border-slate-100">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 transition"
            >
              <LogOut className="w-5 h-5" />
              <span>Keluar</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-4 h-14 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 -ml-2 rounded-xl text-slate-600 hover:bg-slate-100 transition"
            aria-label="Buka menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#1B4332] text-white flex items-center justify-center">
              <Store className="w-4 h-4" />
            </div>
            <span className="font-bold text-sm text-slate-800">Vipers Kasir</span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 -mr-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition"
            aria-label="Keluar"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-200 px-2 py-1.5 flex items-center justify-around">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-semibold transition ${
                    isActive ? "text-[#1B4332]" : "text-slate-400 hover:text-slate-600"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div
                      className={`p-1.5 rounded-xl transition ${
                        isActive ? "bg-emerald-100 text-[#1B4332]" : ""
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span>{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
