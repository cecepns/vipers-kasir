import { createContext, useContext, useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import { offlineDb } from "@/utils/offlineDb";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";

const OfflineSyncContext = createContext(null);

export function OfflineSyncProvider({ children }) {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [pendingSales, setPendingSales] = useState([]);
  const [syncing, setSyncing] = useState(false);

  const refreshPending = useCallback(async () => {
    try {
      const list = await offlineDb.getPendingOfflineSales();
      setPendingSales(list);
      setPendingCount(list.length);
    } catch {
      // ignore
    }
  }, []);

  const syncPendingSales = useCallback(async () => {
    if (!navigator.onLine) {
      toast.error("Masih offline. Tidak dapat sinkronisasi.");
      return;
    }
    const token = localStorage.getItem("vipers_token");
    if (!token) return;

    const list = await offlineDb.getPendingOfflineSales();
    if (list.length === 0) return;

    setSyncing(true);
    let synced = 0;
    let failed = 0;

    for (const sale of list) {
      try {
        await request.post(API_ENDPOINTS.SALES.CREATE, {
          sale_date: sale.sale_date,
          customer_id: sale.customer_id,
          payment_method: sale.payment_method,
          price_type: sale.price_type,
          paid_amount: sale.paid_amount,
          due_date: sale.due_date,
          notes: `Sync Offline (${sale.invoice_number})`,
          items: sale.items.map((i) => ({
            product_id: i.product_id,
            qty: i.qty,
            price_type: i.price_type,
            unit_price: i.unit_price,
          })),
        });
        await offlineDb.markOfflineSaleSynced(sale.local_id);
        synced++;
      } catch (err) {
        await offlineDb.markOfflineSaleError(sale.local_id, err.message);
        failed++;
      }
    }

    await refreshPending();
    setSyncing(false);

    if (synced > 0) {
      toast.success(`${synced} transaksi offline berhasil disinkronkan ke server!`);
    }
    if (failed > 0) {
      toast.error(`${failed} transaksi gagal disinkronkan.`);
    }
  }, [refreshPending]);

  useEffect(() => {
    refreshPending();

    const handleOnline = () => {
      setIsOnline(true);
      toast.success("Koneksi kembali online! Memeriksa transaksi offline...");
      syncPendingSales();
    };
    const handleOffline = () => {
      setIsOnline(false);
      toast("Mode Offline aktif — transaksi ditampung di SQLite lokal", { icon: "📡" });
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [refreshPending, syncPendingSales]);

  return (
    <OfflineSyncContext.Provider
      value={{
        isOnline,
        pendingCount,
        pendingSales,
        syncing,
        refreshPending,
        syncPendingSales,
      }}
    >
      {children}
    </OfflineSyncContext.Provider>
  );
}

export const useOfflineSync = () => useContext(OfflineSyncContext);
