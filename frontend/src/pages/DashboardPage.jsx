import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  RefreshCw,
  Target,
  Pencil,
  TrendingUp,
  Coins,
  Receipt,
  HandCoins,
  Landmark,
  Package,
  AlertTriangle,
  Users,
  Truck,
  ClipboardList,
  Layers,
  UserCog,
  Trash2,
  ClipboardCheck,
  KeyRound,
  ChevronRight,
  Loader2,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { formatRupiah, formatDate } from "@/utils/format";
import { useAuth } from "@/context/AuthContext";
import Modal from "@/components/ui/Modal";
import Badge from "@/components/ui/Badge";
import SkeletonLoader from "@/components/ui/SkeletonLoader";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [trendMetric, setTrendMetric] = useState("revenue"); // revenue | gross_profit

  // Modals
  const [targetModal, setTargetModal] = useState(false);
  const [targetInput, setTargetInput] = useState("");
  const [pinModal, setPinModal] = useState(false);
  const [pinForm, setPinForm] = useState({ currentPin: "", newPin: "" });
  const [saving, setSaving] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.DASHBOARD);
      setData(res.data);
      setTargetInput(String(res.data?.settings?.monthly_revenue_target || ""));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleSaveTarget = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await request.put(API_ENDPOINTS.SETTINGS, {
        monthly_revenue_target: Number(targetInput) || 0,
      });
      toast.success("Target omset diperbarui");
      setTargetModal(false);
      loadDashboard();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSavePin = async (e) => {
    e.preventDefault();
    if (!pinForm.newPin || pinForm.newPin.length < 4) {
      return toast.error("PIN baru minimal 4 digit");
    }
    setSaving(true);
    try {
      await request.put(API_ENDPOINTS.AUTH.CHANGE_PIN, pinForm);
      toast.success("PIN berhasil diubah");
      setPinModal(false);
      setPinForm({ currentPin: "", newPin: "" });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-56 bg-slate-200 rounded-xl animate-pulse" />
        <SkeletonLoader rows={6} />
      </div>
    );
  }

  const target = Number(data?.settings?.monthly_revenue_target || 0);
  const monthRev = Number(data?.month?.revenue || 0);
  const targetPct = target > 0 ? Math.min(100, Math.round((monthRev / target) * 100)) : 0;

  // Prepare 7-day chart data
  const sales7DaysData = (data?.sales_7_days || []).map((d) => ({
    label: formatDate(d.date, "dd MMM"),
    revenue: Number(d.revenue || 0),
    count: Number(d.count || 0),
  }));

  // Prepare 12-month trend data
  const trendMap = new Map((data?.trend_12_months || []).map((m) => [Number(m.month_num), m]));
  const trend12Data = MONTH_NAMES.map((mName, idx) => {
    const item = trendMap.get(idx + 1);
    return {
      month: mName,
      value: Number(item?.[trendMetric] || 0),
    };
  });

  const formatCompactRp = (val) => {
    if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(".0", "")}jt`;
    if (val >= 1_000) return `${Math.round(val / 1_000)}rb`;
    return String(val);
  };

  const kpiCards = [
    { label: "Laba Bersih (bln)", value: data?.month?.net_profit, icon: TrendingUp, to: "/reports" },
    { label: "Laba Kotor (bln)", value: data?.month?.gross_profit, icon: Coins, to: "/reports" },
    { label: "Total HPP (bln)", value: data?.month?.hpp, icon: Receipt, to: "/reports" },
    { label: "Piutang", value: data?.finance?.piutang, icon: HandCoins, to: "/finance?tab=piutang" },
    { label: "Hutang Supplier", value: data?.finance?.hutang, icon: HandCoins, to: "/finance?tab=hutang" },
    { label: "Saldo Kas & Bank", value: data?.finance?.cash_balance, icon: Landmark, to: "/finance?tab=kas" },
    { label: "Nilai Stok", value: data?.finance?.stock_value, icon: Package, to: "/products" },
    {
      label: "Piutang Terlambat",
      value: data?.finance?.overdue_piutang,
      icon: AlertTriangle,
      to: "/finance?tab=piutang",
      danger: Number(data?.finance?.overdue_piutang) > 0,
    },
  ];

  const quickMenus = [
    { label: "Pelanggan", icon: Users, to: "/customers" },
    { label: "Supplier", icon: Truck, to: "/suppliers" },
    { label: "Pembelian", icon: ClipboardList, to: "/purchases" },
    { label: "Kartu Stok", icon: Layers, to: "/products" },
    { label: "Pengguna", icon: UserCog, to: "/users" },
    { label: "Tong Sampah", icon: Trash2, to: "/trash" },
    { label: "Catat Kas", icon: Landmark, to: "/finance?tab=kas" },
    { label: "Stok Opname", icon: ClipboardCheck, to: "/stock-opname" },
    { label: "Ganti PIN", icon: KeyRound, onClick: () => setPinModal(true) },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Selamat datang,</p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-800">
            {user?.name || "Pemilik"} · <span className="capitalize text-[#1B4332]">{user?.role || "Owner"}</span>
          </h1>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 transition shadow-2xs"
          title="Muat ulang data"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Hero Card + Target Omset */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-3xl bg-gradient-to-br from-[#1B4332] to-[#0D281D] text-white p-6 shadow-lg flex flex-col justify-between">
          <div>
            <p className="text-xs text-emerald-200/90 font-medium">Laba Bersih Hari Ini</p>
            <p className="text-3xl sm:text-4xl font-extrabold mt-1 tracking-tight">
              {formatRupiah(data?.today?.net_profit)}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 mt-6 pt-4 border-t border-white/15">
            <div>
              <p className="text-xs text-emerald-200/80">Omzet Hari Ini</p>
              <p className="text-lg font-bold mt-0.5">{formatRupiah(data?.today?.revenue)}</p>
            </div>
            <div>
              <p className="text-xs text-emerald-200/80">Transaksi Hari Ini</p>
              <p className="text-lg font-bold mt-0.5">{data?.today?.transactions || 0}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 flex flex-col justify-between shadow-2xs">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-50 text-[#1B4332]">
                <Target className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-800">Target Omset Bulanan</h2>
                <p className="text-xs text-slate-500">Progres bulan ini</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTargetModal(true)}
              className="p-2 rounded-xl text-slate-400 hover:text-[#1B4332] hover:bg-emerald-50 transition"
              title="Ubah Target"
            >
              <Pencil className="w-4 h-4" />
            </button>
          </div>

          {target > 0 ? (
            <div className="mt-4 space-y-2">
              <div className="flex items-end justify-between text-xs">
                <span className="font-bold text-[#1B4332]">{formatRupiah(monthRev)}</span>
                <span className="text-slate-500">dari {formatRupiah(target)}</span>
              </div>
              <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1B4332] rounded-full transition-all duration-500"
                  style={{ width: `${targetPct}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 text-right font-semibold">{targetPct}% tercapai</p>
            </div>
          ) : (
            <div className="mt-4">
              <p className="text-xs text-slate-500 mb-3">
                Belum ada target — pasang target supaya progres terlihat setiap hari.
              </p>
              <button
                type="button"
                onClick={() => setTargetModal(true)}
                className="w-full py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#1B4332] text-xs font-bold transition"
              >
                Pasang Target Omset
              </button>
            </div>
          )}
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => navigate(kpi.to)}
              className="bg-white rounded-2xl border border-slate-200/80 p-4 text-left hover:border-[#1B4332]/40 hover:shadow-md transition group"
            >
              <div className="flex items-center justify-between mb-3">
                <div
                  className={`p-2 rounded-xl ${
                    kpi.danger ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-[#1B4332]"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#1B4332] transition" />
              </div>
              <p className="text-xs text-slate-500 truncate">{kpi.label}</p>
              <p
                className={`text-base sm:text-lg font-bold mt-0.5 truncate ${
                  kpi.danger ? "text-rose-600" : "text-slate-800"
                }`}
              >
                {formatRupiah(kpi.value)}
              </p>
            </button>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 7-Day Sales */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <h3 className="text-sm font-bold text-slate-800 mb-4">Penjualan 7 Hari Terakhir</h3>
          {sales7DaysData.length > 0 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={sales7DaysData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="emeraldArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1B4332" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#1B4332" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatCompactRp}
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const row = payload[0].payload;
                      return (
                        <div className="bg-white shadow-xl border border-slate-200 rounded-xl px-3 py-2 text-xs">
                          <p className="font-bold text-slate-800">{label}</p>
                          <p className="text-[#1B4332] font-extrabold mt-0.5">
                            {formatRupiah(row.revenue)}
                          </p>
                          <p className="text-[11px] text-slate-500">{row.count} transaksi</p>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#1B4332"
                    strokeWidth={2.5}
                    fill="url(#emeraldArea)"
                    activeDot={{ r: 5, fill: "#1B4332", stroke: "#fff", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-16 text-center">Belum ada transaksi 7 hari terakhir</p>
          )}
        </div>

        {/* 12-Month Trend */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-bold text-slate-800">Tren 12 Bulan</h3>
            <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setTrendMetric("revenue")}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition ${
                  trendMetric === "revenue" ? "bg-[#1B4332] text-white" : "text-slate-600"
                }`}
              >
                Omset
              </button>
              <button
                type="button"
                onClick={() => setTrendMetric("gross_profit")}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition ${
                  trendMetric === "gross_profit" ? "bg-[#1B4332] text-white" : "text-slate-600"
                }`}
              >
                Laba Kotor
              </button>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend12Data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactRp}
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "#F1F5F9", radius: 6 }}
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    return (
                      <div className="bg-white shadow-xl border border-slate-200 rounded-xl px-3 py-2 text-xs">
                        <p className="font-bold text-slate-800">{label}</p>
                        <p className="text-[#1B4332] font-extrabold mt-0.5">
                          {formatRupiah(payload[0].value)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {trendMetric === "revenue" ? "Omset" : "Laba Kotor"}
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="value"
                  fill="#2D6A4F"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Menu Cepat */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
        <h3 className="text-sm font-bold text-slate-800 mb-4">Menu Cepat</h3>
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-3">
          {quickMenus.map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.label}
                type="button"
                onClick={() => (m.onClick ? m.onClick() : navigate(m.to))}
                className="flex flex-col items-center gap-2 p-3 rounded-2xl hover:bg-emerald-50/70 transition group"
              >
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-[#1B4332] flex items-center justify-center group-hover:bg-[#1B4332] group-hover:text-white transition">
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-xs font-medium text-slate-700 text-center">{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Insights: Piutang Pelanggan, Barang Terlaris, Stok Menipis */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-800">Piutang Pelanggan</h3>
            <button
              type="button"
              onClick={() => navigate("/finance?tab=piutang")}
              className="text-xs font-semibold text-[#1B4332] hover:underline"
            >
              Lihat Semua
            </button>
          </div>
          {data?.customer_receivables?.length ? (
            <div className="space-y-2.5">
              {data.customer_receivables.map((cr) => (
                <div key={cr.customer_id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50">
                  <div>
                    <p className="text-xs font-bold text-slate-800">{cr.customer_name}</p>
                    <p className="text-[11px] text-slate-500">{cr.invoice_count} faktur</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-bold text-rose-600">{formatRupiah(cr.total_unpaid)}</p>
                    {Number(cr.overdue_count) > 0 && <Badge variant="danger">Terlambat</Badge>}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-6 text-center">Tidak ada piutang aktif</p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <h3 className="text-sm font-bold text-slate-800 mb-3">Barang Terlaris (30 Hari)</h3>
          {data?.top_products?.length ? (
            <div className="space-y-2.5">
              {data.top_products.map((tp, idx) => (
                <div key={tp.product_id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-emerald-100 text-[#1B4332] text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <p className="text-xs font-semibold text-slate-800 truncate">{tp.product_name}</p>
                  </div>
                  <span className="text-xs font-bold text-[#1B4332] shrink-0">
                    {tp.total_qty} {tp.unit}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-6 text-center">Belum ada penjualan</p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-800">Stok Menipis</h3>
            <button
              type="button"
              onClick={() => navigate("/products")}
              className="text-xs font-semibold text-[#1B4332] hover:underline"
            >
              Lihat Semua
            </button>
          </div>
          {data?.low_stock?.length ? (
            <div className="space-y-2.5">
              {data.low_stock.map((ls) => (
                <div key={ls.id} className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/70 border border-amber-100">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 truncate">{ls.name}</p>
                    <p className="text-[11px] text-slate-500">Min: {ls.min_stock} {ls.unit}</p>
                  </div>
                  <Badge variant="warning">{ls.stock} {ls.unit}</Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-emerald-600 py-6 text-center font-medium">Semua stok aman</p>
          )}
        </div>
      </div>

      {/* Modal Target Omset */}
      <Modal
        isOpen={targetModal}
        onClose={() => setTargetModal(false)}
        title="Target Omset Bulanan"
        subtitle="Atur target pendapatan toko untuk bulan ini"
        size="sm"
      >
        <form onSubmit={handleSaveTarget} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Nominal Target (Rp)
            </label>
            <input
              type="number"
              min="0"
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              placeholder="50000000"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTargetModal(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1B4332] rounded-xl hover:bg-[#143326] flex items-center gap-1.5"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Simpan Target
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Ganti PIN */}
      <Modal
        isOpen={pinModal}
        onClose={() => setPinModal(false)}
        title="Ganti PIN Kasir"
        size="sm"
      >
        <form onSubmit={handleSavePin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              PIN Lama (opsional)
            </label>
            <input
              type="password"
              inputMode="numeric"
              value={pinForm.currentPin}
              onChange={(e) => setPinForm({ ...pinForm, currentPin: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              PIN Baru (min 4 digit)
            </label>
            <input
              type="password"
              inputMode="numeric"
              value={pinForm.newPin}
              onChange={(e) => setPinForm({ ...pinForm, newPin: e.target.value })}
              required
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPinModal(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1B4332] rounded-xl flex items-center gap-1.5"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Simpan PIN
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
