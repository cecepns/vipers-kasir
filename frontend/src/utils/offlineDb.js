import initSqlJs from "sql.js";

const IDB_NAME = "vipers_kasir_idb";
const IDB_STORE = "sqlite_store";
const IDB_KEY = "main_db";

let dbInstance = null;
let initPromise = null;

function openIdb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadBinaryFromIdb() {
  try {
    const idb = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function saveBinaryToIdb(uint8Array) {
  try {
    const idb = await openIdb();
    await new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(uint8Array, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback ignored if private mode blocks IDB
  }
}

function ensureSchema(db) {
  db.run(`
    CREATE TABLE IF NOT EXISTS cached_products (
      id INTEGER PRIMARY KEY,
      sku TEXT,
      barcode TEXT,
      name TEXT,
      category_id INTEGER,
      category_name TEXT,
      unit TEXT,
      sell_price REAL,
      wholesale_price REAL,
      stock INTEGER,
      photo_url TEXT,
      updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS cached_categories (
      id INTEGER PRIMARY KEY,
      name TEXT
    );
    CREATE TABLE IF NOT EXISTS cached_customers (
      id INTEGER PRIMARY KEY,
      name TEXT,
      phone TEXT
    );
    CREATE TABLE IF NOT EXISTS offline_sales (
      local_id TEXT PRIMARY KEY,
      invoice_number TEXT,
      sale_date TEXT,
      customer_id INTEGER,
      customer_name TEXT,
      payment_method TEXT,
      price_type TEXT,
      total_amount REAL,
      paid_amount REAL,
      change_amount REAL,
      due_date TEXT,
      items_json TEXT,
      sync_status TEXT DEFAULT 'pending',
      error_message TEXT,
      created_at TEXT
    );
  `);
}

async function getDb() {
  if (dbInstance) return dbInstance;
  if (!initPromise) {
    initPromise = (async () => {
      const SQL = await initSqlJs({
        locateFile: () => "/sql-wasm.wasm",
      });
      const savedBytes = await loadBinaryFromIdb();
      const db = savedBytes ? new SQL.Database(new Uint8Array(savedBytes)) : new SQL.Database();
      ensureSchema(db);
      dbInstance = db;
      return db;
    })();
  }
  return initPromise;
}

async function persistDb() {
  if (!dbInstance) return;
  const bytes = dbInstance.export();
  await saveBinaryToIdb(bytes);
}

function queryRows(db, sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

export const offlineDb = {
  async cacheMasterData({ products = [], categories = [], customers = [] }) {
    const db = await getDb();
    db.run("BEGIN TRANSACTION");
    try {
      if (products.length > 0) {
        db.run("DELETE FROM cached_products");
        const stmt = db.prepare(
          `INSERT INTO cached_products (id, sku, barcode, name, category_id, category_name, unit, sell_price, wholesale_price, stock, photo_url, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        const now = new Date().toISOString();
        for (const p of products) {
          stmt.run([
            p.id,
            p.sku || "",
            p.barcode || "",
            p.name || "",
            p.category_id || null,
            p.category_name || "",
            p.unit || "PCS",
            Number(p.sell_price) || 0,
            Number(p.wholesale_price) || 0,
            Number(p.stock) || 0,
            p.photo_url || null,
            now,
          ]);
        }
        stmt.free();
      }

      if (categories.length > 0) {
        db.run("DELETE FROM cached_categories");
        const stmt = db.prepare(`INSERT INTO cached_categories (id, name) VALUES (?, ?)`);
        for (const c of categories) stmt.run([c.id, c.name || ""]);
        stmt.free();
      }

      if (customers.length > 0) {
        db.run("DELETE FROM cached_customers");
        const stmt = db.prepare(`INSERT INTO cached_customers (id, name, phone) VALUES (?, ?, ?)`);
        for (const cu of customers) stmt.run([cu.id, cu.name || "", cu.phone || ""]);
        stmt.free();
      }

      db.run("COMMIT");
      await persistDb();
    } catch (err) {
      db.run("ROLLBACK");
      throw err;
    }
  },

  async getCachedMasterData({ search = "", categoryId = null } = {}) {
    const db = await getDb();
    const conditions = [];
    const params = [];

    if (search.trim()) {
      const q = `%${search.trim().toLowerCase()}%`;
      conditions.push("(LOWER(name) LIKE ? OR LOWER(sku) LIKE ? OR LOWER(barcode) LIKE ?)");
      params.push(q, q, q);
    }
    if (categoryId) {
      conditions.push("category_id = ?");
      params.push(Number(categoryId));
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const products = queryRows(db, `SELECT * FROM cached_products ${where} ORDER BY name ASC`, params);
    const categories = queryRows(db, `SELECT * FROM cached_categories ORDER BY name ASC`);
    const customers = queryRows(db, `SELECT * FROM cached_customers ORDER BY name ASC`);
    return { products, categories, customers };
  },

  async saveOfflineSale(salePayload) {
    const db = await getDb();
    const localId = `OFF-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const invoiceNumber = `OFFLINE-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const saleDate = salePayload.sale_date ? new Date(salePayload.sale_date).toISOString() : new Date().toISOString();
    const dueDate = salePayload.due_date ? new Date(salePayload.due_date).toISOString().slice(0, 10) : null;

    db.run("BEGIN TRANSACTION");
    try {
      db.run(
        `INSERT INTO offline_sales (local_id, invoice_number, sale_date, customer_id, customer_name, payment_method, price_type, total_amount, paid_amount, change_amount, due_date, items_json, sync_status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        [
          localId,
          invoiceNumber,
          saleDate,
          salePayload.customer_id || null,
          salePayload.customer_name || "Umum",
          salePayload.payment_method || "cash",
          salePayload.price_type || "sell",
          Number(salePayload.total_amount) || 0,
          Number(salePayload.paid_amount) || 0,
          Number(salePayload.change_amount) || 0,
          dueDate,
          JSON.stringify(salePayload.items || []),
          new Date().toISOString(),
        ]
      );

      // Deduct cached product stock locally while offline
      for (const item of salePayload.items || []) {
        db.run(
          `UPDATE cached_products SET stock = MAX(0, stock - ?) WHERE id = ?`,
          [Number(item.qty) || 0, Number(item.product_id)]
        );
      }

      db.run("COMMIT");
      await persistDb();
      return { local_id: localId, invoice_number: invoiceNumber, sale_date: saleDate };
    } catch (err) {
      db.run("ROLLBACK");
      throw err;
    }
  },

  async getPendingOfflineSales() {
    const db = await getDb();
    const rows = queryRows(
      db,
      `SELECT * FROM offline_sales WHERE sync_status IN ('pending', 'error') ORDER BY created_at ASC`
    );
    return rows.map((r) => ({
      ...r,
      items: JSON.parse(r.items_json || "[]"),
    }));
  },

  async getOfflineSalesCount() {
    const db = await getDb();
    const rows = queryRows(
      db,
      `SELECT COUNT(*) AS cnt FROM offline_sales WHERE sync_status IN ('pending', 'error')`
    );
    return Number(rows[0]?.cnt || 0);
  },

  async markOfflineSaleSynced(localId) {
    const db = await getDb();
    db.run(`DELETE FROM offline_sales WHERE local_id = ?`, [localId]);
    await persistDb();
  },

  async markOfflineSaleError(localId, errorMessage) {
    const db = await getDb();
    db.run(`UPDATE offline_sales SET sync_status = 'error', error_message = ? WHERE local_id = ?`, [
      errorMessage || "Gagal sinkronisasi",
      localId,
    ]);
    await persistDb();
  },
};
