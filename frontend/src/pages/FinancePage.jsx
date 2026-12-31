import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Wallet,
  Plus,
  Pencil,
  Trash2,
  HandCoins,
  ArrowUpRight,
  ArrowDownLeft,
  Loader2,
} from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { formatRupiah, formatDate, formatDateTime } from "@/utils/format";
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

const TABS = [
  { id: "piutang", label: "Piutang" },
  { id: "hutang", label: "Hutang" },
  { id: "pembayaran", label: "Pembayaran" },
  { id: "kas", label: "Kas & Bank" },
];

const STATUS_FILTERS = [
  { value: "belum_lunas", label: "Belum Lunas" },
  { value: "lunas", label: "Lunas" },
  { value: "terlambat", label: "Terlambat" },
  { value: "semua", label: "Semua" },
];

const CASH_CATEGORIES = [
  { value: "modal", label: "Modal Masuk" },
  { value: "biaya", label: "Biaya Operasional" },
  { value: "prive", label: "Prive / Penarikan" },
  { value: "lainnya", label: "Pemasukan Lainnya" },
];

const PAY_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "transfer", label: "Transfer" },
  { value: "qris", label: "QRIS" },
  { value: "debit", label: "Debit" },
];

export default function FinancePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") || "piutang";

  const [tab, setTab] = useState(initialTab);
  const [statusFilter, setStatusFilter] = useState("belum_lunas");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 350);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [items, setItems] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [extraInfo, setExtraInfo] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Payment Modal (Create & Edit)
  const [payModal, setPayModal] = useState(null);
  const [editingPayment, setEditingPayment] = useState(null);
  const [payForm, setPayForm] = useState({
    amount: "",
    payment_date: new Date(),
    payment_method: "cash",
    notes: "",
  });

  // Piutang / Hutang CRUD Modal
  const [debtModal, setDebtModal] = useState(null); // { mode: 'piutang' | 'hutang', editing: row | null }
  const [debtForm, setDebtForm] = useState({
    contact_id: null,
    date: new Date(),
    due_date: new Date(Date.now() + 30 * 86400000),
    total_amount: "",
    notes: "",
  });

  // Cash CRUD Modal
  const [cashModal, setCashModal] = useState(false);
  const [editingCash, setEditingCash] = useState(null);
  const [cashForm, setCashForm] = useState({
    category: "biaya",
    amount: "",
    transaction_date: new Date(),
    payment_method: "Cash",
    description: "",
  });

  useEffect(() => {
    const qTab = searchParams.get("tab");
    if (qTab && TABS.some((t) => t.id === qTab)) setTab(qTab);
  }, [searchParams]);

  useEffect(() => {
    Promise.all([
      request.get(API_ENDPOINTS.CUSTOMERS.LIST, { limit: 100 }),
      request.get(API_ENDPOINTS.SUPPLIERS.LIST, { limit: 100 }),
    ])
      .then(([cRes, sRes]) => {
        setCustomers(cRes.data || []);
        setSuppliers(sRes.data || []);
      })
      .catch(() => {});
  }, []);

  const changeTab = (nextTab) => {
    setTab(nextTab);
    setSearchParams({ tab: nextTab });
    setPage(1);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      let res;
      if (tab === "piutang") {
        res = await request.get(API_ENDPOINTS.FINANCE.RECEIVABLES, {
          page,
          limit,
          search: debouncedSearch,
          status: statusFilter,
        });
        setExtraInfo({ total_unpaid: res.total_unpaid || 0 });
      } else if (tab === "hutang") {
        res = await request.get(API_ENDPOINTS.FINANCE.PAYABLES, {
          page,
          limit,
          search: debouncedSearch,
          status: statusFilter === "terlambat" ? "belum_lunas" : statusFilter,
        });
        setExtraInfo({ total_unpaid: res.total_unpaid || 0 });
      } else if (tab === "pembayaran") {
        res = await request.get(API_ENDPOINTS.FINANCE.PAYMENTS, {
          page,
          limit,
          search: debouncedSearch,
        });
      } else {
        res = await request.get(API_ENDPOINTS.FINANCE.CASH, {
          page,
          limit,
          search: debouncedSearch,
        });
        setExtraInfo({ summary: res.summary || {} });
      }
      setItems(res.data || []);
      setPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [tab, page, limit, debouncedSearch, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter, limit]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // --- Piutang & Hutang CRUD ---
  const openCreateDebt = (mode) => {
    setDebtModal({ mode, editing: null });
    setDebtForm({
      contact_id: null,
      date: new Date(),
      due_date: new Date(Date.now() + 30 * 86400000),
      total_amount: "",
      notes: "",
    });
  };

  const openEditDebt = (mode, row) => {
    setDebtModal({ mode, editing: row });
    setDebtForm({
      contact_id: mode === "piutang" ? row.customer_id || null : row.supplier_id || null,
      date: new Date(mode === "piutang" ? row.sale_date : row.purchase_date),
      due_date: row.due_date ? new Date(row.due_date) : new Date(),
      total_amount: String(row.total_amount || ""),
      notes: row.notes || "",
    });
  };

  const handleSaveDebt = async (e) => {
    e.preventDefault();
    if (!debtForm.total_amount || Number(debtForm.total_amount) <= 0) {
      return toast.error("Nominal harus lebih dari 0");
    }
    setSaving(true);
    try {
      const isPiutang = debtModal.mode === "piutang";
      if (debtModal.editing) {
        if (isPiutang) {
          await request.put(API_ENDPOINTS.FINANCE.RECEIVABLE_UPDATE(debtModal.editing.id), {
            customer_id: debtForm.contact_id,
            sale_date: debtForm.date,
            due_date: debtForm.due_date,
            total_amount: Number(debtForm.total_amount),
            notes: debtForm.notes,
          });
        } else {
          await request.put(API_ENDPOINTS.FINANCE.PAYABLE_UPDATE(debtModal.editing.id), {
            supplier_id: debtForm.contact_id,
            purchase_date: debtForm.date,
            due_date: debtForm.due_date,
            total_amount: Number(debtForm.total_amount),
            notes: debtForm.notes,
          });
        }
        toast.success(`${isPiutang ? "Piutang" : "Hutang"} berhasil diperbarui`);
      } else {
        if (isPiutang) {
          await request.post(API_ENDPOINTS.FINANCE.RECEIVABLE_CREATE, {
            customer_id: debtForm.contact_id,
            sale_date: debtForm.date,
            due_date: debtForm.due_date,
            total_amount: Number(debtForm.total_amount),
            notes: debtForm.notes,
          });
        } else {
          await request.post(API_ENDPOINTS.FINANCE.PAYABLE_CREATE, {
            supplier_id: debtForm.contact_id,
            purchase_date: debtForm.date,
            due_date: debtForm.due_date,
            total_amount: Number(debtForm.total_amount),
            notes: debtForm.notes,
          });
        }
        toast.success(`${isPiutang ? "Piutang" : "Hutang"} berhasil ditambahkan`);
      }
      setDebtModal(null);
      fetchData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDebt = (mode, row) => {
    const isPiutang = mode === "piutang";
    confirmAction({
      title: `Hapus ${isPiutang ? "Piutang" : "Hutang"}`,
      message: `Yakin ingin menghapus "${isPiutang ? row.invoice_number : row.purchase_number}"?`,
      onConfirm: async () => {
        try {
          if (isPiutang) {
            await request.del(API_ENDPOINTS.SALES.DELETE(row.id));
          } else {
            await request.del(API_ENDPOINTS.FINANCE.PAYABLE_DELETE(row.id));
          }
          toast.success("Data berhasil dihapus");
          fetchData();
        } catch (err) {
          toast.error(err.message);
        }
      },
    });
  };

  // --- Payment CRUD ---
  const openPayModal = (row, type) => {
    setEditingPayment(null);
    setPayModal({ ...row, payType: type });
    setPayForm({
      amount: String(row.remaining_amount || 0),
      payment_date: new Date(),
      payment_method: "cash",
      notes: "",
    });
  };

  const openEditPayment = (row) => {
    setEditingPayment(row);
    setPayModal({ payType: row.type, invoice_number: row.payment_number });
    setPayForm({
      amount: String(row.amount || 0),
      payment_date: new Date(row.payment_date),
      payment_method: row.payment_method || "cash",
      notes: row.notes || "",
    });
  };

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    if (!payForm.amount || Number(payForm.amount) <= 0) {
      return toast.error("Nominal pembayaran harus lebih dari 0");
    }
    setSaving(true);
    try {
      if (editingPayment) {
        await request.put(API_ENDPOINTS.FINANCE.PAYMENT_UPDATE(editingPayment.id), {
          payment_date: payForm.payment_date,
          payment_method: payForm.payment_method,
          amount: Number(payForm.amount),
          notes: payForm.notes,
        });
        toast.success("Pembayaran berhasil diperbarui");
      } else {
        await request.post(API_ENDPOINTS.FINANCE.PAYMENTS, {
          type: payModal.payType,
          reference_id: payModal.id,
          payment_date: payForm.payment_date,
          payment_method: payForm.payment_method,
          amount: Number(payForm.amount),
          notes: payForm.notes,
        });
        toast.success("Pembayaran berhasil dicatat");
      }
      setPayModal(null);
      setEditingPayment(null);
      fetchData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePayment = (row) => {
    confirmAction({
      title: "Hapus Pembayaran",
      message: `Hapus pembayaran "${row.payment_number}" dan kembalikan saldo piutang/hutang?`,
      onConfirm: async () => {
        try {
          await request.del(API_ENDPOINTS.FINANCE.PAYMENT_DELETE(row.id));
          toast.success("Pembayaran dihapus");
          fetchData();
        } catch (err) {
          toast.error(err.message);
        }
      },
    });
  };

  // --- Cash CRUD ---
  const openCreateCash = (category = "biaya", defaultDesc = "") => {
    setEditingCash(null);
    setCashForm({
      category,
      amount: "",
      transaction_date: new Date(),
      payment_method: "Cash",
      description: defaultDesc,
    });
    setCashModal(true);
  };

  const openEditCash = (row) => {
    setEditingCash(row);
    setCashForm({
      category: row.category || "biaya",
      amount: String(row.amount || ""),
      transaction_date: new Date(row.transaction_date),
      payment_method: row.payment_method || "Cash",
      description: row.description || "",
    });
    setCashModal(true);
  };

  const handleCashSubmit = async (e) => {
    e.preventDefault();
    if (!cashForm.amount || Number(cashForm.amount) <= 0) {
      return toast.error("Nominal harus lebih dari 0");
    }
    setSaving(true);
    try {
      const type = ["biaya", "prive"].includes(cashForm.category) ? "out" : "in";
      if (editingCash) {
        await request.put(API_ENDPOINTS.FINANCE.CASH_UPDATE(editingCash.id), {
          ...cashForm,
          amount: Number(cashForm.amount),
        });
        toast.success("Catatan kas diperbarui");
      } else {
        await request.post(API_ENDPOINTS.FINANCE.CASH, {
          ...cashForm,
          type,
          amount: Number(cashForm.amount),
        });
        toast.success("Catatan kas disimpan");
      }
      setCashModal(false);
      setEditingCash(null);
      fetchData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCash = (row) => {
    confirmAction({
      title: "Hapus Catatan Kas",
      message: `Pindahkan "${row.transaction_number}" ke Tong Sampah?`,
      onConfirm: async () => {
        try {
          await request.del(API_ENDPOINTS.FINANCE.CASH_DELETE(row.id));
          toast.success("Catatan kas dihapus");
          fetchData();
        } catch (err) {
          toast.error(err.message);
        }
      },
    });
  };

  const customerOptions = [
    { value: null, label: "Umum (tanpa pelanggan)" },
    ...customers.map((c) => ({ value: c.id, label: c.name })),
  ];
  const supplierOptions = [
    { value: null, label: "Supplier Umum" },
    ...suppliers.map((s) => ({ value: s.id, label: s.name })),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Keuangan</h1>
          <p className="text-xs text-slate-500">Kelola Piutang Pelanggan, Hutang Supplier, Pembayaran & Kas & Bank</p>
        </div>

        {tab === "piutang" && (
          <button
            type="button"
            onClick={() => openCreateDebt("piutang")}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-xs sm:text-sm font-semibold transition"
          >
            <Plus className="w-4 h-4" />
            Tambah Piutang
          </button>
        )}
        {tab === "hutang" && (
          <button
            type="button"
            onClick={() => openCreateDebt("hutang")}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-xs sm:text-sm font-semibold transition"
          >
            <Plus className="w-4 h-4" />
            Tambah Hutang
          </button>
        )}
        {tab === "kas" && (
          <button
            type="button"
            onClick={() => openCreateCash("biaya")}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-xs sm:text-sm font-semibold transition"
          >
            <Plus className="w-4 h-4" />
            Catat Kas
          </button>
        )}
      </div>

      {/* Main Tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 bg-white border border-slate-200 rounded-2xl">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => changeTab(t.id)}
            className={`py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition ${
              tab === t.id ? "bg-[#1B4332] text-white shadow-xs" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Summary Banner */}
      {tab === "kas" ? (
        <div className="space-y-3">
          <div className="rounded-3xl bg-gradient-to-br from-[#1B4332] to-[#0D281D] text-white p-6">
            <p className="text-xs text-emerald-200">Saldo Kas & Bank</p>
            <p className="text-3xl font-extrabold mt-1">
              {formatRupiah(extraInfo.summary?.balance || 0)}
            </p>
            <div className="grid grid-cols-2 gap-4 mt-4 pt-4 border-t border-white/15">
              <div>
                <p className="text-xs text-emerald-200">Masuk</p>
                <p className="text-base font-bold">{formatRupiah(extraInfo.summary?.total_in || 0)}</p>
              </div>
              <div>
                <p className="text-xs text-emerald-200">Keluar</p>
                <p className="text-base font-bold">{formatRupiah(extraInfo.summary?.total_out || 0)}</p>
              </div>
            </div>
          </div>

          {!extraInfo.summary?.initial_cash_recorded && (
            <button
              type="button"
              onClick={() => openCreateCash("saldo_awal", "Saldo awal kas laci & rekening")}
              className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold hover:bg-amber-100 transition"
            >
              Catat Saldo Awal
            </button>
          )}
        </div>
      ) : (
        (tab === "piutang" || tab === "hutang") && (
          <div className="rounded-3xl bg-[#1B4332] text-white p-5 flex items-center justify-between">
            <div>
              <p className="text-xs text-emerald-200">
                Total {tab === "piutang" ? "Piutang" : "Hutang"} ({statusFilter.replace("_", " ")})
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold mt-1">
                {formatRupiah(extraInfo.total_unpaid || 0)}
              </p>
            </div>
            <HandCoins className="w-10 h-10 text-emerald-300/60" />
          </div>
        )
      )}

      {/* Filters & Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari nomor faktur atau nama..."
            className="flex-1"
          />
          {(tab === "piutang" || tab === "hutang") && (
            <div className="w-full sm:w-48">
              <SelectDropdown
                options={STATUS_FILTERS}
                value={statusFilter}
                onChange={(val) => setStatusFilter(val || "belum_lunas")}
                isSearchable={false}
              />
            </div>
          )}
        </div>

        {loading ? (
          <SkeletonLoader rows={5} />
        ) : items.length === 0 ? (
          <EmptyState icon={Wallet} title="Tidak ada data" description="Semua sudah beres atau belum ada catatan." />
        ) : (
          <div className="space-y-2.5">
            {tab === "piutang" &&
              items.map((row) => (
                <div key={row.id} className="p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-sm text-slate-800">{row.customer_name}</p>
                      {row.is_overdue === 1 && <Badge variant="danger">Terlambat</Badge>}
                      {row.status === "lunas" && <Badge variant="success">Lunas</Badge>}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {row.invoice_number} · Tgl {formatDate(row.sale_date)}
                      {row.due_date && ` · Tempo ${formatDate(row.due_date)}`}
                    </p>
                    {row.notes && <p className="text-[11px] text-slate-400 mt-0.5">{row.notes}</p>}
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-2">
                    <div className="text-left sm:text-right mr-2">
                      <p className="text-sm font-extrabold text-rose-600">
                        {formatRupiah(row.remaining_amount)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Total: {formatRupiah(row.total_amount)}
                      </p>
                    </div>
                    {row.status === "belum_lunas" && (
                      <button
                        type="button"
                        onClick={() => openPayModal(row, "piutang")}
                        className="px-3.5 py-2 rounded-xl bg-[#1B4332] text-white text-xs font-bold hover:bg-[#143326]"
                      >
                        Bayar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditDebt("piutang", row)}
                      className="p-2 rounded-lg text-slate-500 hover:text-[#1B4332] hover:bg-emerald-50"
                      title="Edit Piutang"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDebt("piutang", row)}
                      className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                      title="Hapus Piutang"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}

            {tab === "hutang" &&
              items.map((row) => (
                <div key={row.id} className="p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-sm text-slate-800">{row.supplier_name}</p>
                      <Badge variant={row.status === "lunas" ? "success" : "warning"}>
                        {row.status === "lunas" ? "Lunas" : "Belum Lunas"}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {row.purchase_number} · Tgl {formatDate(row.purchase_date)}
                      {row.due_date && ` · Tempo ${formatDate(row.due_date)}`}
                    </p>
                    {row.notes && <p className="text-[11px] text-slate-400 mt-0.5">{row.notes}</p>}
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-2">
                    <div className="text-left sm:text-right mr-2">
                      <p className="text-sm font-extrabold text-rose-600">
                        {formatRupiah(row.remaining_amount)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Total: {formatRupiah(row.total_amount)}
                      </p>
                    </div>
                    {row.status === "belum_lunas" && (
                      <button
                        type="button"
                        onClick={() => openPayModal(row, "hutang")}
                        className="px-3.5 py-2 rounded-xl bg-[#1B4332] text-white text-xs font-bold"
                      >
                        Bayar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditDebt("hutang", row)}
                      className="p-2 rounded-lg text-slate-500 hover:text-[#1B4332] hover:bg-emerald-50"
                      title="Edit Hutang"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDebt("hutang", row)}
                      className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                      title="Hapus Hutang"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}

            {tab === "pembayaran" &&
              items.map((row) => (
                <div key={row.id} className="p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-slate-800">{row.payment_number}</p>
                    <p className="text-[11px] text-slate-500">
                      {row.type === "piutang" ? "Pembayaran Piutang" : "Pembayaran Hutang"} ·{" "}
                      {formatDateTime(row.payment_date)} · {String(row.payment_method).toUpperCase()}
                    </p>
                    {row.notes && <p className="text-[11px] text-slate-400">{row.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-[#1B4332] mr-1">{formatRupiah(row.amount)}</p>
                    <button
                      type="button"
                      onClick={() => openEditPayment(row)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-[#1B4332] hover:bg-emerald-50"
                      title="Edit Pembayaran"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePayment(row)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="Hapus Pembayaran"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}

            {tab === "kas" &&
              items.map((row) => {
                const isIn = row.type === "in";
                return (
                  <div key={row.id} className="p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`p-2 rounded-xl shrink-0 ${
                          isIn ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"
                        }`}
                      >
                        {isIn ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 capitalize truncate">
                          {row.category.replace("_", " ")} — {row.description || row.transaction_number}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {row.payment_method} · {formatDateTime(row.transaction_date)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`text-sm font-bold mr-1 ${isIn ? "text-emerald-600" : "text-rose-600"}`}>
                        {isIn ? "+" : "-"}
                        {formatRupiah(row.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditCash(row)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#1B4332] hover:bg-emerald-50"
                        title="Edit Kas"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCash(row)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        title="Hapus Kas"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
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

      {/* Modal Tambah / Edit Piutang & Hutang */}
      <Modal
        isOpen={Boolean(debtModal)}
        onClose={() => setDebtModal(null)}
        title={`${debtModal?.editing ? "Edit" : "Tambah"} ${debtModal?.mode === "piutang" ? "Piutang" : "Hutang Supplier"}`}
        size="sm"
      >
        <form onSubmit={handleSaveDebt} className="space-y-4">
          <SelectDropdown
            label={debtModal?.mode === "piutang" ? "Pelanggan" : "Supplier"}
            options={debtModal?.mode === "piutang" ? customerOptions : supplierOptions}
            value={debtForm.contact_id}
            onChange={(val) => setDebtForm({ ...debtForm, contact_id: val })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DatePickerInput
              label="Tanggal"
              selected={debtForm.date}
              onChange={(date) => setDebtForm({ ...debtForm, date })}
            />
            <DatePickerInput
              label="Jatuh Tempo"
              selected={debtForm.due_date}
              onChange={(date) => setDebtForm({ ...debtForm, due_date: date })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Nominal (Rp) *
            </label>
            <input
              type="number"
              min="1"
              value={debtForm.total_amount}
              onChange={(e) => setDebtForm({ ...debtForm, total_amount: e.target.value })}
              required
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Catatan
            </label>
            <input
              type="text"
              value={debtForm.notes}
              onChange={(e) => setDebtForm({ ...debtForm, notes: e.target.value })}
              placeholder="Keterangan piutang / hutang..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDebtModal(null)}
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

      {/* Modal Bayar / Edit Pembayaran */}
      <Modal
        isOpen={Boolean(payModal)}
        onClose={() => {
          setPayModal(null);
          setEditingPayment(null);
        }}
        title={`${editingPayment ? "Edit Pembayaran" : "Bayar"} ${payModal?.payType === "piutang" ? "Piutang" : "Hutang"}`}
        subtitle={payModal?.invoice_number || payModal?.purchase_number}
        size="sm"
      >
        <form onSubmit={handlePaySubmit} className="space-y-4">
          <DatePickerInput
            label="Tanggal Pembayaran"
            selected={payForm.payment_date}
            onChange={(date) => setPayForm({ ...payForm, payment_date: date })}
            showTimeSelect
          />
          <SelectDropdown
            label="Metode Pembayaran"
            options={PAY_METHODS}
            value={payForm.payment_method}
            onChange={(val) => setPayForm({ ...payForm, payment_method: val || "cash" })}
            isSearchable={false}
          />
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Nominal Bayar (Rp) *
            </label>
            <input
              type="number"
              min="1"
              value={payForm.amount}
              onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
              required
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Catatan</label>
            <input
              type="text"
              value={payForm.notes}
              onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setPayModal(null);
                setEditingPayment(null);
              }}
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
              Simpan Pembayaran
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Catat / Edit Kas */}
      <Modal
        isOpen={cashModal}
        onClose={() => {
          setCashModal(false);
          setEditingCash(null);
        }}
        title={editingCash ? "Edit Transaksi Kas" : "Catat Transaksi Kas"}
        size="sm"
      >
        <form onSubmit={handleCashSubmit} className="space-y-4">
          {cashForm.category !== "saldo_awal" && (
            <SelectDropdown
              label="Kategori Kas"
              options={CASH_CATEGORIES}
              value={cashForm.category}
              onChange={(val) => setCashForm({ ...cashForm, category: val || "biaya" })}
              isSearchable={false}
            />
          )}
          <DatePickerInput
            label="Tanggal"
            selected={cashForm.transaction_date}
            onChange={(date) => setCashForm({ ...cashForm, transaction_date: date })}
            showTimeSelect
          />
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Nominal (Rp) *
            </label>
            <input
              type="number"
              min="1"
              value={cashForm.amount}
              onChange={(e) => setCashForm({ ...cashForm, amount: e.target.value })}
              required
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Keterangan
            </label>
            <input
              type="text"
              value={cashForm.description}
              onChange={(e) => setCashForm({ ...cashForm, description: e.target.value })}
              placeholder="Contoh: Biaya listrik toko"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setCashModal(false);
                setEditingCash(null);
              }}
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
