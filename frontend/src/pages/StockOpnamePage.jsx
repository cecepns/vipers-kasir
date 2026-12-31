import { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import { ClipboardCheck, Loader2 } from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { formatDateTime } from "@/utils/format";
import DatePickerInput from "@/components/ui/DatePickerInput";
import Badge from "@/components/ui/Badge";
import SkeletonLoader from "@/components/ui/SkeletonLoader";

export default function StockOpnamePage() {
  const [products, setProducts] = useState([]);
  const [history, setHistory] = useState([]);
  const [counts, setCounts] = useState({});
  const [opnameDate, setOpnameDate] = useState(new Date());
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, histRes] = await Promise.all([
        request.get(API_ENDPOINTS.PRODUCTS.LIST, { limit: 100 }),
        request.get(API_ENDPOINTS.STOCK_OPNAMES.LIST, { limit: 10 }),
      ]);
      const list = prodRes.data || [];
      setProducts(list);
      setHistory(histRes.data || []);
      const initCounts = {};
      list.forEach((p) => {
        initCounts[p.id] = p.stock;
      });
      setCounts(initCounts);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (e) => {
    e.preventDefault();
    const items = products
      .filter((p) => Number(counts[p.id]) !== Number(p.stock))
      .map((p) => ({
        product_id: p.id,
        physical_stock: Number(counts[p.id]),
      }));

    if (items.length === 0) {
      return toast("Tidak ada selisih stok untuk disimpan", { icon: "ℹ️" });
    }

    setSaving(true);
    try {
      await request.post(API_ENDPOINTS.STOCK_OPNAMES.CREATE, {
        opname_date: opnameDate,
        notes,
        items,
      });
      toast.success("Stok opname berhasil disimpan!");
      setNotes("");
      loadData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-800">Stok Opname</h1>
        <p className="text-xs text-slate-500">Hitung fisik stok barang dan sesuaikan selisih otomatis</p>
      </div>

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <DatePickerInput
            label="Tanggal Opname"
            selected={opnameDate}
            onChange={setOpnameDate}
            showTimeSelect
          />
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Catatan Opname
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Opname rutin bulanan"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
        </div>

        {loading ? (
          <SkeletonLoader rows={5} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase text-slate-400">
                  <th className="py-3 px-3">Barang</th>
                  <th className="py-3 px-3 text-center">Stok Sistem</th>
                  <th className="py-3 px-3 text-center">Stok Fisik</th>
                  <th className="py-3 px-3 text-right">Selisih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {products.map((p) => {
                  const physical = counts[p.id] ?? p.stock;
                  const diff = Number(physical) - Number(p.stock);
                  return (
                    <tr key={p.id}>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-slate-800">{p.name}</p>
                        <p className="text-[11px] text-slate-400">{p.sku} · {p.unit}</p>
                      </td>
                      <td className="py-3 px-3 text-center font-semibold text-slate-600">
                        {p.stock}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <input
                          type="number"
                          min="0"
                          value={physical}
                          onChange={(e) => setCounts({ ...counts, [p.id]: e.target.value })}
                          className="w-24 px-3 py-1.5 text-center text-sm font-bold border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
                        />
                      </td>
                      <td className="py-3 px-3 text-right">
                        {diff === 0 ? (
                          <Badge>Sesuai</Badge>
                        ) : diff > 0 ? (
                          <Badge variant="success">+{diff}</Badge>
                        ) : (
                          <Badge variant="danger">{diff}</Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-sm font-bold"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardCheck className="w-4 h-4" />}
            Simpan Penyesuaian Opname
          </button>
        </div>
      </form>

      {history.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-800">Riwayat Stok Opname</h3>
          <div className="space-y-2">
            {history.map((h) => (
              <div key={h.id} className="p-3 rounded-xl bg-slate-50 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-slate-800">{h.opname_number}</p>
                  <p className="text-slate-500">{formatDateTime(h.opname_date)} · {h.notes || "-"}</p>
                </div>
                <Badge>{h.item_count} barang disesuaikan</Badge>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
