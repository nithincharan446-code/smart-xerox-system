import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';

const dataDir = path.resolve('./data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'smart_xerox.db');

const db = new DatabaseSync(dbPath);

export async function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS upload_sessions (
      id TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      copies INTEGER NOT NULL DEFAULT 1,
      color_mode TEXT NOT NULL,
      paper_size TEXT NOT NULL,
      sides TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      print_job_id TEXT NULL,
      branch_id TEXT DEFAULT 'b1',
      scheduled_at TEXT NULL,
      print_mode TEXT DEFAULT 'standard',
      assigned_staff_id TEXT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS branches (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      location TEXT NOT NULL,
      status TEXT DEFAULT 'active'
    );
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      branch_id TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      amount REAL NOT NULL,
      notes TEXT,
      date TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS printer_supplies (
      id TEXT PRIMARY KEY,
      printer_name TEXT NOT NULL,
      paper_stock INTEGER DEFAULT 500,
      toner_level INTEGER DEFAULT 85,
      branch_id TEXT DEFAULT 'b1'
    );
    CREATE TABLE IF NOT EXISTS feedback (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      rating INTEGER NOT NULL,
      comment TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Safely alter existing orders table to add new columns if upgrading
  try { db.exec("ALTER TABLE orders ADD COLUMN branch_id TEXT DEFAULT 'b1'"); } catch (e) {}
  try { db.exec("ALTER TABLE orders ADD COLUMN scheduled_at TEXT NULL"); } catch (e) {}
  try { db.exec("ALTER TABLE orders ADD COLUMN print_mode TEXT DEFAULT 'standard'"); } catch (e) {}
  try { db.exec("ALTER TABLE orders ADD COLUMN assigned_staff_id TEXT NULL"); } catch (e) {}

  // Seed default branches if empty
  const [bRows] = await pool.query("SELECT COUNT(*) as count FROM branches");
  if (!bRows[0].count) {
    db.exec(`
      INSERT INTO branches (id, name, location, status) VALUES
        ('b1', 'Main Counter Station', 'Central Campus Main Gate', 'active'),
        ('b2', 'Express Digital Hub', 'City Business Center', 'active'),
        ('b3', 'South Campus Annex', 'Engineering Block 3', 'active');
      INSERT INTO employees (id, name, role, branch_id) VALUES
        ('e1', 'Raju Sharma', 'Senior Print Technician', 'b1'),
        ('e2', 'Priya Patel', 'Counter Operator', 'b1'),
        ('e3', 'Vikram Singh', 'Dispatch Specialist', 'b2');
      INSERT INTO printer_supplies (id, printer_name, paper_stock, toner_level, branch_id) VALUES
        ('s1', 'HP LaserJet Pro M28w', 120, 15, 'b1'),
        ('s2', 'Brother HL-L2350DW', 450, 78, 'b1'),
        ('s3', 'Canon PIXMA G3010', 300, 62, 'b2');
      INSERT INTO expenses (id, category, amount, notes, date) VALUES
        ('ex1', 'Paper Reams (A4 80gsm)', 1450.00, 'Purchased 10 boxes A4 paper', CURRENT_TIMESTAMP),
        ('ex2', 'Black Toner Cartridge', 2800.00, 'HP LaserJet Replacement Toner', CURRENT_TIMESTAMP);
    `);
  }
}

export const pool = {
  async query(sql, params = []) {
    let currentSql = sql;
    let currentParams = [...params];

    if (currentSql.includes('DATE_SUB(NOW(), INTERVAL ? HOUR)')) {
      const hours = currentParams[0];
      const cutoff = new Date(Date.now() - hours * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
      currentSql = currentSql.replace('DATE_SUB(NOW(), INTERVAL ? HOUR)', '?');
      currentParams = [cutoff];
    }

    currentSql = currentSql
      .replace(/DATE_ADD\(NOW\(\),\s*INTERVAL\s+(\d+)\s+MINUTE\)/gi, "datetime('now', '+$1 minutes')")
      .replace(/\bNOW\(\)/gi, "datetime('now')")
      .replace(/ON UPDATE CURRENT_TIMESTAMP/gi, "");

    const trimmed = currentSql.trim().toUpperCase();
    const stmt = db.prepare(currentSql);

    if (trimmed.startsWith('SELECT') || trimmed.startsWith('PRAGMA') || trimmed.startsWith('WITH')) {
      const rows = stmt.all(...currentParams);
      return [rows];
    } else {
      const result = stmt.run(...currentParams);
      return [{ affectedRows: result.changes, insertId: result.lastInsertRowid }];
    }
  }
};
