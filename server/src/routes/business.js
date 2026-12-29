import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { pool } from '../db.js';
import { requireOwner } from '../middleware/auth.js';

const router = Router();

// Public: Get list of branches
router.get('/branches', async (req, res, next) => {
  try {
    const [branches] = await pool.query("SELECT * FROM branches WHERE status='active' ORDER BY name ASC");
    res.json({ branches });
  } catch (e) {
    next(e);
  }
});

// Protected Owner Routes
router.use(requireOwner);

// Manage Employees
router.get('/employees', async (req, res, next) => {
  try {
    const [employees] = await pool.query('SELECT e.*, b.name as branchName FROM employees e LEFT JOIN branches b ON e.branch_id = b.id');
    res.json({ employees });
  } catch (e) {
    next(e);
  }
});

router.post('/employees', async (req, res, next) => {
  try {
    const { name, role, branchId = 'b1' } = req.body;
    const id = uuid();
    await pool.query('INSERT INTO employees (id, name, role, branch_id) VALUES (?, ?, ?, ?)', [id, name, role, branchId]);
    res.status(201).json({ ok: true, employee: { id, name, role, branchId } });
  } catch (e) {
    next(e);
  }
});

// Manage Expenses
router.get('/expenses', async (req, res, next) => {
  try {
    const [expenses] = await pool.query('SELECT * FROM expenses ORDER BY date DESC LIMIT 100');
    res.json({ expenses });
  } catch (e) {
    next(e);
  }
});

router.post('/expenses', async (req, res, next) => {
  try {
    const { category, amount, notes = '' } = req.body;
    const id = uuid();
    await pool.query('INSERT INTO expenses (id, category, amount, notes) VALUES (?, ?, ?, ?)', [id, category, Number(amount) || 0, notes]);
    res.status(201).json({ ok: true, expense: { id, category, amount, notes } });
  } catch (e) {
    next(e);
  }
});

// Manage Printer Supplies (Paper & Toner)
router.get('/supplies', async (req, res, next) => {
  try {
    const [supplies] = await pool.query('SELECT * FROM printer_supplies');
    res.json({ supplies });
  } catch (e) {
    next(e);
  }
});

router.patch('/supplies/:id', async (req, res, next) => {
  try {
    const { paperStock, tonerLevel } = req.body;
    await pool.query('UPDATE printer_supplies SET paper_stock = ?, toner_level = ? WHERE id = ?', [Number(paperStock), Number(tonerLevel), req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
