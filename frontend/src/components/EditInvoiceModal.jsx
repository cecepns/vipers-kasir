import { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { Minus, Plus, Trash2, Loader2 } from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { formatRupiah } from "@/utils/format";
import Modal from "@/components/ui/Modal";
import SelectDropdown from "@/components/ui/SelectDropdown";
import QuickDateInput from "@/components/ui/QuickDateInput";
import SkeletonLoader from "@/components/ui/SkeletonLoader";

export default function EditInvoiceModal({ saleId, isOpen, onClose, onSaved }) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sale, setSale] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [form, setForm] = useState({
    sale_date: new Date(),
    customer_id: null,
    items: [],
  });

  useEffect(() => {
    if (!isOpen || !saleId) return;
    setLoading(true);
    Promise.all([
      request.get(API_ENDPOINTS.SALES.DETAIL(saleId)),
      request.get(API_ENDPOINTS.CUSTOMERS.LIST, { limit: 100 }),
    ])
      .then(([saleRes, custRes]) => {
        const s = saleRes.data;
        setSale(s);
        setCustomers(custRes.data || []);
        setForm({
          sale_date: s.sale_date ? new Date(s.sale_date) : new Date(),
          customer_id: s.customer_id || null,
          items: (s.items || []).map((i) => ({ ...i })),
        });
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [isOpen, saleId]);

  const customerOptions = [
    { value: null, label: "Umum (tanpa pelanggan)" },
    ...customers.map((c) => ({ value: c.id, label: c.name })),
  ];

  const newTotal = form.items.reduce(
    (sum, i) => sum + (Number(i.qty) || 0) * (Number(i.unit_price) || 0),
    0
  );

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await request.put(API_ENDPOINTS.SALES.UPDATE(saleId), {
        sale_date: form.sale_date,
        customer_id: form.customer_id,
        items: form.items.filter((i) => Number(i.qty) > 0),
      });
      toast.success("Faktur penjualan berhasil diperbarui!");
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Faktur Penjualan"
      subtitle={
        sale
          ? `${sale.invoice_number} · Total sekarang ${formatRupiah(sale.total_amount)}`
          : "Memuat faktur..."
      }
      size="md"
    >
      {loading ? (
        <SkeletonLoader rows={4} />
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          <QuickDateInput
            label="Tanggal Faktur"
            value={form.sale_date}
            onChange={(date) => setForm({ ...form, sale_date: date })}
          />

          <SelectDropdown
            label="Pelanggan"
            options={customerOptions}
            value={form.customer_id}
            onChange={(val) => setForm({ ...form, customer_id: val })}
          />

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-600">
              Barang (ubah jumlah / harga, 0 = hapus baris)
            </p>
            {form.items.map((item, idx) => (
              <div
                key={item.id || idx}
                className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-800">{item.product_name}</p>
                    <p className="text-[11px] text-slate-400">
                      Semula {item.qty} {item.unit} × {formatRupiah(item.unit_price)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...form.items];
                      next[idx].qty = 0;
                      setForm({ ...form, items: next });
                    }}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                    title="Hapus baris"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...form.items];
                        next[idx].qty = Math.max(0, Number(next[idx].qty) - 1);
                        setForm({ ...form, items: next });
                      }}
                      className="w-8 h-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min="0"
                      value={item.qty}
                      onChange={(e) => {
                        const next = [...form.items];
                        next[idx].qty = Math.max(0, Number(e.target.value) || 0);
                        setForm({ ...form, items: next });
                      }}
                      className="w-16 py-1.5 text-center text-xs font-bold bg-white border border-slate-200 rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...form.items];
                        next[idx].qty = Number(next[idx].qty) + 1;
                        setForm({ ...form, items: next });
                      }}
                      className="w-8 h-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-400">×</span>
                    <input
                      type="number"
                      min="0"
                      value={item.unit_price}
                      onChange={(e) => {
                        const next = [...form.items];
                        next[idx].unit_price = Number(e.target.value) || 0;
                        setForm({ ...form, items: next });
                      }}
                      className="w-28 px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-200 rounded-xl text-right"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100 space-y-1">
            <div className="flex justify-between text-xs text-slate-500">
              <span>Total lama</span>
              <span>{formatRupiah(sale?.total_amount || 0)}</span>
            </div>
            <div className="flex justify-between text-sm font-extrabold text-[#1B4332]">
              <span>Total baru</span>
              <span>{formatRupiah(newTotal)}</span>
            </div>
            <p className="text-[11px] text-slate-500 pt-1">
              Stok barang, HPP & laba serta laporan menyesuaikan otomatis.
            </p>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-bold text-white bg-[#1B4332] rounded-xl flex items-center gap-1.5"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Simpan Perubahan
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
