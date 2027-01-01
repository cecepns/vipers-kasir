import { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import { Trash2, RefreshCw, BarChart3, FileSpreadsheet, Loader2, Pencil } from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { formatRupiah, formatDate } from "@/utils/format";
import { exportProfitReportToExcel } from "@/utils/exportExcel";
import EditInvoiceModal from "@/components/EditInvoiceModal";
import { useDebounce } from "@/hooks/useDebounce";
import DatePickerInput from "@/components/ui/DatePickerInput";
import SearchInput from "@/components/ui/SearchInput";
import Pagination from "@/components/ui/Pagination";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import EmptyState from "@/components/ui/EmptyState";
import { confirmAction } from "@/components/ui/ConfirmToast";

const PERIODS = [
  { id: "all", label: "Semua" },
  { id: "daily", label: "Harian" },
  { id: "weekly", label: "Mingguan" },
  { id: "monthly", label: "Bulanan" },
];

export default function ReportsPage() {
  const [period, setPeriod] = useState("monthly");
  const [refDate, setRefDate] = useState(new Date());
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [editingSaleId, setEditingSaleId] = useState(null);

  // Invoices table
  const [sales, setSales] = useState([]);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 350);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const dateStr = refDate ? new Date(refDate).toISOString().slice(0, 10) : "";
      const [repRes, salesRes] = await Promise.all([
        request.get(API_ENDPOINTS.REPORTS.PROFIT, { period, date: dateStr }),
        request.get(API_ENDPOINTS.SALES.LIST, { page, limit, search: debouncedSearch }),
      ]);
      setReport(repRes.data);
      setSales(salesRes.data || []);
      setPagination(salesRes.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [period, refDate, page, limit, debouncedSearch]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, limit]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleDeleteSale = (sale) => {
    confirmAction({
      title: "Hapus Faktur Penjualan",
      message: `Faktur "${sale.invoice_number}" akan dipindahkan ke Tong Sampah dan stok barang dikembalikan.`,
      onConfirm: async () => {
        try {
          await request.del(API_ENDPOINTS.SALES.DELETE(sale.id));
          toast.success("Faktur dihapus & stok dikembalikan");
          loadReport();
        } catch (err) {
          toast.error(err.message);
        }
      },
    });
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const salesRes = await request.get(API_ENDPOINTS.SALES.LIST, {
        page: 1,
        limit: 100,
        search: debouncedSearch,
      });
      exportProfitReportToExcel({
        period,
        refDate,
        summary: report?.summary || {},
        perProduct: report?.per_product || [],
        sales: salesRes.data || sales,
      });
      toast.success("Laporan Excel berhasil diunduh!");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setExporting(false);
    }
  };

  const sum = report?.summary || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Laporan Laba & HPP</h1>
          <p className="text-xs text-slate-500">Analisis omset, HPP FIFO, laba kotor, biaya, dan laba bersih</p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            disabled={loading || exporting || !report}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-xs sm:text-sm font-semibold transition disabled:opacity-50"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
            Export Excel
          </button>
          <button
            type="button"
            onClick={loadReport}
            className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="grid grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-xl flex-1 max-w-md">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`py-2 text-xs font-semibold rounded-lg transition ${
                period === p.id ? "bg-[#1B4332] text-white shadow-xs" : "text-slate-600"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {period !== "all" && (
          <div className="w-full sm:w-56">
            <DatePickerInput
              label="Tanggal Acuan"
              selected={refDate}
              onChange={(d) => setRefDate(d || new Date())}
            />
          </div>
        )}
      </div>

      {/* Summary Grid */}
      {loading && !report ? (
        <SkeletonLoader rows={4} />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
            <p className="text-xs text-slate-500">Omset</p>
            <p className="text-lg font-extrabold text-[#1B4332] mt-1">{formatRupiah(sum.revenue)}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
            <p className="text-xs text-slate-500">Total HPP</p>
            <p className="text-lg font-extrabold text-amber-600 mt-1">{formatRupiah(sum.hpp)}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
            <p className="text-xs text-slate-500">Laba Kotor</p>
            <p className="text-lg font-extrabold text-slate-800 mt-1">{formatRupiah(sum.gross_profit)}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
            <p className="text-xs text-slate-500">Biaya</p>
            <p className="text-lg font-extrabold text-rose-600 mt-1">{formatRupiah(sum.expenses)}</p>
          </div>
          <div className="col-span-2 sm:col-span-1 bg-[#1B4332] text-white rounded-2xl p-4">
            <p className="text-xs text-emerald-200">Laba Bersih</p>
            <p className="text-lg font-extrabold mt-1">{formatRupiah(sum.net_profit)}</p>
          </div>
        </div>
      )}

      {/* Breakdown Per Barang */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-800">
          Laba Per Barang ({report?.per_product?.length || 0})
        </h3>
        {!report?.per_product?.length ? (
          <EmptyState icon={BarChart3} title="Belum ada penjualan pada periode ini" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {report.per_product.map((item) => (
              <div key={item.product_id} className="p-4 rounded-2xl border border-slate-200 space-y-2">
                <div>
                  <p className="text-sm font-bold text-slate-800">{item.product_name}</p>
                  <p className="text-[11px] text-slate-500">
                    {item.qty_sold} {item.unit} terjual · {item.invoice_count} faktur
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <p className="text-slate-400">Omset</p>
                    <p className="font-bold text-slate-800">{formatRupiah(item.revenue)}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Total HPP</p>
                    <p className="font-bold text-amber-600">{formatRupiah(item.total_hpp)}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-slate-400">Laba Kotor</p>
                    <p className="font-extrabold text-[#1B4332]">{formatRupiah(item.gross_profit)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Daftar Faktur Penjualan */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-800">Daftar Faktur Penjualan</h3>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari no faktur atau pelanggan..."
            className="sm:w-72"
          />
        </div>

        <div className="space-y-2.5">
          {sales.map((s) => (
            <div key={s.id} className="p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-800">{s.customer_name}</p>
                <p className="text-xs text-slate-500">
                  {s.invoice_number} · {formatDate(s.sale_date)}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  HPP: {formatRupiah(s.total_hpp)} ·{" "}
                  <span className="text-[#1B4332] font-semibold">
                    Laba: {formatRupiah(Number(s.total_amount) - Number(s.total_hpp))}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-slate-800 mr-1">
                  {formatRupiah(s.total_amount)}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingSaleId(s.id)}
                  className="p-2 rounded-lg text-slate-400 hover:text-[#1B4332] hover:bg-emerald-50"
                  title="Edit Faktur"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSale(s)}
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  title="Hapus Faktur"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <Pagination
          page={page}
          limit={limit}
          total={pagination.total}
          totalPages={pagination.totalPages}
          onPageChange={setPage}
          onLimitChange={setLimit}
        />
      </div>

      <EditInvoiceModal
        saleId={editingSaleId}
        isOpen={Boolean(editingSaleId)}
        onClose={() => setEditingSaleId(null)}
        onSaved={loadReport}
      />
    </div>
  );
}
