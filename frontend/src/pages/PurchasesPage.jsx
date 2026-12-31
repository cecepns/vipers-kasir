import { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import { Plus, ClipboardList, Trash2, Loader2 } from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { formatRupiah, formatDateTime } from "@/utils/format";
import { useDebounce } from "@/hooks/useDebounce";
import SearchInput from "@/components/ui/SearchInput";
import SelectDropdown from "@/components/ui/SelectDropdown";
import DatePickerInput from "@/components/ui/DatePickerInput";
import Pagination from "@/components/ui/Pagination";
import Modal from "@/components/ui/Modal";
import Badge from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import SkeletonLoader from "@/components/ui/SkeletonLoader";

const PAY_OPTIONS = [
  { value: "cash", label: "Cash / Tunai" },
  { value: "transfer", label: "Transfer Bank" },
  { value: "hutang", label: "Hutang Supplier (Tempo)" },
];

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 350);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    supplier_id: null,
    purchase_date: new Date(),
    payment_method: "cash",
    due_date: new Date(Date.now() + 30 * 86400000),
    notes: "",
    items: [{ product_id: null, qty: 1, buy_price: 0 }],
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [purRes, supRes, prodRes] = await Promise.all([
        request.get(API_ENDPOINTS.PURCHASES.LIST, { page, limit, search: debouncedSearch }),
        request.get(API_ENDPOINTS.SUPPLIERS.LIST, { limit: 100 }),
        request.get(API_ENDPOINTS.PRODUCTS.LIST, { limit: 100 }),
      ]);
      setPurchases(purRes.data || []);
      setPagination(purRes.pagination || { total: 0, totalPages: 1 });
      setSuppliers(supRes.data || []);
      setProducts(prodRes.data || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, limit]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const supplierOptions = [
    { value: null, label: "Supplier Umum" },
    ...suppliers.map((s) => ({ value: s.id, label: s.name })),
  ];
  const productOptions = products.map((p) => ({
    value: p.id,
    label: `${p.name} (${p.unit})`,
    buy_price: Number(p.buy_price),
  }));

  const handleProductPick = (idx, prodId, opt) => {
    const next = [...form.items];
    next[idx].product_id = prodId;
    if (opt?.buy_price) next[idx].buy_price = opt.buy_price;
    setForm({ ...form, items: next });
  };

  const totalAmount = form.items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.buy_price) || 0), 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validItems = form.items.filter((i) => i.product_id && Number(i.qty) > 0);
    if (validItems.length === 0) return toast.error("Pilih minimal 1 barang");

    setSaving(true);
    try {
      await request.post(API_ENDPOINTS.PURCHASES.CREATE, {
        ...form,
        items: validItems,
      });
      toast.success("Pembelian disimpan & batch stok FIFO baru dibuat");
      setModalOpen(false);
      setForm({
        supplier_id: null,
        purchase_date: new Date(),
        payment_method: "cash",
        due_date: new Date(Date.now() + 30 * 86400000),
        notes: "",
        items: [{ product_id: null, qty: 1, buy_price: 0 }],
      });
      fetchData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Pembelian Stok</h1>
          <p className="text-xs text-slate-500">Catat pembelian dari supplier & buat batch FIFO otomatis</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-sm font-semibold transition"
        >
          <Plus className="w-4 h-4" />
          Catat Pembelian
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Cari nomor pembelian atau supplier..."
          className="max-w-md"
        />

        {loading ? (
          <SkeletonLoader rows={5} />
        ) : purchases.length === 0 ? (
          <EmptyState icon={ClipboardList} title="Belum ada pembelian" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase text-slate-400">
                  <th className="py-3 px-3">No. Pembelian</th>
                  <th className="py-3 px-3">Supplier</th>
                  <th className="py-3 px-3">Tanggal</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {purchases.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 font-bold text-slate-800">{p.purchase_number}</td>
                    <td className="py-3 px-3 text-slate-600 text-xs">{p.supplier_name}</td>
                    <td className="py-3 px-3 text-slate-500 text-xs">{formatDateTime(p.purchase_date)}</td>
                    <td className="py-3 px-3">
                      <Badge variant={p.status === "lunas" ? "success" : "warning"}>
                        {p.status === "lunas" ? "Lunas" : "Hutang"}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-[#1B4332]">
                      {formatRupiah(p.total_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={page}
          limit={limit}
          total={pagination.total}
          totalPages={pagination.totalPages}
          onPageChange={setPage}
          onLimitChange={setLimit}
        />
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Catat Pembelian Baru"
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectDropdown
              label="Supplier"
              options={supplierOptions}
              value={form.supplier_id}
              onChange={(val) => setForm({ ...form, supplier_id: val })}
            />
            <DatePickerInput
              label="Tanggal Pembelian"
              selected={form.purchase_date}
              onChange={(date) => setForm({ ...form, purchase_date: date })}
              showTimeSelect
            />
            <SelectDropdown
              label="Metode Pembayaran"
              options={PAY_OPTIONS}
              value={form.payment_method}
              onChange={(val) => setForm({ ...form, payment_method: val || "cash" })}
              isSearchable={false}
            />
            {form.payment_method === "hutang" && (
              <DatePickerInput
                label="Jatuh Tempo"
                selected={form.due_date}
                onChange={(date) => setForm({ ...form, due_date: date })}
              />
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-600">Daftar Barang</p>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    items: [...form.items, { product_id: null, qty: 1, buy_price: 0 }],
                  })
                }
                className="text-xs font-bold text-[#1B4332] hover:underline"
              >
                + Tambah Baris
              </button>
            </div>
            {form.items.map((item, idx) => (
              <div key={idx} className="p-3 rounded-xl bg-slate-50 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <div className="sm:col-span-6">
                  <SelectDropdown
                    options={productOptions}
                    value={item.product_id}
                    onChange={(val, opt) => handleProductPick(idx, val, opt)}
                    placeholder="Pilih barang..."
                  />
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="number"
                    min="1"
                    value={item.qty}
                    onChange={(e) => {
                      const next = [...form.items];
                      next[idx].qty = Number(e.target.value) || 0;
                      setForm({ ...form, items: next });
                    }}
                    placeholder="Qty"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
                  />
                </div>
                <div className="sm:col-span-3">
                  <input
                    type="number"
                    min="0"
                    value={item.buy_price}
                    onChange={(e) => {
                      const next = [...form.items];
                      next[idx].buy_price = Number(e.target.value) || 0;
                      setForm({ ...form, items: next });
                    }}
                    placeholder="Harga beli"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  {form.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          items: form.items.filter((_, i) => i !== idx),
                        })
                      }
                      className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50/70 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">Total Pembelian</span>
            <span className="text-xl font-extrabold text-[#1B4332]">{formatRupiah(totalAmount)}</span>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#1B4332] rounded-xl flex items-center gap-1.5"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Simpan Pembelian
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
