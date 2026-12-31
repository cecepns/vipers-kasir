-- ============================================================
-- Vipers Kasir - Complete MySQL Database Schema & Sample Data
-- ============================================================

CREATE DATABASE IF NOT EXISTS `vipers_kasir`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `vipers_kasir`;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `stock_opname_items`;
DROP TABLE IF EXISTS `stock_opnames`;
DROP TABLE IF EXISTS `cash_transactions`;
DROP TABLE IF EXISTS `debt_payments`;
DROP TABLE IF EXISTS `purchase_items`;
DROP TABLE IF EXISTS `purchases`;
DROP TABLE IF EXISTS `sale_items`;
DROP TABLE IF EXISTS `sales`;
DROP TABLE IF EXISTS `stock_movements`;
DROP TABLE IF EXISTS `stock_batches`;
DROP TABLE IF EXISTS `products`;
DROP TABLE IF EXISTS `categories`;
DROP TABLE IF EXISTS `suppliers`;
DROP TABLE IF EXISTS `customers`;
DROP TABLE IF EXISTS `store_settings`;
DROP TABLE IF EXISTS `users`;

SET FOREIGN_KEY_CHECKS = 1;

-- 1. Users
CREATE TABLE `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `username` VARCHAR(50) NOT NULL UNIQUE,
  `email` VARCHAR(120) DEFAULT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `pin_hash` VARCHAR(255) DEFAULT NULL,
  `role` ENUM('owner', 'admin', 'kasir') NOT NULL DEFAULT 'kasir',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Store Settings
CREATE TABLE `store_settings` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `store_name` VARCHAR(120) NOT NULL DEFAULT 'Vipers Kasir',
  `store_address` VARCHAR(255) DEFAULT 'Jl. Merdeka No. 10, Jakarta',
  `store_phone` VARCHAR(30) DEFAULT '081234567890',
  `monthly_revenue_target` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `initial_cash_recorded` TINYINT(1) NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Categories
CREATE TABLE `categories` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(80) NOT NULL UNIQUE,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Products
CREATE TABLE `products` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `sku` VARCHAR(60) NOT NULL UNIQUE,
  `barcode` VARCHAR(80) DEFAULT NULL,
  `name` VARCHAR(150) NOT NULL,
  `category_id` INT UNSIGNED DEFAULT NULL,
  `unit` VARCHAR(30) NOT NULL DEFAULT 'PCS',
  `min_stock` INT NOT NULL DEFAULT 10,
  `buy_price` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `sell_price` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `wholesale_price` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `photo_url` VARCHAR(255) DEFAULT NULL,
  `entry_date` DATE NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `deleted_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_products_name` (`name`),
  INDEX `idx_products_sku` (`sku`),
  INDEX `idx_products_deleted` (`deleted_at`),
  CONSTRAINT `fk_products_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Customers
CREATE TABLE `customers` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `phone` VARCHAR(30) DEFAULT NULL,
  `address` VARCHAR(255) DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `deleted_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Suppliers
CREATE TABLE `suppliers` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `phone` VARCHAR(30) DEFAULT NULL,
  `address` VARCHAR(255) DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `deleted_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Purchases
CREATE TABLE `purchases` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `purchase_number` VARCHAR(40) NOT NULL UNIQUE,
  `purchase_date` DATETIME NOT NULL,
  `supplier_id` INT UNSIGNED DEFAULT NULL,
  `user_id` INT UNSIGNED DEFAULT NULL,
  `payment_method` ENUM('cash', 'transfer', 'hutang') NOT NULL DEFAULT 'cash',
  `total_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `paid_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `status` ENUM('lunas', 'belum_lunas') NOT NULL DEFAULT 'lunas',
  `due_date` DATE DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `deleted_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_purchases_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_purchases_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Purchase Items
CREATE TABLE `purchase_items` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `purchase_id` INT UNSIGNED NOT NULL,
  `product_id` INT UNSIGNED NOT NULL,
  `product_name` VARCHAR(150) NOT NULL,
  `unit` VARCHAR(30) NOT NULL,
  `qty` INT NOT NULL,
  `buy_price` DECIMAL(15,2) NOT NULL,
  `subtotal` DECIMAL(15,2) NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_purchase_items_purchase` FOREIGN KEY (`purchase_id`) REFERENCES `purchases` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_purchase_items_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Stock Batches (FIFO)
CREATE TABLE `stock_batches` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id` INT UNSIGNED NOT NULL,
  `batch_code` VARCHAR(60) NOT NULL,
  `purchase_id` INT UNSIGNED DEFAULT NULL,
  `entry_date` DATE NOT NULL,
  `initial_qty` INT NOT NULL DEFAULT 0,
  `remaining_qty` INT NOT NULL DEFAULT 0,
  `buy_price` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `notes` VARCHAR(255) DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_batches_fifo` (`product_id`, `entry_date`, `id`),
  CONSTRAINT `fk_batches_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_batches_purchase` FOREIGN KEY (`purchase_id`) REFERENCES `purchases` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Stock Movements (Kartu Stok)
CREATE TABLE `stock_movements` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id` INT UNSIGNED NOT NULL,
  `batch_id` INT UNSIGNED DEFAULT NULL,
  `type` ENUM('in', 'out', 'sale', 'sale_cancel', 'purchase', 'opname', 'adjustment') NOT NULL,
  `reference_code` VARCHAR(60) DEFAULT NULL,
  `qty_change` INT NOT NULL,
  `balance_after` INT NOT NULL DEFAULT 0,
  `movement_date` DATETIME NOT NULL,
  `notes` VARCHAR(255) DEFAULT NULL,
  `created_by` INT UNSIGNED DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_movements_product_date` (`product_id`, `movement_date`),
  CONSTRAINT `fk_movements_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_movements_batch` FOREIGN KEY (`batch_id`) REFERENCES `stock_batches` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Sales
CREATE TABLE `sales` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `invoice_number` VARCHAR(40) NOT NULL UNIQUE,
  `sale_date` DATETIME NOT NULL,
  `customer_id` INT UNSIGNED DEFAULT NULL,
  `user_id` INT UNSIGNED DEFAULT NULL,
  `payment_method` ENUM('cash', 'transfer', 'qris', 'debit', 'piutang') NOT NULL DEFAULT 'cash',
  `price_type` ENUM('sell', 'wholesale') NOT NULL DEFAULT 'sell',
  `subtotal` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `discount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `total_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `paid_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `change_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `total_hpp` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `status` ENUM('lunas', 'belum_lunas') NOT NULL DEFAULT 'lunas',
  `due_date` DATE DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `deleted_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_sales_date` (`sale_date`),
  INDEX `idx_sales_status` (`status`),
  CONSTRAINT `fk_sales_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_sales_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Sale Items
CREATE TABLE `sale_items` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `sale_id` INT UNSIGNED NOT NULL,
  `product_id` INT UNSIGNED NOT NULL,
  `product_name` VARCHAR(150) NOT NULL,
  `unit` VARCHAR(30) NOT NULL,
  `qty` INT NOT NULL,
  `price_type` ENUM('sell', 'wholesale') NOT NULL DEFAULT 'sell',
  `unit_price` DECIMAL(15,2) NOT NULL,
  `hpp_per_unit` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `subtotal` DECIMAL(15,2) NOT NULL,
  `total_hpp` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_sale_items_sale` FOREIGN KEY (`sale_id`) REFERENCES `sales` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sale_items_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Debt Payments (Piutang & Hutang)
CREATE TABLE `debt_payments` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `payment_number` VARCHAR(40) NOT NULL UNIQUE,
  `type` ENUM('piutang', 'hutang') NOT NULL,
  `reference_id` INT UNSIGNED NOT NULL,
  `payment_date` DATETIME NOT NULL,
  `payment_method` ENUM('cash', 'transfer', 'qris', 'debit') NOT NULL DEFAULT 'cash',
  `amount` DECIMAL(15,2) NOT NULL,
  `notes` VARCHAR(255) DEFAULT NULL,
  `created_by` INT UNSIGNED DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_debt_payments_ref` (`type`, `reference_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. Cash Transactions (Kas & Bank)
CREATE TABLE `cash_transactions` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `transaction_number` VARCHAR(40) NOT NULL UNIQUE,
  `transaction_date` DATETIME NOT NULL,
  `type` ENUM('in', 'out') NOT NULL,
  `category` ENUM('saldo_awal', 'modal', 'biaya', 'prive', 'penjualan', 'pembelian', 'pembayaran_piutang', 'pembayaran_hutang', 'lainnya') NOT NULL DEFAULT 'lainnya',
  `amount` DECIMAL(15,2) NOT NULL,
  `payment_method` VARCHAR(30) DEFAULT 'Cash',
  `reference_code` VARCHAR(60) DEFAULT NULL,
  `description` VARCHAR(255) DEFAULT NULL,
  `deleted_at` DATETIME DEFAULT NULL,
  `created_by` INT UNSIGNED DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_cash_date` (`transaction_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. Stock Opnames
CREATE TABLE `stock_opnames` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `opname_number` VARCHAR(40) NOT NULL UNIQUE,
  `opname_date` DATETIME NOT NULL,
  `notes` VARCHAR(255) DEFAULT NULL,
  `created_by` INT UNSIGNED DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. Stock Opname Items
CREATE TABLE `stock_opname_items` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `opname_id` INT UNSIGNED NOT NULL,
  `product_id` INT UNSIGNED NOT NULL,
  `system_stock` INT NOT NULL,
  `physical_stock` INT NOT NULL,
  `difference` INT NOT NULL,
  `notes` VARCHAR(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_opname_items_opname` FOREIGN KEY (`opname_id`) REFERENCES `stock_opnames` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_opname_items_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- SAMPLE DATA
-- ============================================================

-- Default Users (password: password123, PIN: 123456)
INSERT INTO `users` (`id`, `name`, `username`, `email`, `password_hash`, `pin_hash`, `role`, `is_active`) VALUES
(1, 'Pemilik', 'owner', 'owner@viperskasir.id', '$2a$10$FLznat7E8b1PoScwVRP0N.R2bbqYscUTa9UC5Lp5u7UdyimGWAscG', '$2a$10$nVBfPw9JVVl06vkisydVhOQwkEh.HqipXpCDIDIfB1W8nW2GdmgRu', 'owner', 1),
(2, 'Kasir 1', 'kasir1', 'kasir1@viperskasir.id', '$2a$10$FLznat7E8b1PoScwVRP0N.R2bbqYscUTa9UC5Lp5u7UdyimGWAscG', '$2a$10$nVBfPw9JVVl06vkisydVhOQwkEh.HqipXpCDIDIfB1W8nW2GdmgRu', 'kasir', 1);

-- Store Settings
INSERT INTO `store_settings` (`id`, `store_name`, `store_address`, `store_phone`, `monthly_revenue_target`, `initial_cash_recorded`) VALUES
(1, 'Vipers Kasir Mart', 'Jl. Raya Utama No. 88, Bandung', '081234567890', 50000000.00, 1);

-- Categories
INSERT INTO `categories` (`id`, `name`) VALUES
(1, 'Sembako'),
(2, 'Minuman'),
(3, 'Makanan Ringan'),
(4, 'Kebutuhan Rumah');

-- Products
INSERT INTO `products` (`id`, `sku`, `barcode`, `name`, `category_id`, `unit`, `min_stock`, `buy_price`, `sell_price`, `wholesale_price`, `entry_date`, `is_active`) VALUES
(1, 'BRG00001', '899100110001', 'Minyak Rose Brand 1L', 1, 'CTN', 10, 200000.00, 250000.00, 240000.00, DATE_SUB(CURDATE(), INTERVAL 60 DAY), 1),
(2, 'BRG00002', '899100110002', 'Gula Pasir Gulaku 1Kg', 1, 'PCS', 20, 13800.00, 16000.00, 15000.00, DATE_SUB(CURDATE(), INTERVAL 45 DAY), 1),
(3, 'BRG00003', '899100110003', 'Teh Pucuk Harum 350ml', 2, 'DUS', 10, 36000.00, 42000.00, 40000.00, DATE_SUB(CURDATE(), INTERVAL 30 DAY), 1),
(4, 'BRG00004', '899100110004', 'Indomie Goreng', 1, 'DUS', 15, 95000.00, 110000.00, 105000.00, DATE_SUB(CURDATE(), INTERVAL 25 DAY), 1),
(5, 'BRG00005', '899100110005', 'Aqua Galon / Botol 600ml', 2, 'DUS', 8, 42000.00, 50000.00, 47000.00, DATE_SUB(CURDATE(), INTERVAL 15 DAY), 1),
(6, 'BRG00006', '899100110006', 'Beras Premium Ramos 5Kg', 1, 'SAK', 5, 68000.00, 76000.00, 73000.00, DATE_SUB(CURDATE(), INTERVAL 10 DAY), 1);

-- Initial Stock Batches (FIFO)
INSERT INTO `stock_batches` (`id`, `product_id`, `batch_code`, `entry_date`, `initial_qty`, `remaining_qty`, `buy_price`, `notes`) VALUES
(1, 1, 'BATCH-AWAL-001', DATE_SUB(CURDATE(), INTERVAL 60 DAY), 40, 37, 200000.00, 'Stok Awal'),
(2, 2, 'BATCH-AWAL-002', DATE_SUB(CURDATE(), INTERVAL 45 DAY), 80, 57, 13800.00, 'Stok Awal'),
(3, 3, 'BATCH-AWAL-003', DATE_SUB(CURDATE(), INTERVAL 30 DAY), 30, 30, 36000.00, 'Stok Awal'),
(4, 4, 'BATCH-AWAL-004', DATE_SUB(CURDATE(), INTERVAL 25 DAY), 40, 33, 95000.00, 'Stok Awal'),
(5, 5, 'BATCH-AWAL-005', DATE_SUB(CURDATE(), INTERVAL 15 DAY), 25, 25, 42000.00, 'Stok Awal'),
(6, 6, 'BATCH-AWAL-006', DATE_SUB(CURDATE(), INTERVAL 10 DAY), 15, 15, 68000.00, 'Stok Awal');

-- Customers
INSERT INTO `customers` (`id`, `name`, `phone`, `address`, `notes`) VALUES
(1, 'Toko ABC', '081298765432', 'Jl. Pasar Baru No. 12', 'Pelanggan grosir langganan'),
(2, 'Warung Berkah', '081355667788', 'Jl. Melati No. 45', 'Pembayaran tempo 30 hari'),
(3, 'Budi Santoso', '085611223344', 'Komplek Griya Asri Blok B2', 'Pelanggan tetap'),
(4, 'Koperasi Maju Jaya', '087788990011', 'Jl. Industri No. 9', 'Belanja bulanan');

-- Suppliers
INSERT INTO `suppliers` (`id`, `name`, `phone`, `address`, `notes`) VALUES
(1, 'PT Sumber Makmur Sembako', '022-7654321', 'Kawasan Pergudangan Soekarno Hatta', 'Distributor utama sembako'),
(2, 'CV Tirta Segar', '022-8765432', 'Jl. Industri Barat No. 18', 'Distributor minuman kemasan');

-- Sample Sales (Today & Previous Days)
INSERT INTO `sales` (`id`, `invoice_number`, `sale_date`, `customer_id`, `user_id`, `payment_method`, `price_type`, `subtotal`, `discount`, `total_amount`, `paid_amount`, `change_amount`, `total_hpp`, `status`, `due_date`) VALUES
(1, 'INV-20261230-0001', NOW(), NULL, 1, 'cash', 'sell', 142000.00, 0.00, 142000.00, 150000.00, 8000.00, 122600.00, 'lunas', NULL),
(2, 'INV-20261229-0001', DATE_SUB(NOW(), INTERVAL 1 DAY), 1, '1', 'piutang', 'wholesale', 480000.00, 0.00, 480000.00, 0.00, 0.00, 400000.00, 'belum_lunas', DATE_SUB(CURDATE(), INTERVAL 2 DAY)),
(3, 'INV-20261228-0001', DATE_SUB(NOW(), INTERVAL 2 DAY), 2, '1', 'transfer', 'sell', 220000.00, 0.00, 220000.00, 220000.00, 0.00, 190000.00, 'lunas', NULL);

INSERT INTO `sale_items` (`sale_id`, `product_id`, `product_name`, `unit`, `qty`, `price_type`, `unit_price`, `hpp_per_unit`, `subtotal`, `total_hpp`) VALUES
(1, 2, 'Gula Pasir Gulaku 1Kg', 'PCS', 2, 'sell', 16000.00, 13800.00, 32000.00, 27600.00),
(1, 4, 'Indomie Goreng', 'DUS', 1, 'sell', 110000.00, 95000.00, 110000.00, 95000.00),
(2, 1, 'Minyak Rose Brand 1L', 'CTN', 2, 'wholesale', 240000.00, 200000.00, 480000.00, 400000.00),
(3, 4, 'Indomie Goreng', 'DUS', 2, 'sell', 110000.00, 95000.00, 220000.00, 190000.00);

-- Sample Cash Transactions
INSERT INTO `cash_transactions` (`transaction_number`, `transaction_date`, `type`, `category`, `amount`, `payment_method`, `reference_code`, `description`, `created_by`) VALUES
('KAS-20261201-0001', DATE_SUB(NOW(), INTERVAL 29 DAY), 'in', 'saldo_awal', 5000000.00, 'Cash', NULL, 'Saldo awal kas laci & rekening', 1),
('KAS-20261228-0001', DATE_SUB(NOW(), INTERVAL 2 DAY), 'in', 'penjualan', 220000.00, 'Transfer', 'INV-20261228-0001', 'Penjualan INV-20261228-0001', 1),
('KAS-20261230-0001', NOW(), 'in', 'penjualan', 142000.00, 'Cash', 'INV-20261230-0001', 'Penjualan INV-20261230-0001', 1),
('KAS-20261230-0002', NOW(), 'out', 'biaya', 75000.00, 'Cash', NULL, 'Biaya listrik & plastik kemasan', 1);
