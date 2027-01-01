import { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import {
  ShoppingCart,
  Package,
  Plus,
  Minus,
  Trash2,
  RefreshCw,
  Printer,
  MessageCircle,
  Pencil,
  Loader2,
  CheckCircle2,
  WifiOff,
  CloudUpload,
  Store,
} from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { offlineDb } from "@/utils/offlineDb";
import { useOfflineSync } from "@/context/OfflineSyncContext";
import { formatRupiah, formatDateTime, getAssetUrl, buildWhatsAppReceiptUrl } from "@/utils/format";
import { useDebounce } from "@/hooks/useDebounce";
import SearchInput from "@/components/ui/SearchInput";
import SelectDropdown from "@/components/ui/SelectDropdown";
import DatePickerInput from "@/components/ui/DatePickerInput";
import QuickDateInput from "@/components/ui/QuickDateInput";
import Modal from "@/components/ui/Modal";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import EmptyState from "@/components/ui/EmptyState";
import EditInvoiceModal from "@/components/EditInvoiceModal";

const EMPTY_TAB = () => ({
  items: [],
  customer_id: null,
  price_type: "sell",
  payment_method: "cash",
  sale_date: new Date(),
  due_date: new Date(Date.now() + 30 * 86400000),
  paid_amount: "",
});

const PAYMENT_OPTIONS = [
  { value: "cash", label: "Cash / Tunai" },
  { value: "transfer", label: "Transfer Bank" },
  { value: "qris", label: "QRIS" },
  { value: "debit", label: "Kartu Debit" },
  { value: "piutang", label: "Piutang (Tempo)" },
];

export default function PosPage() {
  const { isOnline, pendingCount, pendingSales, syncing, refreshPending, syncPendingSales } = useOfflineSync();
  const [offlineQueueModal, setOfflineQueueModal] = useState(false);

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [categoryFilter, setCategoryFilter] = useState(null);

  // 4 Concurrent Cart Tabs
  const [activeTab, setActiveTab] = useState(0);
  const [tabs, setTabs] = useState([EMPTY_TAB(), EMPTY_TAB(), EMPTY_TAB(), EMPTY_TAB()]);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Receipt Modal & Editable Store Name
  const [receiptSale, setReceiptSale] = useState(null);
  const [waPhone, setWaPhone] = useState("");
  const [storeInfo, setStoreInfo] = useState(() => {
    try {
      const saved = localStorage.getItem("vipers_store_info");
      return saved ? JSON.parse(saved) : { store_name: "Vipers Kasir", store_address: "", store_phone: "" };
    } catch {
      return { store_name: "Vipers Kasir", store_address: "", store_phone: "" };
    }
  });
  const [editingStore, setEditingStore] = useState(false);

  // Edit Invoice Modal
  const [editModal, setEditModal] = useState(false);

  const currentCart = tabs[activeTab];

  const loadMaster = useCallback(async () => {
    setLoading(true);
    try {
      if (!navigator.onLine) {
        const cached = await offlineDb.getCachedMasterData({
          search: debouncedSearch,
          categoryId: categoryFilter,
        });
        setProducts(cached.products);
        setCategories(cached.categories);
        setCustomers(cached.customers);
        return;
      }

      const [prodRes, catRes, custRes, setRes] = await Promise.all([
        request.get(API_ENDPOINTS.PRODUCTS.LIST, { limit: 100, is_active: 1, search: debouncedSearch, category_id: categoryFilter || "" }),
        request.get(API_ENDPOINTS.CATEGORIES.LIST, { limit: 100 }),
        request.get(API_ENDPOINTS.CUSTOMERS.LIST, { limit: 100 }),
        request.get(API_ENDPOINTS.SETTINGS).catch(() => null),
      ]);
      if (setRes?.data?.store_name) {
        const info = {
          store_name: setRes.data.store_name || "Vipers Kasir",
          store_address: setRes.data.store_address || "",
          store_phone: setRes.data.store_phone || "",
        };
        setStoreInfo(info);
        localStorage.setItem("vipers_store_info", JSON.stringify(info));
      }
      const prods = prodRes.data || [];
      const cats = catRes.data || [];
      const custs = custRes.data || [];
      setProducts(prods);
      setCategories(cats);
      setCustomers(custs);

      // Cache full master data to SQLite when unfiltered so POS works offline
      if (!debouncedSearch && !categoryFilter) {
        offlineDb.cacheMasterData({ products: prods, categories: cats, customers: custs }).catch(() => {});
      }
    } catch (err) {
      // Fallback to SQLite cache if network fails
      try {
        const cached = await offlineDb.getCachedMasterData({
          search: debouncedSearch,
          categoryId: categoryFilter,
        });
        if (cached.products.length > 0) {
          setProducts(cached.products);
          setCategories(cached.categories);
          setCustomers(cached.customers);
          toast("Menampilkan data offline dari SQLite", { icon: "📡" });
          return;
        }
      } catch {
        // ignore
      }
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, categoryFilter]);

  useEffect(() => {
    loadMaster();
  }, [loadMaster]);

  const updateCurrentTab = (updater) => {
    setTabs((prev) =>
      prev.map((tab, idx) => (idx === activeTab ? (typeof updater === "function" ? updater(tab) : { ...tab, ...updater }) : tab))
    );
  };

  const addToCart = (product) => {
    if (Number(product.stock) <= 0) {
      return toast.error(`Stok ${product.name} habis`);
    }
    updateCurrentTab((tab) => {
      const existing = tab.items.find((i) => i.product_id === product.id);
      const priceType = tab.price_type;
      const unitPrice =
        priceType === "wholesale" && Number(product.wholesale_price) > 0
          ? Number(product.wholesale_price)
          : Number(product.sell_price);

      if (existing) {
        if (existing.qty + 1 > Number(product.stock)) {
          toast.error("Melebihi stok tersedia");
          return tab;
        }
        return {
          ...tab,
          items: tab.items.map((i) =>
            i.product_id === product.id ? { ...i, qty: i.qty + 1 } : i
          ),
        };
      }
      return {
        ...tab,
        items: [
          ...tab.items,
          {
            product_id: product.id,
            name: product.name,
            unit: product.unit,
            stock: Number(product.stock),
            sell_price: Number(product.sell_price),
            wholesale_price: Number(product.wholesale_price),
            price_type: priceType,
            unit_price: unitPrice,
            qty: 1,
          },
        ],
      };
    });
  };

  const updateItemQty = (productId, delta) => {
    updateCurrentTab((tab) => ({
      ...tab,
      items: tab.items
        .map((i) => {
          if (i.product_id !== productId) return i;
          const nextQty = i.qty + delta;
          if (nextQty > i.stock) {
            toast.error("Melebihi stok tersedia");
            return i;
          }
          return { ...i, qty: nextQty };
        })
        .filter((i) => i.qty > 0),
    }));
  };

  const updateItemPrice = (productId, priceType, customPrice) => {
    updateCurrentTab((tab) => ({
      ...tab,
      items: tab.items.map((i) => {
        if (i.product_id !== productId) return i;
        let nextPrice = i.unit_price;
        if (customPrice !== undefined) {
          nextPrice = Number(customPrice) || 0;
        } else if (priceType) {
          nextPrice =
            priceType === "wholesale" && i.wholesale_price > 0
              ? i.wholesale_price
              : i.sell_price;
        }
        return { ...i, price_type: priceType || i.price_type, unit_price: nextPrice };
      }),
    }));
  };

  const setGlobalPriceType = (priceType) => {
    updateCurrentTab((tab) => ({
      ...tab,
      price_type: priceType,
      items: tab.items.map((i) => ({
        ...i,
        price_type: priceType,
        unit_price:
          priceType === "wholesale" && i.wholesale_price > 0
            ? i.wholesale_price
            : i.sell_price,
      })),
    }));
  };

  const cartTotal = currentCart.items.reduce((sum, i) => sum + i.qty * i.unit_price, 0);
  const cartItemCount = currentCart.items.reduce((sum, i) => sum + i.qty, 0);
  const paidNum = currentCart.paid_amount === "" ? cartTotal : Number(currentCart.paid_amount);
  const changeAmount = currentCart.payment_method === "piutang" ? 0 : Math.max(0, paidNum - cartTotal);

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (currentCart.items.length === 0) return toast.error("Keranjang masih kosong");

    const selectedCust = customers.find((c) => c.id === currentCart.customer_id);
    const payload = {
      sale_date: currentCart.sale_date,
      customer_id: currentCart.customer_id,
      customer_name: selectedCust?.name || "Umum",
      payment_method: currentCart.payment_method,
      price_type: currentCart.price_type,
      total_amount: cartTotal,
      paid_amount: currentCart.payment_method === "piutang" ? Number(currentCart.paid_amount || 0) : paidNum,
      change_amount: changeAmount,
      due_date: currentCart.payment_method === "piutang" ? currentCart.due_date : null,
      items: currentCart.items.map((i) => ({
        product_id: i.product_id,
        product_name: i.name,
        qty: i.qty,
        price_type: i.price_type,
        unit_price: i.unit_price,
        subtotal: i.qty * i.unit_price,
      })),
    };

    const saveOfflineFallback = async () => {
      const saved = await offlineDb.saveOfflineSale(payload);
      await refreshPending();
      toast.success("Offline: Transaksi disimpan di SQLite lokal & akan sync otomatis saat online!");
      setReceiptSale({
        id: null,
        is_offline: true,
        invoice_number: saved.invoice_number,
        sale_date: saved.sale_date,
        customer_name: payload.customer_name,
        payment_method: payload.payment_method,
        total_amount: payload.total_amount,
        paid_amount: payload.paid_amount,
        change_amount: payload.change_amount,
        status: payload.payment_method === "piutang" ? "belum_lunas" : "lunas",
        items: payload.items,
      });
      setWaPhone(selectedCust?.phone || "");
      setCheckoutOpen(false);
      updateCurrentTab(EMPTY_TAB());
      loadMaster();
    };

    setSaving(true);
    try {
      if (!navigator.onLine) {
        await saveOfflineFallback();
        return;
      }

      const res = await request.post(API_ENDPOINTS.SALES.CREATE, payload);
      toast.success("Transaksi berhasil disimpan!");
      const detail = await request.get(API_ENDPOINTS.SALES.DETAIL(res.data.id));
      setReceiptSale(detail.data);
      setWaPhone(detail.data?.customer_phone || "");
      setCheckoutOpen(false);
      updateCurrentTab(EMPTY_TAB());
      loadMaster();
    } catch (err) {
      if (!navigator.onLine || err.message.includes("Tidak dapat terhubung ke server")) {
        await saveOfflineFallback();
      } else {
        toast.error(err.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const openEditInvoice = () => {
    if (!receiptSale) return;
    setEditModal(true);
  };

  const handleSaveStoreInfo = async (e) => {
    e.preventDefault();
    localStorage.setItem("vipers_store_info", JSON.stringify(storeInfo));
    try {
      if (navigator.onLine) {
        await request.put(API_ENDPOINTS.SETTINGS, storeInfo);
      }
      toast.success("Nama & info toko di struk diperbarui!");
      setEditingStore(false);
    } catch (err) {
      toast.success("Disimpan secara lokal untuk struk");
      setEditingStore(false);
    }
  };

  const categoryOptions = categories.map((c) => ({ value: c.id, label: c.name }));
  const customerOptions = [
    { value: null, label: "Umum (tanpa pelanggan)" },
    ...customers.map((c) => ({ value: c.id, label: c.name })),
  ];

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-800">Penjualan (Kasir)</h1>
            {!isOnline && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                <WifiOff className="w-3 h-3" />
                Mode Offline (SQLite)
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">Multi-tab kasir, stok otomatis FIFO & dukungan offline SQLite</p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={() => setOfflineQueueModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold hover:bg-amber-100 transition"
            >
              <CloudUpload className={`w-4 h-4 ${syncing ? "animate-bounce" : ""}`} />
              {pendingCount} Pending Sync
            </button>
          )}
          <button
            type="button"
            onClick={loadMaster}
            className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* 4 Concurrent Cart Tabs */}
      <div className="grid grid-cols-4 gap-2">
        {tabs.map((tab, idx) => {
          const count = tab.items.reduce((s, i) => s + i.qty, 0);
          const isActive = activeTab === idx;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => setActiveTab(idx)}
              className={`p-2.5 rounded-2xl border text-left transition ${
                isActive
                  ? "bg-[#1B4332] text-white border-[#1B4332] shadow-sm"
                  : "bg-white text-slate-700 border-slate-200 hover:border-[#1B4332]/40"
              }`}
            >
              <p className="text-xs font-bold">Tab {idx + 1}</p>
              <p className={`text-[11px] truncate ${isActive ? "text-emerald-200" : "text-slate-400"}`}>
                {count > 0 ? `${count} item` : "Kosong"}
              </p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Left: Product Catalog */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-4 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Cari barang / SKU / barcode..."
              className="flex-1"
            />
            <div className="w-full sm:w-52">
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
            <SkeletonLoader rows={4} />
          ) : products.length === 0 ? (
            <EmptyState icon={Package} title="Barang tidak ditemukan" />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {products.map((p) => {
                const inCart = currentCart.items.find((i) => i.product_id === p.id);
                const outOfStock = Number(p.stock) <= 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => addToCart(p)}
                    className={`relative text-left p-3 rounded-2xl border transition flex flex-col justify-between ${
                      outOfStock
                        ? "bg-slate-50 border-slate-100 opacity-50 cursor-not-allowed"
                        : inCart
                        ? "bg-emerald-50/40 border-[#1B4332] ring-1 ring-[#1B4332]/20"
                        : "bg-white border-slate-200 hover:border-[#1B4332]/50 hover:shadow-sm"
                    }`}
                  >
                    {inCart && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-[#1B4332] text-white text-[10px] font-bold">
                        {inCart.qty}x
                      </span>
                    )}
                    <div className="w-full aspect-4/3 rounded-xl bg-slate-100 mb-2.5 flex items-center justify-center overflow-hidden">
                      {p.photo_url ? (
                        <img
                          src={getAssetUrl(p.photo_url)}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package className="w-7 h-7 text-slate-400" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800 line-clamp-2 leading-snug">
                        {p.name}
                      </p>
                      <p className="text-sm font-extrabold text-[#1B4332] mt-1">
                        {formatRupiah(
                          currentCart.price_type === "wholesale" && Number(p.wholesale_price) > 0
                            ? p.wholesale_price
                            : p.sell_price
                        )}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Stok: {p.stock} {p.unit}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Desktop Cart Summary / Mobile Floating Bar */}
        <div className="hidden lg:flex flex-col bg-white rounded-2xl border border-slate-200/80 p-5 sticky top-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">
              Keranjang · Tab {activeTab + 1}
            </h2>
            {currentCart.items.length > 0 && (
              <button
                type="button"
                onClick={() => updateCurrentTab(EMPTY_TAB())}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                Kosongkan
              </button>
            )}
          </div>

          {currentCart.items.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Klik barang di sebelah kiri untuk menambahkan ke keranjang.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {currentCart.items.map((item) => (
                <div key={item.product_id} className="p-2.5 rounded-xl bg-slate-50 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 truncate">{item.name}</p>
                    <p className="text-[11px] text-[#1B4332] font-semibold">
                      {formatRupiah(item.unit_price)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateItemQty(item.product_id, -1)}
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center text-xs font-bold">{item.qty}</span>
                    <button
                      type="button"
                      onClick={() => updateItemQty(item.product_id, 1)}
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Total ({cartItemCount} item)</span>
              <span className="text-xl font-extrabold text-[#1B4332]">{formatRupiah(cartTotal)}</span>
            </div>
            <button
              type="button"
              disabled={currentCart.items.length === 0}
              onClick={() => setCheckoutOpen(true)}
              className="w-full py-3 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40 transition"
            >
              <ShoppingCart className="w-4 h-4" />
              Bayar Sekarang
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Floating Checkout Bar */}
      <div className="lg:hidden fixed bottom-16 inset-x-4 z-10 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 flex items-center justify-between">
        <div>
          <p className="text-[11px] text-slate-500">
            Tab {activeTab + 1} · {cartItemCount} item
          </p>
          <p className="text-base font-extrabold text-[#1B4332]">{formatRupiah(cartTotal)}</p>
        </div>
        <button
          type="button"
          disabled={currentCart.items.length === 0}
          onClick={() => setCheckoutOpen(true)}
          className="px-5 py-2.5 rounded-xl bg-[#1B4332] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
        >
          <ShoppingCart className="w-4 h-4" />
          Bayar
        </button>
      </div>

      {/* Checkout Modal */}
      <Modal
        isOpen={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        title={`Checkout · Tab ${activeTab + 1}`}
        size="lg"
      >
        <form onSubmit={handleCheckout} className="space-y-4">
          <QuickDateInput
            label="Tanggal Transaksi"
            value={currentCart.sale_date}
            onChange={(date) => updateCurrentTab({ sale_date: date })}
          />
          <SelectDropdown
            label="Pelanggan"
            options={customerOptions}
            value={currentCart.customer_id}
            onChange={(val) => updateCurrentTab({ customer_id: val })}
            placeholder="Umum (tanpa pelanggan)"
          />

          {/* Global Price Type */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Jenis Harga (Semua Barang)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setGlobalPriceType("sell")}
                className={`py-2 rounded-xl text-xs font-bold border transition ${
                  currentCart.price_type === "sell"
                    ? "bg-[#1B4332] text-white border-[#1B4332]"
                    : "bg-white text-slate-600 border-slate-200"
                }`}
              >
                Harga Jual
              </button>
              <button
                type="button"
                onClick={() => setGlobalPriceType("wholesale")}
                className={`py-2 rounded-xl text-xs font-bold border transition ${
                  currentCart.price_type === "wholesale"
                    ? "bg-[#1B4332] text-white border-[#1B4332]"
                    : "bg-white text-slate-600 border-slate-200"
                }`}
              >
                Harga Grosir
              </button>
            </div>
          </div>

          {/* Cart Items */}
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {currentCart.items.map((item) => (
              <div key={item.product_id} className="p-3 rounded-xl bg-slate-50 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-800">{item.name}</p>
                  <button
                    type="button"
                    onClick={() => updateItemQty(item.product_id, -item.qty)}
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateItemPrice(item.product_id, "sell")}
                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                        item.price_type === "sell" ? "bg-[#1B4332] text-white" : "bg-white text-slate-600 border border-slate-200"
                      }`}
                    >
                      Jual
                    </button>
                    <button
                      type="button"
                      onClick={() => updateItemPrice(item.product_id, "wholesale")}
                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                        item.price_type === "wholesale" ? "bg-[#1B4332] text-white" : "bg-white text-slate-600 border border-slate-200"
                      }`}
                    >
                      Grosir
                    </button>
                    <input
                      type="number"
                      value={item.unit_price}
                      onChange={(e) => updateItemPrice(item.product_id, null, e.target.value)}
                      className="w-24 px-2 py-1 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateItemQty(item.product_id, -1)}
                      className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-bold">{item.qty}</span>
                    <button
                      type="button"
                      onClick={() => updateItemQty(item.product_id, 1)}
                      className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-bold text-[#1B4332] ml-2">
                      {formatRupiah(item.qty * item.unit_price)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectDropdown
              label="Metode Pembayaran"
              options={PAYMENT_OPTIONS}
              value={currentCart.payment_method}
              onChange={(val) => updateCurrentTab({ payment_method: val || "cash" })}
              isSearchable={false}
            />
            {currentCart.payment_method === "piutang" ? (
              <DatePickerInput
                label="Tanggal Jatuh Tempo"
                selected={currentCart.due_date}
                onChange={(date) => updateCurrentTab({ due_date: date })}
              />
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Nominal Bayar (Rp)
                </label>
                <input
                  type="number"
                  min="0"
                  value={currentCart.paid_amount}
                  onChange={(e) => updateCurrentTab({ paid_amount: e.target.value })}
                  placeholder={String(cartTotal)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
                />
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-100 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-600">
                Kembalian: <strong>{formatRupiah(changeAmount)}</strong>
              </p>
              <p className="text-xs text-slate-500">Total Tagihan</p>
            </div>
            <p className="text-2xl font-extrabold text-[#1B4332]">{formatRupiah(cartTotal)}</p>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-sm font-bold flex items-center justify-center gap-2"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Simpan Transaksi
          </button>
        </form>
      </Modal>

      {/* Receipt / Struk Penjualan Modal */}
      <Modal
        isOpen={Boolean(receiptSale)}
        onClose={() => setReceiptSale(null)}
        title="Struk Penjualan"
        size="sm"
      >
        {receiptSale && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 p-3 rounded-xl text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Transaksi berhasil disimpan!
            </div>

            <div
              id="printable-receipt"
              className="p-4 rounded-2xl border border-dashed border-slate-300 bg-white text-xs space-y-2"
            >
              <div className="text-center border-b border-dashed border-slate-200 pb-2">
                <h4 className="font-bold text-sm text-slate-800">{storeInfo.store_name || "Vipers Kasir"}</h4>
                {storeInfo.store_address && (
                  <p className="text-[10px] text-slate-500">{storeInfo.store_address}</p>
                )}
                {storeInfo.store_phone && (
                  <p className="text-[10px] text-slate-500">Telp: {storeInfo.store_phone}</p>
                )}
                <p className="text-[11px] text-slate-500 mt-1">{receiptSale.invoice_number}</p>
              </div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>Tanggal</span>
                <span>{formatDateTime(receiptSale.sale_date)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>Pelanggan</span>
                <span>{receiptSale.customer_name || "Umum"}</span>
              </div>
              <div className="border-t border-dashed border-slate-200 pt-2 space-y-1.5">
                {(receiptSale.items || []).map((i) => (
                  <div key={i.id} className="flex justify-between">
                    <div>
                      <p className="font-semibold text-slate-800">{i.product_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {i.qty} x {formatRupiah(i.unit_price)}
                      </p>
                    </div>
                    <span className="font-semibold">{formatRupiah(i.subtotal)}</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-dashed border-slate-200 pt-2 space-y-1">
                <div className="flex justify-between font-bold text-sm text-slate-800">
                  <span>TOTAL</span>
                  <span>{formatRupiah(receiptSale.total_amount)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Bayar ({String(receiptSale.payment_method).toUpperCase()})</span>
                  <span>{formatRupiah(receiptSale.paid_amount)}</span>
                </div>
                {Number(receiptSale.change_amount) > 0 && (
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>Kembalian</span>
                    <span>{formatRupiah(receiptSale.change_amount)}</span>
                  </div>
                )}
              </div>
              <p className="text-center text-[11px] text-slate-400 pt-2">
                Terima kasih atas kunjungan Anda
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                No. WhatsApp Pelanggan
              </label>
              <input
                type="text"
                value={waPhone}
                onChange={(e) => setWaPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>

            {editingStore ? (
              <form onSubmit={handleSaveStoreInfo} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-[#1B4332]" />
                  Edit Header Struk Toko
                </p>
                <input
                  type="text"
                  value={storeInfo.store_name ?? ""}
                  onChange={(e) => setStoreInfo({ ...storeInfo, store_name: e.target.value })}
                  placeholder="Nama Toko"
                  required
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                />
                <input
                  type="text"
                  value={storeInfo.store_address ?? ""}
                  onChange={(e) => setStoreInfo({ ...storeInfo, store_address: e.target.value })}
                  placeholder="Alamat Toko (opsional)"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                />
                <input
                  type="text"
                  value={storeInfo.store_phone ?? ""}
                  onChange={(e) => setStoreInfo({ ...storeInfo, store_phone: e.target.value })}
                  placeholder="No. Telp / WA Toko (opsional)"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingStore(false)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-200 rounded-lg"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-bold text-white bg-[#1B4332] rounded-lg"
                  >
                    Simpan Nama Toko
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setEditingStore(true)}
                className="w-full py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5"
              >
                <Store className="w-3.5 h-3.5 text-[#1B4332]" />
                Edit Nama Toko di Struk
              </button>
            )}

            <div className="space-y-2">
              {!receiptSale.is_offline && (
                <button
                  type="button"
                  onClick={openEditInvoice}
                  className="w-full py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Faktur (tanggal, pelanggan, barang)
                </button>
              )}
              <a
                href={buildWhatsAppReceiptUrl(receiptSale, storeInfo.store_name || "Vipers Kasir", waPhone)}
                target="_blank"
                rel="noreferrer"
                className="w-full py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                Kirim ke WhatsApp
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="w-full py-2.5 rounded-xl bg-emerald-50 text-[#1B4332] hover:bg-emerald-100 text-xs font-bold flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" />
                Print / Simpan PDF
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Faktur Modal (menggunakan QuickDateInput) */}
      <EditInvoiceModal
        saleId={receiptSale?.id}
        isOpen={editModal}
        onClose={() => setEditModal(false)}
        onSaved={async () => {
          if (receiptSale?.id) {
            const detail = await request.get(API_ENDPOINTS.SALES.DETAIL(receiptSale.id));
            setReceiptSale(detail.data);
          }
          loadMaster();
        }}
      />

      {/* Antrian Transaksi Offline (SQLite) */}
      <Modal
        isOpen={offlineQueueModal}
        onClose={() => setOfflineQueueModal(false)}
        title="Transaksi Offline (SQLite Lokal)"
        subtitle="Transaksi akan otomatis dikirim ke server saat koneksi online"
      >
        <div className="space-y-4">
          {pendingSales.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">
              Semua transaksi offline sudah tersinkronisasi.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {pendingSales.map((s) => (
                <div key={s.local_id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-800">{s.invoice_number}</p>
                    <p className="text-[11px] text-slate-500">
                      {formatDateTime(s.sale_date)} · {s.customer_name} · {s.items.length} item
                    </p>
                    {s.error_message && (
                      <p className="text-[11px] text-rose-600 mt-0.5">{s.error_message}</p>
                    )}
                  </div>
                  <span className="text-xs font-bold text-[#1B4332]">
                    {formatRupiah(s.total_amount)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOfflineQueueModal(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={!isOnline || syncing || pendingSales.length === 0}
              onClick={async () => {
                await syncPendingSales();
                loadMaster();
              }}
              className="px-4 py-2 text-xs font-bold text-white bg-[#1B4332] rounded-xl flex items-center gap-1.5 disabled:opacity-50"
            >
              {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />}
              Sync Sekarang
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
