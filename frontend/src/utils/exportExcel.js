import * as XLSX from "xlsx";
import { formatDate } from "./format";

export function exportProfitReportToExcel({ period, refDate, summary, perProduct = [], sales = [] }) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Ringkasan
  const periodLabels = {
    all: "Semua Waktu",
    daily: `Harian (${formatDate(refDate)})`,
    weekly: `Mingguan (${formatDate(refDate)})`,
    monthly: `Bulanan (${formatDate(refDate, "MMM yyyy")})`,
  };

  const summaryRows = [
    { Keterangan: "Periode Laporan", Nilai: periodLabels[period] || period },
    { Keterangan: "Tanggal Export", Nilai: formatDate(new Date(), "dd MMM yyyy HH:mm") },
    { Keterangan: "Total Omset", Nilai: Number(summary?.revenue || 0) },
    { Keterangan: "Total HPP (FIFO)", Nilai: Number(summary?.hpp || 0) },
    { Keterangan: "Laba Kotor", Nilai: Number(summary?.gross_profit || 0) },
    { Keterangan: "Biaya Operasional", Nilai: Number(summary?.expenses || 0) },
    { Keterangan: "Laba Bersih", Nilai: Number(summary?.net_profit || 0) },
    { Keterangan: "Jumlah Faktur", Nilai: Number(summary?.invoice_count || 0) },
  ];
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary["!cols"] = [{ wch: 24 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Ringkasan");

  // Sheet 2: Laba Per Barang
  const productRows = perProduct.map((p, idx) => ({
    No: idx + 1,
    "Nama Barang": p.product_name,
    Satuan: p.unit,
    "Qty Terjual": Number(p.qty_sold || 0),
    "Jumlah Faktur": Number(p.invoice_count || 0),
    "Omset (Rp)": Number(p.revenue || 0),
    "Total HPP (Rp)": Number(p.total_hpp || 0),
    "Laba Kotor (Rp)": Number(p.gross_profit || 0),
  }));
  const wsProducts = XLSX.utils.json_to_sheet(
    productRows.length > 0 ? productRows : [{ Info: "Tidak ada data penjualan per barang" }]
  );
  wsProducts["!cols"] = [
    { wch: 5 },
    { wch: 30 },
    { wch: 10 },
    { wch: 12 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsProducts, "Laba Per Barang");

  // Sheet 3: Faktur Penjualan
  const salesRows = sales.map((s, idx) => ({
    No: idx + 1,
    "No. Faktur": s.invoice_number,
    Tanggal: formatDate(s.sale_date, "dd MMM yyyy HH:mm"),
    Pelanggan: s.customer_name || "Umum",
    Metode: String(s.payment_method || "").toUpperCase(),
    Status: s.status === "lunas" ? "Lunas" : "Belum Lunas",
    "Total (Rp)": Number(s.total_amount || 0),
    "HPP (Rp)": Number(s.total_hpp || 0),
    "Laba Kotor (Rp)": Number(s.total_amount || 0) - Number(s.total_hpp || 0),
  }));
  const wsSales = XLSX.utils.json_to_sheet(
    salesRows.length > 0 ? salesRows : [{ Info: "Tidak ada data faktur penjualan" }]
  );
  wsSales["!cols"] = [
    { wch: 5 },
    { wch: 22 },
    { wch: 18 },
    { wch: 22 },
    { wch: 12 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSales, "Faktur Penjualan");

  const fileDate = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Laporan-Laba-HPP-${period}-${fileDate}.xlsx`);
}
