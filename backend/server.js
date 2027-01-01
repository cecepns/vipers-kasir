require("dotenv").config();

const express = require("express");
const cors = require("cors");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const JWT_SECRET = process.env.JWT_SECRET || "vipers_kasir_dev_secret";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";
const UPLOAD_DIR = path.join(__dirname, process.env.UPLOAD_DIR || "uploads-vipers-kasir");

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Middleware
const corsOrigin = process.env.CORS_ORIGIN;
app.use(
  cors({
    origin: !corsOrigin || corsOrigin === "*" ? true : corsOrigin.split(",").map((s) => s.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use("/uploads", express.static(UPLOAD_DIR));

// MySQL Connection Pool
const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "vipers_kasir",
  waitForConnections: true,
  connectionLimit: 15,
  queueLimit: 0,
  timezone: "+07:00",
});

// Multer Upload Configuration
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [".jpg", ".jpeg", ".png", ".webp"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowed.includes(ext)) {
      return cb(new Error("Format file harus JPG, PNG, atau WEBP"));
    }
    cb(null, true);
  },
});

// ============================================================
// Helpers
// ============================================================

const sanitizeStr = (val) => (typeof val === "string" ? val.trim() : "");

const parsePagination = (query) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const rawLimit = parseInt(query.limit, 10) || 10;
  const limit = [10, 25, 50, 100].includes(rawLimit) ? rawLimit : Math.min(100, Math.max(1, rawLimit));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
};

const sendPaginated = (res, data, total, page, limit, extra = {}) => {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return res.json({
    success: true,
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
    ...extra,
  });
};

const formatDateOnly = (dateInput) => {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const formatDateTime = (dateInput) => {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 19).replace("T", " ");
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
};

const generateDocNumber = async (conn, prefix, table, column, dateStr) => {
  const yyyymmdd = (dateStr || formatDateOnly()).replace(/-/g, "").slice(0, 8);
  const likePattern = `${prefix}-${yyyymmdd}-%`;
  const [rows] = await conn.query(
    `SELECT ${column} AS code FROM ${table} WHERE ${column} LIKE ? ORDER BY id DESC LIMIT 1`,
    [likePattern]
  );
  let seq = 1;
  if (rows.length > 0 && rows[0].code) {
    const parts = rows[0].code.split("-");
    const lastSeq = parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(lastSeq)) seq = lastSeq + 1;
  }
  return `${prefix}-${yyyymmdd}-${String(seq).padStart(4, "0")}`;
};

const getProductTotalStock = async (conn, productId) => {
  const [rows] = await conn.query(
    `SELECT COALESCE(SUM(remaining_qty), 0) AS total FROM stock_batches WHERE product_id = ?`,
    [productId]
  );
  return Number(rows[0]?.total || 0);
};

// FIFO Stock Deduction
const consumeFifoStock = async (conn, productId, qtyNeeded, referenceCode, movementDate, userId, type = "sale", notes = null) => {
  let remainingToDeduct = Number(qtyNeeded);
  const [batches] = await conn.query(
    `SELECT id, remaining_qty, buy_price FROM stock_batches
     WHERE product_id = ? AND remaining_qty > 0
     ORDER BY entry_date ASC, id ASC FOR UPDATE`,
    [productId]
  );

  const totalAvailable = batches.reduce((acc, b) => acc + Number(b.remaining_qty), 0);
  if (totalAvailable < remainingToDeduct) {
    const [prodRows] = await conn.query(`SELECT name FROM products WHERE id = ?`, [productId]);
    const prodName = prodRows[0]?.name || `ID ${productId}`;
    const err = new Error(`Stok "${prodName}" tidak mencukupi (tersedia: ${totalAvailable}, diminta: ${remainingToDeduct})`);
    err.statusCode = 400;
    throw err;
  }

  let totalHpp = 0;
  for (const batch of batches) {
    if (remainingToDeduct <= 0) break;
    const deduct = Math.min(Number(batch.remaining_qty), remainingToDeduct);
    await conn.query(`UPDATE stock_batches SET remaining_qty = remaining_qty - ? WHERE id = ?`, [deduct, batch.id]);
    totalHpp += deduct * Number(batch.buy_price);
    remainingToDeduct -= deduct;

    const currentBalance = await getProductTotalStock(conn, productId);
    await conn.query(
      `INSERT INTO stock_movements (product_id, batch_id, type, reference_code, qty_change, balance_after, movement_date, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [productId, batch.id, type, referenceCode, -deduct, currentBalance, movementDate, notes, userId]
    );
  }

  const hppPerUnit = qtyNeeded > 0 ? totalHpp / qtyNeeded : 0;
  return { totalHpp, hppPerUnit };
};

// Restore stock when editing or deleting an invoice
const restoreStockToLatestBatch = async (conn, productId, qtyToRestore, referenceCode, movementDate, userId, type = "sale_cancel", notes = null) => {
  const [batches] = await conn.query(
    `SELECT id FROM stock_batches WHERE product_id = ? ORDER BY entry_date DESC, id DESC LIMIT 1`,
    [productId]
  );
  let batchId = batches[0]?.id;
  if (!batchId) {
    const [prod] = await conn.query(`SELECT buy_price FROM products WHERE id = ?`, [productId]);
    const buyPrice = prod[0]?.buy_price || 0;
    const [res] = await conn.query(
      `INSERT INTO stock_batches (product_id, batch_code, entry_date, initial_qty, remaining_qty, buy_price, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [productId, `BATCH-RET-${Date.now()}`, formatDateOnly(movementDate), qtyToRestore, qtyToRestore, buyPrice, "Pengembalian stok"]
    );
    batchId = res.insertId;
  } else {
    await conn.query(`UPDATE stock_batches SET remaining_qty = remaining_qty + ? WHERE id = ?`, [qtyToRestore, batchId]);
  }

  const currentBalance = await getProductTotalStock(conn, productId);
  await conn.query(
    `INSERT INTO stock_movements (product_id, batch_id, type, reference_code, qty_change, balance_after, movement_date, notes, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [productId, batchId, type, referenceCode, qtyToRestore, currentBalance, movementDate, notes, userId]
  );
};

// Auth Middleware
const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) {
    return res.status(401).json({ success: false, message: "Sesi berakhir, silakan login kembali" });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (_err) {
    return res.status(401).json({ success: false, message: "Token tidak valid atau kadaluarsa" });
  }
};

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ success: false, message: "Anda tidak memiliki izin untuk aksi ini" });
  }
  next();
};

// ============================================================
// Health Check
// ============================================================
app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ success: true, message: "Vipers Kasir API is running", database: "connected" });
  } catch (err) {
    res.status(500).json({ success: false, message: "Database connection failed", error: err.message });
  }
});

// ============================================================
// Auth Routes
// ============================================================
app.post("/api/auth/login", async (req, res, next) => {
  try {
    const identifier = sanitizeStr(req.body.username || req.body.email);
    const password = req.body.password || "";
    const pin = req.body.pin || "";

    if (!identifier || (!password && !pin)) {
      return res.status(400).json({ success: false, message: "Username dan password/PIN wajib diisi" });
    }

    const [rows] = await pool.query(
      `SELECT id, name, username, email, password_hash, pin_hash, role, is_active
       FROM users WHERE (username = ? OR email = ?) LIMIT 1`,
      [identifier, identifier]
    );

    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: "Akun tidak ditemukan" });
    }

    const user = rows[0];
    if (!user.is_active) {
      return res.status(403).json({ success: false, message: "Akun dinonaktifkan" });
    }

    let valid = false;
    if (password) {
      valid = await bcrypt.compare(password, user.password_hash);
    } else if (pin && user.pin_hash) {
      valid = await bcrypt.compare(pin, user.pin_hash);
    }

    if (!valid) {
      return res.status(401).json({ success: false, message: "Password atau PIN salah" });
    }

    const payload = { id: user.id, name: user.name, username: user.username, role: user.role };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

    res.json({
      success: true,
      message: "Login berhasil",
      data: {
        token,
        user: { id: user.id, name: user.name, username: user.username, email: user.email, role: user.role },
      },
    });
  } catch (err) {
    next(err);
  }
});

app.post("/api/auth/register", async (req, res, next) => {
  try {
    const name = sanitizeStr(req.body.name);
    const username = sanitizeStr(req.body.username);
    const email = sanitizeStr(req.body.email) || null;
    const password = req.body.password || "";

    if (!name || !username || password.length < 6) {
      return res.status(400).json({ success: false, message: "Nama, username, dan password minimal 6 karakter wajib diisi" });
    }

    const [exists] = await pool.query(`SELECT id FROM users WHERE username = ?`, [username]);
    if (exists.length > 0) {
      return res.status(409).json({ success: false, message: "Username sudah digunakan" });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const pinHash = await bcrypt.hash("123456", 10);
    const [result] = await pool.query(
      `INSERT INTO users (name, username, email, password_hash, pin_hash, role) VALUES (?, ?, ?, ?, ?, 'kasir')`,
      [name, username, email, passwordHash, pinHash]
    );

    const payload = { id: result.insertId, name, username, role: "kasir" };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

    res.status(201).json({
      success: true,
      message: "Registrasi berhasil",
      data: { token, user: payload },
    });
  } catch (err) {
    next(err);
  }
});

app.get("/api/auth/profile", authMiddleware, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, username, email, role, is_active, created_at FROM users WHERE id = ?`,
      [req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ success: false, message: "User tidak ditemukan" });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

app.put("/api/auth/pin", authMiddleware, async (req, res, next) => {
  try {
    const { currentPin, newPin } = req.body;
    if (!newPin || String(newPin).length < 4) {
      return res.status(400).json({ success: false, message: "PIN baru minimal 4 digit" });
    }
    const [rows] = await pool.query(`SELECT pin_hash FROM users WHERE id = ?`, [req.user.id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: "User tidak ditemukan" });

    if (rows[0].pin_hash && currentPin) {
      const ok = await bcrypt.compare(String(currentPin), rows[0].pin_hash);
      if (!ok) return res.status(400).json({ success: false, message: "PIN lama tidak sesuai" });
    }

    const newHash = await bcrypt.hash(String(newPin), 10);
    await pool.query(`UPDATE users SET pin_hash = ? WHERE id = ?`, [newHash, req.user.id]);
    res.json({ success: true, message: "PIN berhasil diperbarui" });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Dashboard & Store Settings
// ============================================================
app.get("/api/dashboard", authMiddleware, async (_req, res, next) => {
  try {
    const [[settings]] = await pool.query(`SELECT * FROM store_settings LIMIT 1`);
    const [[todayStats]] = await pool.query(
      `SELECT
         COALESCE(SUM(total_amount), 0) AS today_revenue,
         COALESCE(SUM(total_amount - total_hpp), 0) AS today_gross_profit,
         COUNT(*) AS today_transactions
       FROM sales
       WHERE deleted_at IS NULL AND DATE(sale_date) = CURDATE()`
    );

    const [[todayExpenses]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM cash_transactions
       WHERE deleted_at IS NULL AND type = 'out' AND category = 'biaya' AND DATE(transaction_date) = CURDATE()`
    );

    const [[monthStats]] = await pool.query(
      `SELECT
         COALESCE(SUM(total_amount), 0) AS month_revenue,
         COALESCE(SUM(total_hpp), 0) AS month_hpp,
         COALESCE(SUM(total_amount - total_hpp), 0) AS month_gross_profit
       FROM sales
       WHERE deleted_at IS NULL AND YEAR(sale_date) = YEAR(CURDATE()) AND MONTH(sale_date) = MONTH(CURDATE())`
    );

    const [[monthExpenses]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM cash_transactions
       WHERE deleted_at IS NULL AND type = 'out' AND category = 'biaya'
         AND YEAR(transaction_date) = YEAR(CURDATE()) AND MONTH(transaction_date) = MONTH(CURDATE())`
    );

    const [[piutangStats]] = await pool.query(
      `SELECT
         COALESCE(SUM(total_amount - paid_amount), 0) AS total_piutang,
         COALESCE(SUM(CASE WHEN due_date IS NOT NULL AND due_date < CURDATE() THEN (total_amount - paid_amount) ELSE 0 END), 0) AS overdue_piutang
       FROM sales
       WHERE deleted_at IS NULL AND status = 'belum_lunas'`
    );

    const [[hutangStats]] = await pool.query(
      `SELECT COALESCE(SUM(total_amount - paid_amount), 0) AS total_hutang
       FROM purchases
       WHERE deleted_at IS NULL AND status = 'belum_lunas'`
    );

    const [[cashStats]] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'in' THEN amount ELSE 0 END), 0) AS cash_in,
         COALESCE(SUM(CASE WHEN type = 'out' THEN amount ELSE 0 END), 0) AS cash_out
       FROM cash_transactions
       WHERE deleted_at IS NULL`
    );

    const [[stockValue]] = await pool.query(
      `SELECT COALESCE(SUM(sb.remaining_qty * sb.buy_price), 0) AS total_stock_value
       FROM stock_batches sb
       JOIN products p ON p.id = sb.product_id
       WHERE p.deleted_at IS NULL`
    );

    // 7-day sales
    const [sales7Days] = await pool.query(
      `SELECT DATE(sale_date) AS date, COALESCE(SUM(total_amount), 0) AS revenue, COUNT(*) AS count
       FROM sales
       WHERE deleted_at IS NULL AND sale_date >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
       GROUP BY DATE(sale_date)
       ORDER BY date ASC`
    );

    // 12-month trend
    const [trend12Months] = await pool.query(
      `SELECT
         DATE_FORMAT(sale_date, '%Y-%m') AS ym,
         MONTH(sale_date) AS month_num,
         COALESCE(SUM(total_amount), 0) AS revenue,
         COALESCE(SUM(total_amount - total_hpp), 0) AS gross_profit
       FROM sales
       WHERE deleted_at IS NULL AND YEAR(sale_date) = YEAR(CURDATE())
       GROUP BY DATE_FORMAT(sale_date, '%Y-%m'), MONTH(sale_date)
       ORDER BY ym ASC`
    );

    // Top products 30 days
    const [topProducts] = await pool.query(
      `SELECT si.product_id, si.product_name, si.unit, SUM(si.qty) AS total_qty, SUM(si.subtotal) AS total_revenue
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE s.deleted_at IS NULL AND s.sale_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
       GROUP BY si.product_id, si.product_name, si.unit
       ORDER BY total_qty DESC
       LIMIT 5`
    );

    // Low stock products
    const [lowStock] = await pool.query(
      `SELECT p.id, p.name, p.sku, p.unit, p.min_stock, COALESCE(SUM(sb.remaining_qty), 0) AS stock
       FROM products p
       LEFT JOIN stock_batches sb ON sb.product_id = p.id
       WHERE p.deleted_at IS NULL AND p.is_active = 1
       GROUP BY p.id
       HAVING stock <= p.min_stock
       ORDER BY stock ASC
       LIMIT 6`
    );

    // Customer receivables summary
    const [customerReceivables] = await pool.query(
      `SELECT
         COALESCE(c.id, 0) AS customer_id,
         COALESCE(c.name, 'Umum') AS customer_name,
         SUM(s.total_amount - s.paid_amount) AS total_unpaid,
         COUNT(*) AS invoice_count,
         SUM(CASE WHEN s.due_date IS NOT NULL AND s.due_date < CURDATE() THEN 1 ELSE 0 END) AS overdue_count
       FROM sales s
       LEFT JOIN customers c ON c.id = s.customer_id
       WHERE s.deleted_at IS NULL AND s.status = 'belum_lunas'
       GROUP BY COALESCE(c.id, 0), COALESCE(c.name, 'Umum')
       ORDER BY total_unpaid DESC
       LIMIT 5`
    );

    const todayNetProfit = Number(todayStats.today_gross_profit) - Number(todayExpenses.total);
    const monthNetProfit = Number(monthStats.month_gross_profit) - Number(monthExpenses.total);
    const cashBalance = Number(cashStats.cash_in) - Number(cashStats.cash_out);

    res.json({
      success: true,
      data: {
        settings: settings || { store_name: "Vipers Kasir", monthly_revenue_target: 0 },
        today: {
          net_profit: todayNetProfit,
          revenue: Number(todayStats.today_revenue),
          transactions: Number(todayStats.today_transactions),
        },
        month: {
          revenue: Number(monthStats.month_revenue),
          hpp: Number(monthStats.month_hpp),
          gross_profit: Number(monthStats.month_gross_profit),
          expenses: Number(monthExpenses.total),
          net_profit: monthNetProfit,
        },
        finance: {
          piutang: Number(piutangStats.total_piutang),
          overdue_piutang: Number(piutangStats.overdue_piutang),
          hutang: Number(hutangStats.total_hutang),
          cash_balance: cashBalance,
          stock_value: Number(stockValue.total_stock_value),
        },
        sales_7_days: sales7Days,
        trend_12_months: trend12Months,
        top_products: topProducts,
        low_stock: lowStock,
        customer_receivables: customerReceivables,
      },
    });
  } catch (err) {
    next(err);
  }
});

app.get("/api/settings", authMiddleware, async (_req, res, next) => {
  try {
    const [[settings]] = await pool.query(`SELECT * FROM store_settings LIMIT 1`);
    res.json({ success: true, data: settings || {} });
  } catch (err) {
    next(err);
  }
});

app.put("/api/settings", authMiddleware, async (req, res, next) => {
  try {
    const { store_name, store_address, store_phone, monthly_revenue_target } = req.body;
    const [[existing]] = await pool.query(`SELECT id FROM store_settings LIMIT 1`);
    if (!existing) {
      await pool.query(
        `INSERT INTO store_settings (store_name, store_address, store_phone, monthly_revenue_target) VALUES (?, ?, ?, ?)`,
        [sanitizeStr(store_name) || "Vipers Kasir", sanitizeStr(store_address), sanitizeStr(store_phone), Number(monthly_revenue_target) || 0]
      );
    } else {
      await pool.query(
        `UPDATE store_settings SET
           store_name = COALESCE(?, store_name),
           store_address = COALESCE(?, store_address),
           store_phone = COALESCE(?, store_phone),
           monthly_revenue_target = COALESCE(?, monthly_revenue_target)
         WHERE id = ?`,
        [
          store_name !== undefined ? sanitizeStr(store_name) : null,
          store_address !== undefined ? sanitizeStr(store_address) : null,
          store_phone !== undefined ? sanitizeStr(store_phone) : null,
          monthly_revenue_target !== undefined ? Number(monthly_revenue_target) : null,
          existing.id,
        ]
      );
    }
    const [[updated]] = await pool.query(`SELECT * FROM store_settings LIMIT 1`);
    res.json({ success: true, message: "Pengaturan berhasil disimpan", data: updated });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Categories
// ============================================================
app.get("/api/categories", authMiddleware, async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = sanitizeStr(req.query.search);
    const where = search ? `WHERE name LIKE ?` : "";
    const params = search ? [`%${search}%`] : [];

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM categories ${where}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM categories ${where} ORDER BY name ASC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, total, page, limit);
  } catch (err) {
    next(err);
  }
});

app.post("/api/categories", authMiddleware, async (req, res, next) => {
  try {
    const name = sanitizeStr(req.body.name);
    if (!name) return res.status(400).json({ success: false, message: "Nama kategori wajib diisi" });
    const [exists] = await pool.query(`SELECT id FROM categories WHERE name = ?`, [name]);
    if (exists.length > 0) return res.json({ success: true, data: { id: exists[0].id, name } });
    const [result] = await pool.query(`INSERT INTO categories (name) VALUES (?)`, [name]);
    res.status(201).json({ success: true, message: "Kategori ditambahkan", data: { id: result.insertId, name } });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Products & FIFO Stock Batches
// ============================================================
app.get("/api/products", authMiddleware, async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = sanitizeStr(req.query.search);
    const categoryId = req.query.category_id ? Number(req.query.category_id) : null;
    const activeOnly = req.query.is_active !== undefined ? req.query.is_active : null;
    const sortBy = ["name", "sell_price", "created_at", "stock"].includes(req.query.sort) ? req.query.sort : "name";
    const order = req.query.order === "desc" ? "DESC" : "ASC";

    const conditions = ["p.deleted_at IS NULL"];
    const params = [];

    if (search) {
      conditions.push("(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)");
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (categoryId) {
      conditions.push("p.category_id = ?");
      params.push(categoryId);
    }
    if (activeOnly !== null && activeOnly !== "") {
      conditions.push("p.is_active = ?");
      params.push(Number(activeOnly));
    }

    const whereClause = `WHERE ${conditions.join(" AND ")}`;

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM products p ${whereClause}`, params);

    const sortExpr = sortBy === "stock" ? "stock" : `p.${sortBy}`;
    const [rows] = await pool.query(
      `SELECT
         p.*,
         c.name AS category_name,
         COALESCE(SUM(sb.remaining_qty), 0) AS stock,
         COALESCE(SUM(sb.remaining_qty * sb.buy_price), 0) AS stock_value
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN stock_batches sb ON sb.product_id = p.id
       ${whereClause}
       GROUP BY p.id
       ORDER BY ${sortExpr} ${order}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    sendPaginated(res, rows, total, page, limit);
  } catch (err) {
    next(err);
  }
});

app.get("/api/products/:id", authMiddleware, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.*, c.name AS category_name, COALESCE(SUM(sb.remaining_qty), 0) AS stock
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN stock_batches sb ON sb.product_id = p.id
       WHERE p.id = ? AND p.deleted_at IS NULL
       GROUP BY p.id`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ success: false, message: "Barang tidak ditemukan" });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

app.post("/api/products", authMiddleware, upload.single("photo"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const name = sanitizeStr(req.body.name);
    if (!name) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Nama barang wajib diisi" });
    }

    let sku = sanitizeStr(req.body.sku);
    if (!sku) {
      const [[{ maxId }]] = await conn.query(`SELECT COALESCE(MAX(id), 0) + 1 AS maxId FROM products`);
      sku = `BRG${String(maxId).padStart(5, "0")}`;
    }

    const barcode = sanitizeStr(req.body.barcode) || null;
    const categoryId = req.body.category_id ? Number(req.body.category_id) : null;
    const unit = sanitizeStr(req.body.unit) || "PCS";
    const minStock = Number(req.body.min_stock) || 0;
    const buyPrice = Number(req.body.buy_price) || 0;
    const sellPrice = Number(req.body.sell_price) || 0;
    const wholesalePrice = Number(req.body.wholesale_price) || 0;
    const initialStock = Math.max(0, Number(req.body.initial_stock) || 0);
    const entryDate = formatDateOnly(req.body.entry_date);
    const isActive = req.body.is_active !== undefined ? Number(req.body.is_active) : 1;
    const photoUrl = req.file ? `/uploads/${req.file.filename}` : null;

    const [result] = await conn.query(
      `INSERT INTO products (sku, barcode, name, category_id, unit, min_stock, buy_price, sell_price, wholesale_price, photo_url, entry_date, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [sku, barcode, name, categoryId, unit, minStock, buyPrice, sellPrice, wholesalePrice, photoUrl, entryDate, isActive]
    );
    const productId = result.insertId;

    if (initialStock > 0) {
      const batchCode = `BATCH-AWAL-${String(productId).padStart(4, "0")}`;
      const [bRes] = await conn.query(
        `INSERT INTO stock_batches (product_id, batch_code, entry_date, initial_qty, remaining_qty, buy_price, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [productId, batchCode, entryDate, initialStock, initialStock, buyPrice, "Stok Awal"]
      );
      await conn.query(
        `INSERT INTO stock_movements (product_id, batch_id, type, reference_code, qty_change, balance_after, movement_date, notes, created_by)
         VALUES (?, ?, 'in', ?, ?, ?, ?, 'Stok Awal', ?)`,
        [productId, bRes.insertId, batchCode, initialStock, initialStock, `${entryDate} 00:00:00`, req.user.id]
      );
    }

    await conn.commit();
    res.status(201).json({ success: true, message: "Barang berhasil ditambahkan", data: { id: productId, sku } });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.put("/api/products/:id", authMiddleware, upload.single("photo"), async (req, res, next) => {
  try {
    const productId = req.params.id;
    const [existing] = await pool.query(`SELECT * FROM products WHERE id = ? AND deleted_at IS NULL`, [productId]);
    if (existing.length === 0) return res.status(404).json({ success: false, message: "Barang tidak ditemukan" });

    const cur = existing[0];
    const photoUrl = req.file ? `/uploads/${req.file.filename}` : cur.photo_url;

    await pool.query(
      `UPDATE products SET
         sku = ?,
         barcode = ?,
         name = ?,
         category_id = ?,
         unit = ?,
         min_stock = ?,
         buy_price = ?,
         sell_price = ?,
         wholesale_price = ?,
         photo_url = ?,
         entry_date = ?,
         is_active = ?
       WHERE id = ?`,
      [
        sanitizeStr(req.body.sku) || cur.sku,
        req.body.barcode !== undefined ? sanitizeStr(req.body.barcode) || null : cur.barcode,
        sanitizeStr(req.body.name) || cur.name,
        req.body.category_id !== undefined ? (req.body.category_id ? Number(req.body.category_id) : null) : cur.category_id,
        sanitizeStr(req.body.unit) || cur.unit,
        req.body.min_stock !== undefined ? Number(req.body.min_stock) : cur.min_stock,
        req.body.buy_price !== undefined ? Number(req.body.buy_price) : cur.buy_price,
        req.body.sell_price !== undefined ? Number(req.body.sell_price) : cur.sell_price,
        req.body.wholesale_price !== undefined ? Number(req.body.wholesale_price) : cur.wholesale_price,
        photoUrl,
        req.body.entry_date ? formatDateOnly(req.body.entry_date) : formatDateOnly(cur.entry_date),
        req.body.is_active !== undefined ? Number(req.body.is_active) : cur.is_active,
        productId,
      ]
    );

    res.json({ success: true, message: "Barang berhasil diperbarui" });
  } catch (err) {
    next(err);
  }
});

app.delete("/api/products/:id", authMiddleware, async (req, res, next) => {
  try {
    await pool.query(`UPDATE products SET deleted_at = NOW() WHERE id = ?`, [req.params.id]);
    res.json({ success: true, message: "Barang dipindahkan ke Tong Sampah" });
  } catch (err) {
    next(err);
  }
});

app.get("/api/products/:id/batches", authMiddleware, async (req, res, next) => {
  try {
    const productId = req.params.id;
    const includeEmpty = req.query.include_empty === "true";
    const [batches] = await pool.query(
      `SELECT * FROM stock_batches
       WHERE product_id = ? ${includeEmpty ? "" : "AND remaining_qty > 0"}
       ORDER BY entry_date ASC, id ASC`,
      [productId]
    );
    const [movements] = await pool.query(
      `SELECT sm.*, sb.batch_code
       FROM stock_movements sm
       LEFT JOIN stock_batches sb ON sb.id = sm.batch_id
       WHERE sm.product_id = ?
       ORDER BY sm.movement_date DESC, sm.id DESC
       LIMIT 100`,
      [productId]
    );
    const [[batchStats]] = await pool.query(
      `SELECT
         COALESCE(SUM(remaining_qty), 0) AS total_stock,
         SUM(CASE WHEN remaining_qty > 0 THEN 1 ELSE 0 END) AS active_batches,
         COALESCE(SUM(remaining_qty * buy_price), 0) AS total_value
       FROM stock_batches WHERE product_id = ?`,
      [productId]
    );
    const [[outStats]] = await pool.query(
      `SELECT COALESCE(ABS(SUM(CASE WHEN qty_change < 0 THEN qty_change ELSE 0 END)), 0) AS total_out_qty
       FROM stock_movements WHERE product_id = ?`,
      [productId]
    );

    const totalStock = Number(batchStats?.total_stock || 0);
    const totalValue = Number(batchStats?.total_value || 0);
    res.json({
      success: true,
      data: {
        batches,
        movements,
        summary: {
          total_stock: totalStock,
          active_batches: Number(batchStats?.active_batches || 0),
          total_value: totalValue,
          avg_hpp: totalStock > 0 ? totalValue / totalStock : 0,
          total_out_qty: Number(outStats?.total_out_qty || 0),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

app.post("/api/products/:id/stock-in", authMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const productId = req.params.id;
    const qty = Number(req.body.qty);
    const buyPrice = Number(req.body.buy_price) || 0;
    const entryDate = formatDateOnly(req.body.entry_date);
    const notes = sanitizeStr(req.body.notes) || "Stok Masuk Manual";

    if (!qty || qty <= 0) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Jumlah stok masuk harus lebih dari 0" });
    }

    const batchCode = `BATCH-${entryDate.replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;
    const [bRes] = await conn.query(
      `INSERT INTO stock_batches (product_id, batch_code, entry_date, initial_qty, remaining_qty, buy_price, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [productId, batchCode, entryDate, qty, qty, buyPrice, notes]
    );

    if (buyPrice > 0) {
      await conn.query(`UPDATE products SET buy_price = ? WHERE id = ?`, [buyPrice, productId]);
    }

    const balanceAfter = await getProductTotalStock(conn, productId);
    await conn.query(
      `INSERT INTO stock_movements (product_id, batch_id, type, reference_code, qty_change, balance_after, movement_date, notes, created_by)
       VALUES (?, ?, 'in', ?, ?, ?, ?, ?, ?)`,
      [productId, bRes.insertId, batchCode, qty, balanceAfter, formatDateTime(req.body.entry_date), notes, req.user.id]
    );

    await conn.commit();
    res.status(201).json({ success: true, message: "Stok masuk berhasil dicatat" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.post("/api/products/:id/stock-out", authMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const productId = req.params.id;
    const qty = Number(req.body.qty);
    const movementDate = formatDateTime(req.body.movement_date);
    const notes = sanitizeStr(req.body.notes) || "Pengurangan Stok Manual";

    if (!qty || qty <= 0) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Jumlah pengurangan harus lebih dari 0" });
    }

    await consumeFifoStock(conn, productId, qty, `ADJ-${Date.now()}`, movementDate, req.user.id, "out", notes);
    await conn.commit();
    res.json({ success: true, message: "Stok berhasil dikurangi" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.put("/api/stock-movements/:id", authMiddleware, async (req, res, next) => {
  try {
    const movementDate = formatDateTime(req.body.movement_date);
    const notes = sanitizeStr(req.body.notes);
    await pool.query(
      `UPDATE stock_movements SET movement_date = ?, notes = COALESCE(?, notes) WHERE id = ?`,
      [movementDate, notes || null, req.params.id]
    );
    res.json({ success: true, message: "Riwayat stok diperbarui" });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Customers, Suppliers & Users
// ============================================================
const createCrudRoutes = (tableName, entityLabel, searchCols) => {
  app.get(`/api/${tableName}`, authMiddleware, async (req, res, next) => {
    try {
      const { page, limit, offset } = parsePagination(req.query);
      const search = sanitizeStr(req.query.search);
      const sort = ["name", "created_at"].includes(req.query.sort) ? req.query.sort : "name";
      const order = req.query.order === "desc" ? "DESC" : "ASC";

      const conditions = ["deleted_at IS NULL"];
      const params = [];
      if (search) {
        conditions.push(`(${searchCols.map((c) => `${c} LIKE ?`).join(" OR ")})`);
        searchCols.forEach(() => params.push(`%${search}%`));
      }
      const where = `WHERE ${conditions.join(" AND ")}`;

      const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM ${tableName} ${where}`, params);
      const [rows] = await pool.query(
        `SELECT * FROM ${tableName} ${where} ORDER BY ${sort} ${order} LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );
      sendPaginated(res, rows, total, page, limit);
    } catch (err) {
      next(err);
    }
  });

  app.post(`/api/${tableName}`, authMiddleware, async (req, res, next) => {
    try {
      const name = sanitizeStr(req.body.name);
      if (!name) return res.status(400).json({ success: false, message: `Nama ${entityLabel} wajib diisi` });
      const [result] = await pool.query(
        `INSERT INTO ${tableName} (name, phone, address, notes) VALUES (?, ?, ?, ?)`,
        [name, sanitizeStr(req.body.phone) || null, sanitizeStr(req.body.address) || null, sanitizeStr(req.body.notes) || null]
      );
      res.status(201).json({ success: true, message: `${entityLabel} berhasil ditambahkan`, data: { id: result.insertId, name } });
    } catch (err) {
      next(err);
    }
  });

  app.put(`/api/${tableName}/:id`, authMiddleware, async (req, res, next) => {
    try {
      const name = sanitizeStr(req.body.name);
      if (!name) return res.status(400).json({ success: false, message: `Nama ${entityLabel} wajib diisi` });
      await pool.query(
        `UPDATE ${tableName} SET name = ?, phone = ?, address = ?, notes = ? WHERE id = ?`,
        [name, sanitizeStr(req.body.phone) || null, sanitizeStr(req.body.address) || null, sanitizeStr(req.body.notes) || null, req.params.id]
      );
      res.json({ success: true, message: `${entityLabel} berhasil diperbarui` });
    } catch (err) {
      next(err);
    }
  });

  app.delete(`/api/${tableName}/:id`, authMiddleware, async (req, res, next) => {
    try {
      await pool.query(`UPDATE ${tableName} SET deleted_at = NOW() WHERE id = ?`, [req.params.id]);
      res.json({ success: true, message: `${entityLabel} berhasil dihapus` });
    } catch (err) {
      next(err);
    }
  });
};

createCrudRoutes("customers", "Pelanggan", ["name", "phone", "address"]);
createCrudRoutes("suppliers", "Supplier", ["name", "phone", "address"]);

// Users management
app.get("/api/users", authMiddleware, async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = sanitizeStr(req.query.search);
    const where = search ? `WHERE name LIKE ? OR username LIKE ? OR email LIKE ?` : "";
    const params = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : [];
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM users ${where}`, params);
    const [rows] = await pool.query(
      `SELECT id, name, username, email, role, is_active, created_at FROM users ${where} ORDER BY id ASC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, total, page, limit);
  } catch (err) {
    next(err);
  }
});

app.post("/api/users", authMiddleware, requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const name = sanitizeStr(req.body.name);
    const username = sanitizeStr(req.body.username);
    const email = sanitizeStr(req.body.email) || null;
    const role = ["owner", "admin", "kasir"].includes(req.body.role) ? req.body.role : "kasir";
    const password = req.body.password || "password123";
    const pin = req.body.pin || "123456";

    if (!name || !username) return res.status(400).json({ success: false, message: "Nama dan username wajib diisi" });

    const passwordHash = await bcrypt.hash(password, 10);
    const pinHash = await bcrypt.hash(String(pin), 10);

    const [result] = await pool.query(
      `INSERT INTO users (name, username, email, password_hash, pin_hash, role) VALUES (?, ?, ?, ?, ?, ?)`,
      [name, username, email, passwordHash, pinHash, role]
    );
    res.status(201).json({ success: true, message: "Pengguna berhasil ditambahkan", data: { id: result.insertId } });
  } catch (err) {
    next(err);
  }
});

app.put("/api/users/:id", authMiddleware, requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const { name, email, role, is_active, password, pin } = req.body;
    const updates = [];
    const params = [];
    if (name) { updates.push("name = ?"); params.push(sanitizeStr(name)); }
    if (email !== undefined) { updates.push("email = ?"); params.push(sanitizeStr(email) || null); }
    if (role && ["owner", "admin", "kasir"].includes(role)) { updates.push("role = ?"); params.push(role); }
    if (is_active !== undefined) { updates.push("is_active = ?"); params.push(Number(is_active)); }
    if (password && password.length >= 6) {
      updates.push("password_hash = ?");
      params.push(await bcrypt.hash(password, 10));
    }
    if (pin && String(pin).length >= 4) {
      updates.push("pin_hash = ?");
      params.push(await bcrypt.hash(String(pin), 10));
    }
    if (updates.length === 0) return res.status(400).json({ success: false, message: "Tidak ada data yang diubah" });

    params.push(req.params.id);
    await pool.query(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, params);
    res.json({ success: true, message: "Pengguna berhasil diperbarui" });
  } catch (err) {
    next(err);
  }
});

app.delete("/api/users/:id", authMiddleware, requireRole("owner"), async (req, res, next) => {
  try {
    if (Number(req.params.id) === req.user.id) {
      return res.status(400).json({ success: false, message: "Tidak bisa menghapus akun sendiri" });
    }
    await pool.query(`DELETE FROM users WHERE id = ?`, [req.params.id]);
    res.json({ success: true, message: "Pengguna dihapus" });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Sales (POS, Invoices, Edit Faktur)
// ============================================================
app.get("/api/sales", authMiddleware, async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = sanitizeStr(req.query.search);
    const status = sanitizeStr(req.query.status);
    const paymentMethod = sanitizeStr(req.query.payment_method);
    const startDate = sanitizeStr(req.query.start_date);
    const endDate = sanitizeStr(req.query.end_date);

    const conditions = ["s.deleted_at IS NULL"];
    const params = [];

    if (search) {
      conditions.push("(s.invoice_number LIKE ? OR COALESCE(c.name, 'Umum') LIKE ?)");
      params.push(`%${search}%`, `%${search}%`);
    }
    if (status) {
      conditions.push("s.status = ?");
      params.push(status);
    }
    if (paymentMethod) {
      conditions.push("s.payment_method = ?");
      params.push(paymentMethod);
    }
    if (startDate) {
      conditions.push("DATE(s.sale_date) >= ?");
      params.push(startDate);
    }
    if (endDate) {
      conditions.push("DATE(s.sale_date) <= ?");
      params.push(endDate);
    }

    const where = `WHERE ${conditions.join(" AND ")}`;
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM sales s LEFT JOIN customers c ON c.id = s.customer_id ${where}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT s.*, COALESCE(c.name, 'Umum') AS customer_name, c.phone AS customer_phone, u.name AS cashier_name
       FROM sales s
       LEFT JOIN customers c ON c.id = s.customer_id
       LEFT JOIN users u ON u.id = s.user_id
       ${where}
       ORDER BY s.sale_date DESC, s.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    sendPaginated(res, rows, total, page, limit);
  } catch (err) {
    next(err);
  }
});

app.get("/api/sales/:id", authMiddleware, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.*, COALESCE(c.name, 'Umum') AS customer_name, c.phone AS customer_phone, u.name AS cashier_name
       FROM sales s
       LEFT JOIN customers c ON c.id = s.customer_id
       LEFT JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.deleted_at IS NULL`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ success: false, message: "Faktur tidak ditemukan" });
    const [items] = await pool.query(`SELECT * FROM sale_items WHERE sale_id = ?`, [req.params.id]);
    res.json({ success: true, data: { ...rows[0], items } });
  } catch (err) {
    next(err);
  }
});

app.post("/api/sales", authMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const {
      sale_date,
      customer_id,
      payment_method = "cash",
      price_type = "sell",
      discount = 0,
      paid_amount = 0,
      due_date = null,
      notes = "",
      items = [],
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Keranjang belanja tidak boleh kosong" });
    }

    const saleDateTime = formatDateTime(sale_date);
    const invoiceNumber = await generateDocNumber(conn, "INV", "sales", "invoice_number", formatDateOnly(sale_date));

    let subtotal = 0;
    let totalHpp = 0;
    const processedItems = [];

    for (const item of items) {
      const productId = Number(item.product_id);
      const qty = Number(item.qty);
      if (!productId || !qty || qty <= 0) continue;

      const [[prod]] = await conn.query(`SELECT id, name, unit, sell_price, wholesale_price FROM products WHERE id = ? AND deleted_at IS NULL`, [productId]);
      if (!prod) {
        await conn.rollback();
        return res.status(404).json({ success: false, message: `Barang ID ${productId} tidak ditemukan` });
      }

      const itemPriceType = item.price_type === "wholesale" ? "wholesale" : "sell";
      const unitPrice = item.unit_price !== undefined ? Number(item.unit_price) : (itemPriceType === "wholesale" && prod.wholesale_price > 0 ? Number(prod.wholesale_price) : Number(prod.sell_price));
      const itemSubtotal = unitPrice * qty;

      const fifo = await consumeFifoStock(conn, productId, qty, invoiceNumber, saleDateTime, req.user.id, "sale", `Penjualan ${invoiceNumber}`);

      subtotal += itemSubtotal;
      totalHpp += fifo.totalHpp;
      processedItems.push({
        product_id: productId,
        product_name: prod.name,
        unit: prod.unit,
        qty,
        price_type: itemPriceType,
        unit_price: unitPrice,
        hpp_per_unit: fifo.hppPerUnit,
        subtotal: itemSubtotal,
        total_hpp: fifo.totalHpp,
      });
    }

    const disc = Number(discount) || 0;
    const totalAmount = Math.max(0, subtotal - disc);
    const isPiutang = payment_method === "piutang";
    const actualPaid = isPiutang ? Math.min(Number(paid_amount) || 0, totalAmount) : Math.max(Number(paid_amount) || totalAmount, totalAmount);
    const status = isPiutang && actualPaid < totalAmount ? "belum_lunas" : "lunas";
    const changeAmount = isPiutang ? 0 : Math.max(0, actualPaid - totalAmount);
    const finalDueDate = isPiutang ? (due_date ? formatDateOnly(due_date) : formatDateOnly(new Date(Date.now() + 30 * 86400000))) : null;

    const [saleRes] = await conn.query(
      `INSERT INTO sales (invoice_number, sale_date, customer_id, user_id, payment_method, price_type, subtotal, discount, total_amount, paid_amount, change_amount, total_hpp, status, due_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        invoiceNumber,
        saleDateTime,
        customer_id ? Number(customer_id) : null,
        req.user.id,
        payment_method,
        price_type,
        subtotal,
        disc,
        totalAmount,
        isPiutang ? actualPaid : totalAmount,
        changeAmount,
        totalHpp,
        status,
        finalDueDate,
        sanitizeStr(notes) || null,
      ]
    );
    const saleId = saleRes.insertId;

    for (const pi of processedItems) {
      await conn.query(
        `INSERT INTO sale_items (sale_id, product_id, product_name, unit, qty, price_type, unit_price, hpp_per_unit, subtotal, total_hpp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [saleId, pi.product_id, pi.product_name, pi.unit, pi.qty, pi.price_type, pi.unit_price, pi.hpp_per_unit, pi.subtotal, pi.total_hpp]
      );
    }

    // Record Cash In if paid > 0
    const cashInAmount = isPiutang ? actualPaid : totalAmount;
    if (cashInAmount > 0) {
      const kasNumber = await generateDocNumber(conn, "KAS", "cash_transactions", "transaction_number", formatDateOnly(sale_date));
      await conn.query(
        `INSERT INTO cash_transactions (transaction_number, transaction_date, type, category, amount, payment_method, reference_code, description, created_by)
         VALUES (?, ?, 'in', 'penjualan', ?, ?, ?, ?, ?)`,
        [kasNumber, saleDateTime, cashInAmount, payment_method.toUpperCase(), invoiceNumber, `Penjualan ${invoiceNumber}`, req.user.id]
      );
    }

    await conn.commit();
    res.status(201).json({
      success: true,
      message: "Transaksi berhasil disimpan",
      data: { id: saleId, invoice_number: invoiceNumber, total_amount: totalAmount, change_amount: changeAmount },
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// Edit Faktur Penjualan (recalculates stock, FIFO, HPP & profit)
app.put("/api/sales/:id", authMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const saleId = req.params.id;
    const [[existingSale]] = await conn.query(`SELECT * FROM sales WHERE id = ? AND deleted_at IS NULL FOR UPDATE`, [saleId]);
    if (!existingSale) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Faktur tidak ditemukan" });
    }

    const [oldItems] = await conn.query(`SELECT * FROM sale_items WHERE sale_id = ?`, [saleId]);
    const saleDateTime = req.body.sale_date ? formatDateTime(req.body.sale_date) : formatDateTime(existingSale.sale_date);

    // 1. Restore old items stock
    for (const oi of oldItems) {
      await restoreStockToLatestBatch(
        conn,
        oi.product_id,
        oi.qty,
        existingSale.invoice_number,
        saleDateTime,
        req.user.id,
        "sale_cancel",
        `Revisi Faktur ${existingSale.invoice_number}`
      );
    }
    await conn.query(`DELETE FROM sale_items WHERE sale_id = ?`, [saleId]);

    // 2. Deduct new items via FIFO
    const newItems = Array.isArray(req.body.items) ? req.body.items : [];
    let subtotal = 0;
    let totalHpp = 0;

    for (const item of newItems) {
      const qty = Number(item.qty);
      const productId = Number(item.product_id);
      if (!productId || !qty || qty <= 0) continue;

      const [[prod]] = await conn.query(`SELECT id, name, unit FROM products WHERE id = ?`, [productId]);
      if (!prod) continue;

      const unitPrice = Number(item.unit_price) || 0;
      const itemSubtotal = unitPrice * qty;
      const fifo = await consumeFifoStock(
        conn,
        productId,
        qty,
        existingSale.invoice_number,
        saleDateTime,
        req.user.id,
        "sale",
        `Edit Faktur ${existingSale.invoice_number}`
      );

      subtotal += itemSubtotal;
      totalHpp += fifo.totalHpp;

      await conn.query(
        `INSERT INTO sale_items (sale_id, product_id, product_name, unit, qty, price_type, unit_price, hpp_per_unit, subtotal, total_hpp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [saleId, productId, prod.name, prod.unit, qty, item.price_type || "sell", unitPrice, fifo.hppPerUnit, itemSubtotal, fifo.totalHpp]
      );
    }

    const totalAmount = Math.max(0, subtotal - Number(existingSale.discount));
    const customerId = req.body.customer_id !== undefined ? (req.body.customer_id ? Number(req.body.customer_id) : null) : existingSale.customer_id;

    await conn.query(
      `UPDATE sales SET sale_date = ?, customer_id = ?, subtotal = ?, total_amount = ?, total_hpp = ? WHERE id = ?`,
      [saleDateTime, customerId, subtotal, totalAmount, totalHpp, saleId]
    );

    await conn.commit();
    res.json({ success: true, message: "Faktur penjualan berhasil diperbarui" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.delete("/api/sales/:id", authMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[sale]] = await conn.query(`SELECT * FROM sales WHERE id = ? AND deleted_at IS NULL`, [req.params.id]);
    if (!sale) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Faktur tidak ditemukan" });
    }

    const [items] = await conn.query(`SELECT * FROM sale_items WHERE sale_id = ?`, [sale.id]);
    for (const item of items) {
      await restoreStockToLatestBatch(
        conn,
        item.product_id,
        item.qty,
        sale.invoice_number,
        formatDateTime(),
        req.user.id,
        "sale_cancel",
        `Batal Penjualan ${sale.invoice_number}`
      );
    }

    await conn.query(`UPDATE sales SET deleted_at = NOW() WHERE id = ?`, [sale.id]);
    await conn.query(`UPDATE cash_transactions SET deleted_at = NOW() WHERE reference_code = ?`, [sale.invoice_number]);

    await conn.commit();
    res.json({ success: true, message: "Faktur dipindahkan ke Tong Sampah dan stok dikembalikan" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// ============================================================
// Purchases (Pembelian)
// ============================================================
app.get("/api/purchases", authMiddleware, async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = sanitizeStr(req.query.search);
    const conditions = ["p.deleted_at IS NULL"];
    const params = [];
    if (search) {
      conditions.push("(p.purchase_number LIKE ? OR COALESCE(s.name, '') LIKE ?)");
      params.push(`%${search}%`, `%${search}%`);
    }
    const where = `WHERE ${conditions.join(" AND ")}`;
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT p.*, COALESCE(s.name, 'Supplier Umum') AS supplier_name
       FROM purchases p
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       ${where}
       ORDER BY p.purchase_date DESC, p.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, total, page, limit);
  } catch (err) {
    next(err);
  }
});

app.post("/api/purchases", authMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { purchase_date, supplier_id, payment_method = "cash", due_date = null, notes = "", items = [] } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Daftar barang pembelian wajib diisi" });
    }

    const purchaseDateTime = formatDateTime(purchase_date);
    const entryDate = formatDateOnly(purchase_date);
    const purchaseNumber = await generateDocNumber(conn, "PUR", "purchases", "purchase_number", entryDate);

    let totalAmount = 0;
    const processed = [];

    for (const item of items) {
      const productId = Number(item.product_id);
      const qty = Number(item.qty);
      const buyPrice = Number(item.buy_price) || 0;
      if (!productId || !qty || qty <= 0) continue;

      const [[prod]] = await conn.query(`SELECT id, name, unit FROM products WHERE id = ?`, [productId]);
      if (!prod) continue;

      const subtotal = qty * buyPrice;
      totalAmount += subtotal;
      processed.push({ product_id: productId, product_name: prod.name, unit: prod.unit, qty, buy_price: buyPrice, subtotal });
    }

    const isHutang = payment_method === "hutang";
    const status = isHutang ? "belum_lunas" : "lunas";
    const paidAmount = isHutang ? 0 : totalAmount;
    const finalDueDate = isHutang ? (due_date ? formatDateOnly(due_date) : formatDateOnly(new Date(Date.now() + 30 * 86400000))) : null;

    const [purRes] = await conn.query(
      `INSERT INTO purchases (purchase_number, purchase_date, supplier_id, user_id, payment_method, total_amount, paid_amount, status, due_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [purchaseNumber, purchaseDateTime, supplier_id ? Number(supplier_id) : null, req.user.id, payment_method, totalAmount, paidAmount, status, finalDueDate, sanitizeStr(notes) || null]
    );
    const purchaseId = purRes.insertId;

    for (const pi of processed) {
      await conn.query(
        `INSERT INTO purchase_items (purchase_id, product_id, product_name, unit, qty, buy_price, subtotal)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [purchaseId, pi.product_id, pi.product_name, pi.unit, pi.qty, pi.buy_price, pi.subtotal]
      );

      const batchCode = `BATCH-${purchaseNumber}`;
      const [bRes] = await conn.query(
        `INSERT INTO stock_batches (product_id, batch_code, purchase_id, entry_date, initial_qty, remaining_qty, buy_price, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [pi.product_id, batchCode, purchaseId, entryDate, pi.qty, pi.qty, pi.buy_price, `Pembelian ${purchaseNumber}`]
      );

      await conn.query(`UPDATE products SET buy_price = ? WHERE id = ?`, [pi.buy_price, pi.product_id]);
      const balanceAfter = await getProductTotalStock(conn, pi.product_id);
      await conn.query(
        `INSERT INTO stock_movements (product_id, batch_id, type, reference_code, qty_change, balance_after, movement_date, notes, created_by)
         VALUES (?, ?, 'purchase', ?, ?, ?, ?, ?, ?)`,
        [pi.product_id, bRes.insertId, purchaseNumber, pi.qty, balanceAfter, purchaseDateTime, `Pembelian ${purchaseNumber}`, req.user.id]
      );
    }

    if (!isHutang && totalAmount > 0) {
      const kasNumber = await generateDocNumber(conn, "KAS", "cash_transactions", "transaction_number", entryDate);
      await conn.query(
        `INSERT INTO cash_transactions (transaction_number, transaction_date, type, category, amount, payment_method, reference_code, description, created_by)
         VALUES (?, ?, 'out', 'pembelian', ?, ?, ?, ?, ?)`,
        [kasNumber, purchaseDateTime, totalAmount, payment_method.toUpperCase(), purchaseNumber, `Pembelian ${purchaseNumber}`, req.user.id]
      );
    }

    await conn.commit();
    res.status(201).json({ success: true, message: "Pembelian berhasil disimpan", data: { id: purchaseId, purchase_number: purchaseNumber } });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// ============================================================
// Stock Opname
// ============================================================
app.get("/api/stock-opnames", authMiddleware, async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM stock_opnames`);
    const [rows] = await pool.query(
      `SELECT so.*, u.name AS user_name,
         (SELECT COUNT(*) FROM stock_opname_items soi WHERE soi.opname_id = so.id) AS item_count
       FROM stock_opnames so
       LEFT JOIN users u ON u.id = so.created_by
       ORDER BY so.opname_date DESC, so.id DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );
    sendPaginated(res, rows, total, page, limit);
  } catch (err) {
    next(err);
  }
});

app.post("/api/stock-opnames", authMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { opname_date, notes = "", items = [] } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Data stok opname kosong" });
    }

    const opnameDateTime = formatDateTime(opname_date);
    const opnameNumber = await generateDocNumber(conn, "OPN", "stock_opnames", "opname_number", formatDateOnly(opname_date));

    const [opRes] = await conn.query(
      `INSERT INTO stock_opnames (opname_number, opname_date, notes, created_by) VALUES (?, ?, ?, ?)`,
      [opnameNumber, opnameDateTime, sanitizeStr(notes) || null, req.user.id]
    );
    const opnameId = opRes.insertId;

    for (const item of items) {
      const productId = Number(item.product_id);
      const physicalStock = Math.max(0, Number(item.physical_stock));
      const systemStock = await getProductTotalStock(conn, productId);
      const diff = physicalStock - systemStock;

      await conn.query(
        `INSERT INTO stock_opname_items (opname_id, product_id, system_stock, physical_stock, difference, notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [opnameId, productId, systemStock, physicalStock, diff, sanitizeStr(item.notes) || null]
      );

      if (diff > 0) {
        const [[prod]] = await conn.query(`SELECT buy_price FROM products WHERE id = ?`, [productId]);
        const [bRes] = await conn.query(
          `INSERT INTO stock_batches (product_id, batch_code, entry_date, initial_qty, remaining_qty, buy_price, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [productId, `BATCH-${opnameNumber}`, formatDateOnly(opname_date), diff, diff, prod?.buy_price || 0, `Stok Opname ${opnameNumber}`]
        );
        const bal = await getProductTotalStock(conn, productId);
        await conn.query(
          `INSERT INTO stock_movements (product_id, batch_id, type, reference_code, qty_change, balance_after, movement_date, notes, created_by)
           VALUES (?, ?, 'opname', ?, ?, ?, ?, ?, ?)`,
          [productId, bRes.insertId, opnameNumber, diff, bal, opnameDateTime, `Selisih Opname (+${diff})`, req.user.id]
        );
      } else if (diff < 0) {
        await consumeFifoStock(conn, productId, Math.abs(diff), opnameNumber, opnameDateTime, req.user.id, "opname", `Selisih Opname (${diff})`);
      }
    }

    await conn.commit();
    res.status(201).json({ success: true, message: "Stok opname berhasil disimpan", data: { opname_number: opnameNumber } });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// ============================================================
// Finance (Piutang, Hutang, Payments, Kas & Bank)
// ============================================================
app.get("/api/finance/receivables", authMiddleware, async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const statusFilter = sanitizeStr(req.query.status) || "belum_lunas";
    const groupBy = sanitizeStr(req.query.group_by) || "invoice";
    const search = sanitizeStr(req.query.search);

    const conditions = ["s.deleted_at IS NULL", "s.payment_method = 'piutang'"];
    const params = [];

    if (statusFilter === "belum_lunas") {
      conditions.push("s.status = 'belum_lunas'");
    } else if (statusFilter === "lunas") {
      conditions.push("s.status = 'lunas'");
    } else if (statusFilter === "terlambat") {
      conditions.push("s.status = 'belum_lunas' AND s.due_date IS NOT NULL AND s.due_date < CURDATE()");
    }

    if (search) {
      conditions.push("(s.invoice_number LIKE ? OR COALESCE(c.name, 'Umum') LIKE ?)");
      params.push(`%${search}%`, `%${search}%`);
    }

    const where = `WHERE ${conditions.join(" AND ")}`;
    const [[summary]] = await pool.query(
      `SELECT COALESCE(SUM(s.total_amount - s.paid_amount), 0) AS total_unpaid
       FROM sales s LEFT JOIN customers c ON c.id = s.customer_id ${where}`,
      params
    );

    if (groupBy === "customer") {
      const [rows] = await pool.query(
        `SELECT
           COALESCE(c.id, 0) AS customer_id,
           COALESCE(c.name, 'Umum') AS customer_name,
           COUNT(*) AS invoice_count,
           SUM(s.total_amount) AS total_amount,
           SUM(s.total_amount - s.paid_amount) AS remaining_amount,
           SUM(CASE WHEN s.status = 'belum_lunas' AND s.due_date IS NOT NULL AND s.due_date < CURDATE() THEN 1 ELSE 0 END) AS overdue_count
         FROM sales s
         LEFT JOIN customers c ON c.id = s.customer_id
         ${where}
         GROUP BY COALESCE(c.id, 0), COALESCE(c.name, 'Umum')
         ORDER BY remaining_amount DESC`,
        params
      );
      return sendPaginated(res, rows, rows.length, 1, rows.length || 10, { total_unpaid: Number(summary.total_unpaid) });
    }

    if (groupBy === "product") {
      const [rows] = await pool.query(
        `SELECT
           si.product_id,
           si.product_name,
           si.unit,
           SUM(si.qty) AS total_qty,
           COUNT(DISTINCT s.id) AS invoice_count,
           SUM(si.subtotal) AS total_amount
         FROM sale_items si
         JOIN sales s ON s.id = si.sale_id
         LEFT JOIN customers c ON c.id = s.customer_id
         ${where}
         GROUP BY si.product_id, si.product_name, si.unit
         ORDER BY total_amount DESC`,
        params
      );
      return sendPaginated(res, rows, rows.length, 1, rows.length || 10, { total_unpaid: Number(summary.total_unpaid) });
    }

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM sales s LEFT JOIN customers c ON c.id = s.customer_id ${where}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT s.*, COALESCE(c.name, 'Umum') AS customer_name, c.phone AS customer_phone,
         (s.total_amount - s.paid_amount) AS remaining_amount,
         (CASE WHEN s.status = 'belum_lunas' AND s.due_date IS NOT NULL AND s.due_date < CURDATE() THEN 1 ELSE 0 END) AS is_overdue,
         (SELECT GROUP_CONCAT(CONCAT(si.product_name, ' (', si.qty, ')') SEPARATOR ', ') FROM sale_items si WHERE si.sale_id = s.id) AS items_summary
       FROM sales s
       LEFT JOIN customers c ON c.id = s.customer_id
       ${where}
       ORDER BY s.sale_date DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    sendPaginated(res, rows, total, page, limit, { total_unpaid: Number(summary.total_unpaid) });
  } catch (err) {
    next(err);
  }
});

app.post("/api/finance/receivables", authMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { customer_id, sale_date, due_date, total_amount, notes = "" } = req.body;
    const amt = Number(total_amount);
    if (!amt || amt <= 0) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Nominal piutang harus lebih dari 0" });
    }
    const saleDateTime = formatDateTime(sale_date);
    const invoiceNumber = await generateDocNumber(conn, "AR", "sales", "invoice_number", formatDateOnly(sale_date));
    const finalDueDate = due_date ? formatDateOnly(due_date) : formatDateOnly(new Date(Date.now() + 30 * 86400000));

    const [result] = await conn.query(
      `INSERT INTO sales (invoice_number, sale_date, customer_id, user_id, payment_method, price_type, subtotal, discount, total_amount, paid_amount, change_amount, total_hpp, status, due_date, notes)
       VALUES (?, ?, ?, ?, 'piutang', 'sell', ?, 0, ?, 0, 0, 0, 'belum_lunas', ?, ?)`,
      [invoiceNumber, saleDateTime, customer_id ? Number(customer_id) : null, req.user.id, amt, amt, finalDueDate, sanitizeStr(notes) || null]
    );
    await conn.commit();
    res.status(201).json({ success: true, message: "Piutang berhasil ditambahkan", data: { id: result.insertId, invoice_number: invoiceNumber } });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.put("/api/finance/receivables/:id", authMiddleware, async (req, res, next) => {
  try {
    const { customer_id, sale_date, due_date, total_amount, notes } = req.body;
    const [[existing]] = await pool.query(`SELECT * FROM sales WHERE id = ? AND deleted_at IS NULL`, [req.params.id]);
    if (!existing) return res.status(404).json({ success: false, message: "Data piutang tidak ditemukan" });

    const newTotal = total_amount !== undefined ? Number(total_amount) : Number(existing.total_amount);
    const status = Number(existing.paid_amount) >= newTotal ? "lunas" : "belum_lunas";

    await pool.query(
      `UPDATE sales SET
         customer_id = ?,
         sale_date = ?,
         due_date = ?,
         subtotal = ?,
         total_amount = ?,
         status = ?,
         notes = ?
       WHERE id = ?`,
      [
        customer_id !== undefined ? (customer_id ? Number(customer_id) : null) : existing.customer_id,
        sale_date ? formatDateTime(sale_date) : formatDateTime(existing.sale_date),
        due_date ? formatDateOnly(due_date) : existing.due_date,
        newTotal,
        newTotal,
        status,
        notes !== undefined ? sanitizeStr(notes) || null : existing.notes,
        req.params.id,
      ]
    );
    res.json({ success: true, message: "Piutang berhasil diperbarui" });
  } catch (err) {
    next(err);
  }
});

app.get("/api/finance/payables", authMiddleware, async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const statusFilter = sanitizeStr(req.query.status) || "belum_lunas";
    const search = sanitizeStr(req.query.search);

    const conditions = ["p.deleted_at IS NULL", "p.payment_method = 'hutang'"];
    const params = [];

    if (statusFilter === "belum_lunas") conditions.push("p.status = 'belum_lunas'");
    else if (statusFilter === "lunas") conditions.push("p.status = 'lunas'");

    if (search) {
      conditions.push("(p.purchase_number LIKE ? OR COALESCE(s.name, '') LIKE ?)");
      params.push(`%${search}%`, `%${search}%`);
    }

    const where = `WHERE ${conditions.join(" AND ")}`;
    const [[summary]] = await pool.query(
      `SELECT COALESCE(SUM(p.total_amount - p.paid_amount), 0) AS total_unpaid
       FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id ${where}`,
      params
    );

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id ${where}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT p.*, COALESCE(s.name, 'Supplier Umum') AS supplier_name,
         (p.total_amount - p.paid_amount) AS remaining_amount
       FROM purchases p
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       ${where}
       ORDER BY p.purchase_date DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    sendPaginated(res, rows, total, page, limit, { total_unpaid: Number(summary.total_unpaid) });
  } catch (err) {
    next(err);
  }
});

app.post("/api/finance/payables", authMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { supplier_id, purchase_date, due_date, total_amount, notes = "" } = req.body;
    const amt = Number(total_amount);
    if (!amt || amt <= 0) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Nominal hutang harus lebih dari 0" });
    }
    const purDateTime = formatDateTime(purchase_date);
    const purNumber = await generateDocNumber(conn, "AP", "purchases", "purchase_number", formatDateOnly(purchase_date));
    const finalDueDate = due_date ? formatDateOnly(due_date) : formatDateOnly(new Date(Date.now() + 30 * 86400000));

    const [result] = await conn.query(
      `INSERT INTO purchases (purchase_number, purchase_date, supplier_id, user_id, payment_method, total_amount, paid_amount, status, due_date, notes)
       VALUES (?, ?, ?, ?, 'hutang', ?, 0, 'belum_lunas', ?, ?)`,
      [purNumber, purDateTime, supplier_id ? Number(supplier_id) : null, req.user.id, amt, finalDueDate, sanitizeStr(notes) || null]
    );
    await conn.commit();
    res.status(201).json({ success: true, message: "Hutang supplier berhasil ditambahkan", data: { id: result.insertId, purchase_number: purNumber } });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.put("/api/finance/payables/:id", authMiddleware, async (req, res, next) => {
  try {
    const { supplier_id, purchase_date, due_date, total_amount, notes } = req.body;
    const [[existing]] = await pool.query(`SELECT * FROM purchases WHERE id = ? AND deleted_at IS NULL`, [req.params.id]);
    if (!existing) return res.status(404).json({ success: false, message: "Data hutang tidak ditemukan" });

    const newTotal = total_amount !== undefined ? Number(total_amount) : Number(existing.total_amount);
    const status = Number(existing.paid_amount) >= newTotal ? "lunas" : "belum_lunas";

    await pool.query(
      `UPDATE purchases SET
         supplier_id = ?,
         purchase_date = ?,
         due_date = ?,
         total_amount = ?,
         status = ?,
         notes = ?
       WHERE id = ?`,
      [
        supplier_id !== undefined ? (supplier_id ? Number(supplier_id) : null) : existing.supplier_id,
        purchase_date ? formatDateTime(purchase_date) : formatDateTime(existing.purchase_date),
        due_date ? formatDateOnly(due_date) : existing.due_date,
        newTotal,
        status,
        notes !== undefined ? sanitizeStr(notes) || null : existing.notes,
        req.params.id,
      ]
    );
    res.json({ success: true, message: "Hutang supplier berhasil diperbarui" });
  } catch (err) {
    next(err);
  }
});

app.delete("/api/finance/payables/:id", authMiddleware, async (req, res, next) => {
  try {
    await pool.query(`UPDATE purchases SET deleted_at = NOW() WHERE id = ?`, [req.params.id]);
    res.json({ success: true, message: "Hutang supplier berhasil dihapus" });
  } catch (err) {
    next(err);
  }
});

app.get("/api/finance/payments-recap", authMiddleware, async (req, res, next) => {
  try {
    const period = sanitizeStr(req.query.period) || "all";
    const methodFilter = sanitizeStr(req.query.method) || "all";
    const refDate = formatDateOnly(req.query.date);

    const conditions = ["deleted_at IS NULL"];
    const params = [];

    if (period === "daily") {
      conditions.push("DATE(transaction_date) = ?");
      params.push(refDate);
    } else if (period === "weekly") {
      conditions.push("YEARWEEK(transaction_date, 1) = YEARWEEK(?, 1)");
      params.push(refDate);
    } else if (period === "monthly") {
      conditions.push("YEAR(transaction_date) = YEAR(?) AND MONTH(transaction_date) = MONTH(?)");
      params.push(refDate, refDate);
    }

    if (methodFilter !== "all") {
      conditions.push("LOWER(payment_method) = ?");
      params.push(methodFilter.toLowerCase());
    }

    const where = `WHERE ${conditions.join(" AND ")}`;

    const [[totals]] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'in' THEN amount ELSE 0 END), 0) AS total_in,
         COALESCE(SUM(CASE WHEN type = 'out' THEN amount ELSE 0 END), 0) AS total_out,
         COUNT(*) AS tx_count
       FROM cash_transactions ${where}`,
      params
    );

    const [byMethod] = await pool.query(
      `SELECT
         COALESCE(payment_method, 'Cash') AS method,
         COALESCE(SUM(CASE WHEN type = 'in' THEN amount ELSE 0 END), 0) AS total_in,
         COALESCE(SUM(CASE WHEN type = 'out' THEN amount ELSE 0 END), 0) AS total_out,
         COUNT(*) AS tx_count
       FROM cash_transactions ${where}
       GROUP BY COALESCE(payment_method, 'Cash')
       ORDER BY tx_count DESC`,
      params
    );

    const totalIn = Number(totals.total_in || 0);
    const totalOut = Number(totals.total_out || 0);

    res.json({
      success: true,
      data: {
        net_total: totalIn - totalOut,
        total_in: totalIn,
        total_out: totalOut,
        tx_count: Number(totals.tx_count || 0),
        by_method: byMethod,
      },
    });
  } catch (err) {
    next(err);
  }
});

app.get("/api/finance/payments", authMiddleware, async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = sanitizeStr(req.query.search);
    const where = search ? `WHERE payment_number LIKE ? OR notes LIKE ?` : "";
    const params = search ? [`%${search}%`, `%${search}%`] : [];
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM debt_payments ${where}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM debt_payments ${where} ORDER BY payment_date DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, rows, total, page, limit);
  } catch (err) {
    next(err);
  }
});

app.post("/api/finance/payments", authMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { type, reference_id, payment_date, payment_method = "cash", amount, notes = "" } = req.body;
    const payAmount = Number(amount);
    if (!["piutang", "hutang"].includes(type) || !reference_id || !payAmount || payAmount <= 0) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Data pembayaran tidak valid" });
    }

    const payDateTime = formatDateTime(payment_date);
    const prefix = type === "piutang" ? "PAY-AR" : "PAY-AP";
    const paymentNumber = await generateDocNumber(conn, prefix, "debt_payments", "payment_number", formatDateOnly(payment_date));

    if (type === "piutang") {
      const [[sale]] = await conn.query(`SELECT id, invoice_number, total_amount, paid_amount FROM sales WHERE id = ? FOR UPDATE`, [reference_id]);
      if (!sale) throw new Error("Faktur piutang tidak ditemukan");
      const newPaid = Math.min(Number(sale.total_amount), Number(sale.paid_amount) + payAmount);
      const status = newPaid >= Number(sale.total_amount) ? "lunas" : "belum_lunas";
      await conn.query(`UPDATE sales SET paid_amount = ?, status = ? WHERE id = ?`, [newPaid, status, sale.id]);

      const kasNumber = await generateDocNumber(conn, "KAS", "cash_transactions", "transaction_number", formatDateOnly(payment_date));
      await conn.query(
        `INSERT INTO cash_transactions (transaction_number, transaction_date, type, category, amount, payment_method, reference_code, description, created_by)
         VALUES (?, ?, 'in', 'pembayaran_piutang', ?, ?, ?, ?, ?)`,
        [kasNumber, payDateTime, payAmount, payment_method.toUpperCase(), paymentNumber, `Pembayaran Piutang ${sale.invoice_number}`, req.user.id]
      );
    } else {
      const [[pur]] = await conn.query(`SELECT id, purchase_number, total_amount, paid_amount FROM purchases WHERE id = ? FOR UPDATE`, [reference_id]);
      if (!pur) throw new Error("Faktur hutang tidak ditemukan");
      const newPaid = Math.min(Number(pur.total_amount), Number(pur.paid_amount) + payAmount);
      const status = newPaid >= Number(pur.total_amount) ? "lunas" : "belum_lunas";
      await conn.query(`UPDATE purchases SET paid_amount = ?, status = ? WHERE id = ?`, [newPaid, status, pur.id]);

      const kasNumber = await generateDocNumber(conn, "KAS", "cash_transactions", "transaction_number", formatDateOnly(payment_date));
      await conn.query(
        `INSERT INTO cash_transactions (transaction_number, transaction_date, type, category, amount, payment_method, reference_code, description, created_by)
         VALUES (?, ?, 'out', 'pembayaran_hutang', ?, ?, ?, ?, ?)`,
        [kasNumber, payDateTime, payAmount, payment_method.toUpperCase(), paymentNumber, `Pembayaran Hutang ${pur.purchase_number}`, req.user.id]
      );
    }

    await conn.query(
      `INSERT INTO debt_payments (payment_number, type, reference_id, payment_date, payment_method, amount, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [paymentNumber, type, reference_id, payDateTime, payment_method, payAmount, sanitizeStr(notes) || null, req.user.id]
    );

    await conn.commit();
    res.status(201).json({ success: true, message: "Pembayaran berhasil dicatat", data: { payment_number: paymentNumber } });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.put("/api/finance/payments/:id", authMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { payment_date, payment_method, amount, notes } = req.body;
    const [[pay]] = await conn.query(`SELECT * FROM debt_payments WHERE id = ? FOR UPDATE`, [req.params.id]);
    if (!pay) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Pembayaran tidak ditemukan" });
    }

    const newAmount = amount !== undefined ? Number(amount) : Number(pay.amount);
    const diff = newAmount - Number(pay.amount);

    if (pay.type === "piutang") {
      const [[sale]] = await conn.query(`SELECT id, total_amount, paid_amount FROM sales WHERE id = ? FOR UPDATE`, [pay.reference_id]);
      if (sale) {
        const updatedPaid = Math.max(0, Math.min(Number(sale.total_amount), Number(sale.paid_amount) + diff));
        const status = updatedPaid >= Number(sale.total_amount) ? "lunas" : "belum_lunas";
        await conn.query(`UPDATE sales SET paid_amount = ?, status = ? WHERE id = ?`, [updatedPaid, status, sale.id]);
      }
    } else {
      const [[pur]] = await conn.query(`SELECT id, total_amount, paid_amount FROM purchases WHERE id = ? FOR UPDATE`, [pay.reference_id]);
      if (pur) {
        const updatedPaid = Math.max(0, Math.min(Number(pur.total_amount), Number(pur.paid_amount) + diff));
        const status = updatedPaid >= Number(pur.total_amount) ? "lunas" : "belum_lunas";
        await conn.query(`UPDATE purchases SET paid_amount = ?, status = ? WHERE id = ?`, [updatedPaid, status, pur.id]);
      }
    }

    const newDate = payment_date ? formatDateTime(payment_date) : formatDateTime(pay.payment_date);
    const newMethod = payment_method || pay.payment_method;
    await conn.query(
      `UPDATE debt_payments SET payment_date = ?, payment_method = ?, amount = ?, notes = ? WHERE id = ?`,
      [newDate, newMethod, newAmount, notes !== undefined ? sanitizeStr(notes) || null : pay.notes, pay.id]
    );
    await conn.query(
      `UPDATE cash_transactions SET transaction_date = ?, amount = ?, payment_method = ? WHERE reference_code = ?`,
      [newDate, newAmount, String(newMethod).toUpperCase(), pay.payment_number]
    );

    await conn.commit();
    res.json({ success: true, message: "Pembayaran berhasil diperbarui" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.delete("/api/finance/payments/:id", authMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[pay]] = await conn.query(`SELECT * FROM debt_payments WHERE id = ? FOR UPDATE`, [req.params.id]);
    if (!pay) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Pembayaran tidak ditemukan" });
    }

    if (pay.type === "piutang") {
      const [[sale]] = await conn.query(`SELECT id, total_amount, paid_amount FROM sales WHERE id = ? FOR UPDATE`, [pay.reference_id]);
      if (sale) {
        const updatedPaid = Math.max(0, Number(sale.paid_amount) - Number(pay.amount));
        const status = updatedPaid >= Number(sale.total_amount) ? "lunas" : "belum_lunas";
        await conn.query(`UPDATE sales SET paid_amount = ?, status = ? WHERE id = ?`, [updatedPaid, status, sale.id]);
      }
    } else {
      const [[pur]] = await conn.query(`SELECT id, total_amount, paid_amount FROM purchases WHERE id = ? FOR UPDATE`, [pay.reference_id]);
      if (pur) {
        const updatedPaid = Math.max(0, Number(pur.paid_amount) - Number(pay.amount));
        const status = updatedPaid >= Number(pur.total_amount) ? "lunas" : "belum_lunas";
        await conn.query(`UPDATE purchases SET paid_amount = ?, status = ? WHERE id = ?`, [updatedPaid, status, pur.id]);
      }
    }

    await conn.query(`DELETE FROM debt_payments WHERE id = ?`, [pay.id]);
    await conn.query(`UPDATE cash_transactions SET deleted_at = NOW() WHERE reference_code = ?`, [pay.payment_number]);

    await conn.commit();
    res.json({ success: true, message: "Pembayaran dihapus dan saldo disesuaikan" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.get("/api/finance/cash", authMiddleware, async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = sanitizeStr(req.query.search);
    const category = sanitizeStr(req.query.category);

    const conditions = ["deleted_at IS NULL"];
    const params = [];
    if (search) {
      conditions.push("(transaction_number LIKE ? OR description LIKE ? OR reference_code LIKE ?)");
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (category) {
      conditions.push("category = ?");
      params.push(category);
    }

    const where = `WHERE ${conditions.join(" AND ")}`;

    const [[summary]] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'in' THEN amount ELSE 0 END), 0) AS total_in,
         COALESCE(SUM(CASE WHEN type = 'out' THEN amount ELSE 0 END), 0) AS total_out
       FROM cash_transactions WHERE deleted_at IS NULL`
    );
    const [[settings]] = await pool.query(`SELECT initial_cash_recorded FROM store_settings LIMIT 1`);
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM cash_transactions ${where}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM cash_transactions ${where} ORDER BY transaction_date DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    sendPaginated(res, rows, total, page, limit, {
      summary: {
        total_in: Number(summary.total_in),
        total_out: Number(summary.total_out),
        balance: Number(summary.total_in) - Number(summary.total_out),
        initial_cash_recorded: Boolean(settings?.initial_cash_recorded),
      },
    });
  } catch (err) {
    next(err);
  }
});

app.post("/api/finance/cash", authMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { transaction_date, type = "in", category = "lainnya", amount, payment_method = "Cash", description = "" } = req.body;
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Nominal harus lebih dari 0" });
    }

    const kasNumber = await generateDocNumber(conn, "KAS", "cash_transactions", "transaction_number", formatDateOnly(transaction_date));
    const finalType = ["biaya", "prive", "pembelian", "pembayaran_hutang"].includes(category) ? "out" : type;

    await conn.query(
      `INSERT INTO cash_transactions (transaction_number, transaction_date, type, category, amount, payment_method, description, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [kasNumber, formatDateTime(transaction_date), finalType, category, amt, sanitizeStr(payment_method) || "Cash", sanitizeStr(description) || null, req.user.id]
    );

    if (category === "saldo_awal") {
      await conn.query(`UPDATE store_settings SET initial_cash_recorded = 1`);
    }

    await conn.commit();
    res.status(201).json({ success: true, message: "Transaksi kas berhasil dicatat" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.put("/api/finance/cash/:id", authMiddleware, async (req, res, next) => {
  try {
    const { transaction_date, category, amount, payment_method, description } = req.body;
    const [[existing]] = await pool.query(`SELECT * FROM cash_transactions WHERE id = ? AND deleted_at IS NULL`, [req.params.id]);
    if (!existing) return res.status(404).json({ success: false, message: "Catatan kas tidak ditemukan" });

    const nextCategory = category || existing.category;
    const nextType = ["biaya", "prive", "pembelian", "pembayaran_hutang"].includes(nextCategory) ? "out" : "in";

    await pool.query(
      `UPDATE cash_transactions SET
         transaction_date = ?,
         type = ?,
         category = ?,
         amount = ?,
         payment_method = ?,
         description = ?
       WHERE id = ?`,
      [
        transaction_date ? formatDateTime(transaction_date) : formatDateTime(existing.transaction_date),
        nextType,
        nextCategory,
        amount !== undefined ? Number(amount) : existing.amount,
        payment_method ? sanitizeStr(payment_method) : existing.payment_method,
        description !== undefined ? sanitizeStr(description) || null : existing.description,
        req.params.id,
      ]
    );
    res.json({ success: true, message: "Catatan kas berhasil diperbarui" });
  } catch (err) {
    next(err);
  }
});

app.delete("/api/finance/cash/:id", authMiddleware, async (req, res, next) => {
  try {
    await pool.query(`UPDATE cash_transactions SET deleted_at = NOW() WHERE id = ?`, [req.params.id]);
    res.json({ success: true, message: "Catatan kas dipindahkan ke Tong Sampah" });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Reports: Laba & HPP
// ============================================================
app.get("/api/reports/profit", authMiddleware, async (req, res, next) => {
  try {
    const period = sanitizeStr(req.query.period) || "monthly"; // all, daily, weekly, monthly
    const refDate = formatDateOnly(req.query.date);

    let saleCond = "s.deleted_at IS NULL";
    let expCond = "deleted_at IS NULL AND type = 'out' AND category = 'biaya'";
    const params = [];

    if (period === "daily") {
      saleCond += " AND DATE(s.sale_date) = ?";
      expCond += " AND DATE(transaction_date) = ?";
      params.push(refDate);
    } else if (period === "weekly") {
      saleCond += " AND YEARWEEK(s.sale_date, 1) = YEARWEEK(?, 1)";
      expCond += " AND YEARWEEK(transaction_date, 1) = YEARWEEK(?, 1)";
      params.push(refDate);
    } else if (period === "monthly") {
      saleCond += " AND YEAR(s.sale_date) = YEAR(?) AND MONTH(s.sale_date) = MONTH(?)";
      expCond += " AND YEAR(transaction_date) = YEAR(?) AND MONTH(transaction_date) = MONTH(?)";
      params.push(refDate, refDate);
    }

    const [[summary]] = await pool.query(
      `SELECT
         COALESCE(SUM(s.total_amount), 0) AS revenue,
         COALESCE(SUM(s.total_hpp), 0) AS hpp,
         COALESCE(SUM(s.total_amount - s.total_hpp), 0) AS gross_profit,
         COUNT(*) AS invoice_count
       FROM sales s WHERE ${saleCond}`,
      params
    );

    const [[expenses]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS total_expenses FROM cash_transactions WHERE ${expCond}`,
      params
    );

    const [perProduct] = await pool.query(
      `SELECT
         si.product_id,
         si.product_name,
         si.unit,
         SUM(si.qty) AS qty_sold,
         COUNT(DISTINCT si.sale_id) AS invoice_count,
         SUM(si.subtotal) AS revenue,
         SUM(si.total_hpp) AS total_hpp,
         SUM(si.subtotal - si.total_hpp) AS gross_profit
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE ${saleCond}
       GROUP BY si.product_id, si.product_name, si.unit
       ORDER BY gross_profit DESC`,
      params
    );

    const [trend12] = await pool.query(
      `SELECT
         MONTH(sale_date) AS month_num,
         COALESCE(SUM(total_amount), 0) AS revenue,
         COALESCE(SUM(total_amount - total_hpp), 0) AS gross_profit
       FROM sales
       WHERE deleted_at IS NULL AND YEAR(sale_date) = YEAR(?)
       GROUP BY MONTH(sale_date)
       ORDER BY month_num ASC`,
      [refDate]
    );

    const netProfit = Number(summary.gross_profit) - Number(expenses.total_expenses);

    res.json({
      success: true,
      data: {
        summary: {
          revenue: Number(summary.revenue),
          hpp: Number(summary.hpp),
          gross_profit: Number(summary.gross_profit),
          expenses: Number(expenses.total_expenses),
          net_profit: netProfit,
          invoice_count: Number(summary.invoice_count),
        },
        per_product: perProduct,
        trend_12_months: trend12,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Trash (Tong Sampah)
// ============================================================
app.get("/api/trash", authMiddleware, async (_req, res, next) => {
  try {
    const [products] = await pool.query(`SELECT id, name, sku AS code, deleted_at, 'product' AS item_type FROM products WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`);
    const [sales] = await pool.query(`SELECT id, invoice_number AS name, total_amount, deleted_at, 'sale' AS item_type FROM sales WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`);
    const [cash] = await pool.query(`SELECT id, transaction_number AS name, amount, description, deleted_at, 'cash' AS item_type FROM cash_transactions WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`);
    res.json({ success: true, data: [...products, ...sales, ...cash] });
  } catch (err) {
    next(err);
  }
});

app.post("/api/trash/restore", authMiddleware, async (req, res, next) => {
  try {
    const { type, id } = req.body;
    if (type === "product") await pool.query(`UPDATE products SET deleted_at = NULL WHERE id = ?`, [id]);
    else if (type === "sale") await pool.query(`UPDATE sales SET deleted_at = NULL WHERE id = ?`, [id]);
    else if (type === "cash") await pool.query(`UPDATE cash_transactions SET deleted_at = NULL WHERE id = ?`, [id]);
    else return res.status(400).json({ success: false, message: "Tipe tidak dikenal" });
    res.json({ success: true, message: "Data berhasil dipulihkan" });
  } catch (err) {
    next(err);
  }
});

app.delete("/api/trash/:type/:id", authMiddleware, async (req, res, next) => {
  try {
    const { type, id } = req.params;
    if (type === "product") await pool.query(`DELETE FROM products WHERE id = ? AND deleted_at IS NOT NULL`, [id]);
    else if (type === "sale") await pool.query(`DELETE FROM sales WHERE id = ? AND deleted_at IS NOT NULL`, [id]);
    else if (type === "cash") await pool.query(`DELETE FROM cash_transactions WHERE id = ? AND deleted_at IS NOT NULL`, [id]);
    else return res.status(400).json({ success: false, message: "Tipe tidak dikenal" });
    res.json({ success: true, message: "Data dihapus permanen" });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Global Error Handler
// ============================================================
app.use((err, _req, res, _next) => {
  console.error("[API Error]", err.message);
  const status = err.statusCode || 500;
  res.status(status).json({
    success: false,
    message: err.message || "Terjadi kesalahan pada server",
  });
});

app.listen(PORT, () => {
  console.log(`Vipers Kasir Backend running on http://localhost:${PORT}`);
});
