import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";

export const formatRupiah = (amount) => {
  const num = Number(amount) || 0;
  const prefix = num < 0 ? "-Rp " : "Rp ";
  return prefix + Math.abs(Math.round(num)).toLocaleString("id-ID");
};

export const formatDate = (dateStr, pattern = "dd MMM yyyy") => {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "-";
  return format(d, pattern, { locale: idLocale });
};

export const formatDateTime = (dateStr) => {
  return formatDate(dateStr, "dd MMM yyyy HH:mm");
};

export const getAssetUrl = (path) => {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const base = import.meta.env.VITE_ASSET_URL || "https://api.kingcreativestudio.my.id/viper-pos";
  return `${base}${path}`;
};

export const buildWhatsAppReceiptUrl = (sale, storeName = "Vipers Kasir", phone = "") => {
  const lines = [
    `*${storeName}*`,
    `No: ${sale.invoice_number}`,
    `Tgl: ${formatDateTime(sale.sale_date)}`,
    `Pelanggan: ${sale.customer_name || "Umum"}`,
    "--------------------------------",
    ...(sale.items || []).map(
      (i) => `${i.product_name}\n${i.qty} x ${formatRupiah(i.unit_price)} = ${formatRupiah(i.subtotal)}`
    ),
    "--------------------------------",
    `*TOTAL: ${formatRupiah(sale.total_amount)}*`,
    `Metode: ${String(sale.payment_method || "cash").toUpperCase()}`,
    `Status: ${sale.status === "lunas" ? "LUNAS" : "BELUM LUNAS"}`,
    "",
    "Terima kasih atas kunjungan Anda!",
  ];
  const text = encodeURIComponent(lines.join("\n"));
  const cleanPhone = String(phone || "").replace(/[^0-9]/g, "");
  const waPhone = cleanPhone.startsWith("0") ? `62${cleanPhone.slice(1)}` : cleanPhone;
  return waPhone ? `https://wa.me/${waPhone}?text=${text}` : `https://wa.me/?text=${text}`;
};
