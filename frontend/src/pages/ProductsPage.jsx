import { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import {
  Plus,
  Package,
  Pencil,
  Trash2,
  Layers,
  ArrowDownToLine,
  ArrowUpFromLine,
  ImagePlus,
  Loader2,
  CheckCircle2,
  TrendingDown,
} from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { formatRupiah, formatDate, formatDateTime, getAssetUrl } from "@/utils/format";
import { useDebounce } from "@/hooks/useDebounce";
import SearchInput from "@/components/ui/SearchInput";
import SelectDropdown from "@/components/ui/SelectDropdown";
import DatePickerInput from "@/components/ui/DatePickerInput";
import Pagination from "@/components/ui/Pagination";
import Modal from "@/components/ui/Modal";
import Badge from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import { confirmAction } from "@/components/ui/ConfirmToast";

const INITIAL_FORM = {
  name: "",
  sku: "",
  barcode: "",
  category_id: null,
  unit: "PCS",
  min_stock: 10,
  buy_price: "",
  sell_price: "",
  wholesale_price: "",
  initial_stock: "",
  entry_date: new Date(),
  is_active: 1,
};

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 350);
  const [categoryFilter, setCategoryFilter] = useState(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  // Product Form Modal
  const [formModal, setFormModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [saving, setSaving] = useState(false);

  // Batch & History (loaded inline inside Edit modal + standalone modal)
  const [batchModal, setBatchModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [batchData, setBatchData] = useState({ batches: [], movements: [], summary: null });
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchTab, setBatchTab] = useState("batches");
  const [stockModal, setStockModal] = useState(null); // "in" | "out" | null
  const [stockForm, setStockForm] = useState({ qty: "", buy_price: "", date: new Date(), notes: "" });

  const fetchCategories = useCallback(async () => {
    try {
      const res = await request.get(API_ENDPOINTS.CATEGORIES.LIST, { limit: 100 });
      setCategories(res.data || []);
    } catch {
      // ignore
    }
  }, []);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.PRODUCTS.LIST, {
        page,
        limit,
        search: debouncedSearch,
        category_id: categoryFilter || "",
      });
      setProducts(res.data || []);
      setPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, categoryFilter]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, categoryFilter, limit]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const categoryOptions = categories.map((c) => ({ value: c.id, label: c.name }));

  const openCreate = () => {
    setEditing(null);
    setForm(INITIAL_FORM);
    setPhotoFile(null);
    setPhotoPreview(null);
    setFormModal(true);
  };

  const loadBatchesForProduct = async (productId) => {
    setBatchLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.PRODUCTS.BATCHES(productId), { include_empty: "true" });
      setBatchData(res.data || { batches: [], movements: [], summary: null });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBatchLoading(false);
    }
  };

  const openEdit = (p) => {
    setEditing(p);
    setSelectedProduct(p);
    setForm({
      name: p.name || "",
      sku: p.sku || "",
      barcode: p.barcode || "",
      category_id: p.category_id || null,
      unit: p.unit || "PCS",
      min_stock: p.min_stock ?? 10,
      buy_price: p.buy_price ?? "",
      sell_price: p.sell_price ?? "",
      wholesale_price: p.wholesale_price ?? "",
      initial_stock: "",
      entry_date: p.entry_date ? new Date(p.entry_date) : new Date(),
      is_active: p.is_active ?? 1,
    });
    setPhotoFile(null);
    setPhotoPreview(p.photo_url ? getAssetUrl(p.photo_url) : null);
    setFormModal(true);
    loadBatchesForProduct(p.id);
  };

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) return;
    try {
      const res = await request.post(API_ENDPOINTS.CATEGORIES.CREATE, { name: newCategoryName.trim() });
      await fetchCategories();
      setForm((prev) => ({ ...prev, category_id: res.data.id }));
      setNewCategoryName("");
      toast.success("Kategori ditambahkan");
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("Nama barang wajib diisi");

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("name", form.name);
      if (form.sku) fd.append("sku", form.sku);
      if (form.barcode) fd.append("barcode", form.barcode);
      if (form.category_id) fd.append("category_id", form.category_id);
      fd.append("unit", form.unit || "PCS");
      fd.append("min_stock", form.min_stock || 0);
      fd.append("buy_price", form.buy_price || 0);
      fd.append("sell_price", form.sell_price || 0);
      fd.append("wholesale_price", form.wholesale_price || 0);
      fd.append("is_active", form.is_active ? 1 : 0);
      if (form.entry_date) {
        fd.append("entry_date", new Date(form.entry_date).toISOString().slice(0, 10));
      }
      if (!editing && form.initial_stock) {
        fd.append("initial_stock", form.initial_stock);
      }
      if (photoFile) {
        fd.append("photo", photoFile);
      }

      if (editing) {
        await request.put(API_ENDPOINTS.PRODUCTS.UPDATE(editing.id), fd);
        toast.success("Barang berhasil diperbarui");
      } else {
        await request.post(API_ENDPOINTS.PRODUCTS.CREATE, fd);
        toast.success("Barang berhasil ditambahkan");
      }
      setFormModal(false);
      fetchProducts();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (p) => {
    confirmAction({
      title: "Hapus Barang",
      message: `Pindahkan "${p.name}" ke Tong Sampah?`,
      onConfirm: async () => {
        try {
          await request.del(API_ENDPOINTS.PRODUCTS.DELETE(p.id));
          toast.success("Barang dipindahkan ke Tong Sampah");
          fetchProducts();
        } catch (err) {
          toast.error(err.message);
        }
      },
    });
  };

  const openBatches = async (p) => {
    setSelectedProduct(p);
    setBatchModal(true);
    loadBatchesForProduct(p.id);
  };

  const handleStockAdjust = async (e) => {
    e.preventDefault();
    if (!stockForm.qty || Number(stockForm.qty) <= 0) {
      return toast.error("Jumlah stok harus lebih dari 0");
    }
    setSaving(true);
    try {
      if (stockModal === "in") {
        await request.post(API_ENDPOINTS.PRODUCTS.STOCK_IN(selectedProduct.id), {
          qty: Number(stockForm.qty),
          buy_price: Number(stockForm.buy_price) || selectedProduct.buy_price,
          entry_date: stockForm.date,
          notes: stockForm.notes,
        });
        toast.success("Stok masuk berhasil dicatat");
      } else {
        await request.post(API_ENDPOINTS.PRODUCTS.STOCK_OUT(selectedProduct.id), {
          qty: Number(stockForm.qty),
          movement_date: stockForm.date,
          notes: stockForm.notes,
        });
        toast.success("Stok berhasil dikurangi (FIFO)");
      }
      setStockModal(null);
      setStockForm({ qty: "", buy_price: "", date: new Date(), notes: "" });
      loadBatchesForProduct(selectedProduct.id);
      fetchProducts();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const sum = batchData.summary || {};

  const renderFifoSection = () => (
    <div className="space-y-4">
      {/* Emerald Batch Summary Card (Gambar 2) */}
      <div className="rounded-2xl bg-[#1B4332] text-white p-4 space-y-1.5">
        <p className="text-xs text-emerald-200">{selectedProduct?.name}</p>
        <p className="text-2xl sm:text-3xl font-extrabold">
          {sum.total_stock ?? selectedProduct?.stock ?? 0} {selectedProduct?.unit}
        </p>
        <p className="text-[11px] text-emerald-100/90">
          {sum.active_batches ?? 0} batch aktif · Nilai {formatRupiah(sum.total_value || 0)} · HPP rata-rata{" "}
          {formatRupiah(sum.avg_hpp || 0)}
        </p>
        <p className="text-[11px] text-emerald-200 flex items-center gap-1 pt-0.5">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Total stok = jumlah seluruh batch
        </p>
      </div>

      {/* Notifikasi Total Akumulasi Barang Keluar */}
      <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0">
            <TrendingDown className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-amber-900">Akumulasi Barang Keluar</p>
            <p className="text-[11px] text-amber-700">Total keseluruhan stok keluar / terjual</p>
          </div>
        </div>
        <span className="text-sm font-extrabold text-amber-900 shrink-0">
          {sum.total_out_qty ?? 0} {selectedProduct?.unit}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setStockForm({ qty: "", buy_price: selectedProduct?.buy_price || "", date: new Date(), notes: "" });
            setStockModal("in");
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-[#1B4332] hover:bg-emerald-100 text-xs font-bold transition"
        >
          <ArrowDownToLine className="w-4 h-4" />
          + Stok Masuk
        </button>
        <button
          type="button"
          onClick={() => {
            setStockForm({ qty: "", buy_price: "", date: new Date(), notes: "" });
            setStockModal("out");
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 text-xs font-bold transition"
        >
          <ArrowUpFromLine className="w-4 h-4" />
          - Kurangi Stok
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
        <button
          type="button"
          onClick={() => setBatchTab("batches")}
          className={`py-2 text-xs font-semibold rounded-lg transition ${
            batchTab === "batches" ? "bg-[#1B4332] text-white" : "text-slate-600"
          }`}
        >
          Rincian Batch (FIFO)
        </button>
        <button
          type="button"
          onClick={() => setBatchTab("movements")}
          className={`py-2 text-xs font-semibold rounded-lg transition ${
            batchTab === "movements" ? "bg-[#1B4332] text-white" : "text-slate-600"
          }`}
        >
          Riwayat Masuk / Keluar
        </button>
      </div>

      {batchLoading ? (
        <SkeletonLoader rows={3} />
      ) : batchTab === "batches" ? (
        <div className="space-y-2.5">
          {batchData.batches.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">Belum ada batch stok</p>
          ) : (
            batchData.batches.map((b, idx) => (
              <div
                key={b.id}
                className="p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-slate-800">{b.batch_code}</p>
                    {idx === 0 && b.remaining_qty > 0 && (
                      <Badge variant="success">Keluar duluan (FIFO)</Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Masuk {formatDate(b.entry_date)} · Harga beli {formatRupiah(b.buy_price)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-slate-800">
                    {b.remaining_qty}{" "}
                    <span className="text-xs font-normal text-slate-400">
                      / {b.initial_qty} {selectedProduct?.unit}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Sisa: {formatRupiah(b.remaining_qty * b.buy_price)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {batchData.movements.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">Belum ada riwayat pergerakan stok</p>
          ) : (
            batchData.movements.map((m) => (
              <div
                key={m.id}
                className="p-3 rounded-xl bg-slate-50 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-800">{m.reference_code || m.type}</p>
                  <p className="text-[11px] text-slate-500">
                    {formatDateTime(m.movement_date)} · Saldo: {m.balance_after}
                  </p>
                  {m.notes && <p className="text-[11px] text-slate-400">{m.notes}</p>}
                </div>
                <span className={`font-bold ${m.qty_change >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                  {m.qty_change >= 0 ? `+${m.qty_change}` : m.qty_change} {selectedProduct?.unit}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Master Barang</h1>
          <p className="text-xs text-slate-500">Kelola produk, harga jual/grosir, & stok batch FIFO</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-sm font-semibold transition shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Tambah Barang
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari barang / SKU / barcode..."
            className="flex-1"
          />
          <div className="w-full sm:w-56">
            <SelectDropdown
              options={categoryOptions}
              value={categoryFilter}
              onChange={setCategoryFilter}
              placeholder="Semua Kategori"
              isClearable
            />
          </div>
        </div>

        {loading ? (
          <SkeletonLoader rows={5} />
        ) : products.length === 0 ? (
          <EmptyState
            icon={Package}
            title="Barang tidak ditemukan"
            description="Tambahkan barang baru atau ubah kata kunci pencarian Anda."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase text-slate-400">
                  <th className="py-3 px-3">Barang</th>
                  <th className="py-3 px-3 hidden md:table-cell">Kategori</th>
                  <th className="py-3 px-3">Harga Beli</th>
                  <th className="py-3 px-3">Harga Jual</th>
                  <th className="py-3 px-3 text-center">Stok</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {products.map((p) => {
                  const isLow = Number(p.stock) <= Number(p.min_stock);
                  return (
                    <tr
                      key={p.id}
                      onClick={() => openEdit(p)}
                      className="hover:bg-emerald-50/40 cursor-pointer transition"
                    >
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden shrink-0">
                            {p.photo_url ? (
                              <img
                                src={getAssetUrl(p.photo_url)}
                                alt={p.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Package className="w-5 h-5 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate max-w-[200px]">
                              {p.name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {p.sku} · {p.unit}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 hidden md:table-cell">
                        <Badge>{p.category_name || "Tanpa Kategori"}</Badge>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        {formatRupiah(p.buy_price)}
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-xs font-bold text-[#1B4332]">
                          {formatRupiah(p.sell_price)}
                        </p>
                        {Number(p.wholesale_price) > 0 && (
                          <p className="text-[11px] text-slate-400">
                            Grosir: {formatRupiah(p.wholesale_price)}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => openBatches(p)}
                          className="inline-flex items-center gap-1"
                          title="Lihat Batch & Kartu Stok"
                        >
                          <Badge variant={isLow ? "warning" : "success"}>
                            {p.stock} {p.unit}
                          </Badge>
                        </button>
                      </td>
                      <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openBatches(p)}
                            className="p-2 rounded-lg text-slate-500 hover:text-[#1B4332] hover:bg-emerald-50 transition"
                            title="Stok per Batch & Riwayat"
                          >
                            <Layers className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="p-2 rounded-lg text-slate-500 hover:text-[#1B4332] hover:bg-emerald-50 transition"
                            title="Edit Barang"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(p)}
                            className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition"
                            title="Hapus"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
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

      {/* Create/Edit Product Modal */}
      <Modal
        isOpen={formModal}
        onClose={() => setFormModal(false)}
        title={editing ? "Edit Barang" : "Tambah Barang Baru"}
        size="lg"
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
              {photoPreview ? (
                <img src={photoPreview} alt="Preview" className="w-full h-full object-cover" />
              ) : (
                <Package className="w-8 h-8 text-slate-400" />
              )}
            </div>
            <div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer transition">
                <ImagePlus className="w-4 h-4" />
                Pilih Foto Barang
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setPhotoFile(file);
                      setPhotoPreview(URL.createObjectURL(file));
                    }
                  }}
                />
              </label>
              <p className="text-[11px] text-slate-400 mt-1">JPG, PNG, WEBP maksimal 5MB</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Nama Barang *
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                placeholder="Contoh: Gula Pasir Gulaku 1Kg"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                SKU / Kode (otomatis jika kosong)
              </label>
              <input
                type="text"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="BRG00001"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Barcode
              </label>
              <input
                type="text"
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div>
              <SelectDropdown
                label="Kategori"
                options={categoryOptions}
                value={form.category_id}
                onChange={(val) => setForm({ ...form, category_id: val })}
                placeholder="Pilih kategori..."
                isClearable
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Tambah Kategori Cepat
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Kategori baru..."
                  className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
                />
                <button
                  type="button"
                  onClick={handleAddCategory}
                  className="px-3 py-2 rounded-xl bg-emerald-50 text-[#1B4332] hover:bg-emerald-100 text-xs font-bold"
                >
                  +
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Satuan *
              </label>
              <input
                type="text"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                placeholder="PCS / DUS / CTN"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Stok Minimum
              </label>
              <input
                type="number"
                min="0"
                value={form.min_stock}
                onChange={(e) => setForm({ ...form, min_stock: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Harga Beli / HPP (Rp)
              </label>
              <input
                type="number"
                min="0"
                value={form.buy_price}
                onChange={(e) => setForm({ ...form, buy_price: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Harga Jual (Rp)
              </label>
              <input
                type="number"
                min="0"
                value={form.sell_price}
                onChange={(e) => setForm({ ...form, sell_price: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Harga Grosir (Rp)
              </label>
              <input
                type="number"
                min="0"
                value={form.wholesale_price}
                onChange={(e) => setForm({ ...form, wholesale_price: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            {!editing && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Stok Awal
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.initial_stock}
                  onChange={(e) => setForm({ ...form, initial_stock: e.target.value })}
                  placeholder="0"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
                />
              </div>
            )}

            <DatePickerInput
              label="Tanggal Masuk"
              selected={form.entry_date}
              onChange={(date) => setForm({ ...form, entry_date: date })}
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.is_active)}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked ? 1 : 0 })}
                className="w-4 h-4 accent-[#1B4332] rounded"
              />
              <span className="text-xs font-semibold text-slate-700">Barang Aktif</span>
            </label>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFormModal(false)}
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
                Simpan Barang
              </button>
            </div>
          </div>

          {editing && (
            <div className="pt-5 mt-5 border-t border-slate-200 space-y-3">
              <div>
                <h4 className="text-sm font-bold text-slate-800">Rincian Batch, Stok FIFO & Riwayat</h4>
                <p className="text-[11px] text-slate-500">
                  Kelola stok masuk/keluar FIFO langsung dari halaman edit barang ini.
                </p>
              </div>
              {renderFifoSection()}
            </div>
          )}
        </form>
      </Modal>

      {/* Batch & Stock Card Modal */}
      <Modal
        isOpen={batchModal}
        onClose={() => setBatchModal(false)}
        title={`Stok per Batch — ${selectedProduct?.name || ""}`}
        size="lg"
      >
        {renderFifoSection()}
      </Modal>

      {/* Stock In/Out Modal */}
      <Modal
        isOpen={Boolean(stockModal)}
        onClose={() => setStockModal(null)}
        title={stockModal === "in" ? "Tambah Stok Masuk" : "Kurangi Stok (FIFO)"}
        size="sm"
      >
        <form onSubmit={handleStockAdjust} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Jumlah ({selectedProduct?.unit}) *
            </label>
            <input
              type="number"
              min="1"
              value={stockForm.qty}
              onChange={(e) => setStockForm({ ...stockForm, qty: e.target.value })}
              required
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
            />
          </div>
          {stockModal === "in" && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Harga Beli per Unit (Rp)
              </label>
              <input
                type="number"
                min="0"
                value={stockForm.buy_price}
                onChange={(e) => setStockForm({ ...stockForm, buy_price: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
              />
            </div>
          )}
          <DatePickerInput
            label="Tanggal"
            selected={stockForm.date}
            onChange={(date) => setStockForm({ ...stockForm, date })}
            showTimeSelect={stockModal === "out"}
          />
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Catatan
            </label>
            <input
              type="text"
              value={stockForm.notes}
              onChange={(e) => setStockForm({ ...stockForm, notes: e.target.value })}
              placeholder="Keterangan..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setStockModal(null)}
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
              Simpan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
