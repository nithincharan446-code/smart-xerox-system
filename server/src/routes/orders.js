import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { v4 as uuid } from 'uuid';
import { pool } from '../db.js';
import { requireOwner } from '../middleware/auth.js';

const router = Router();
const dir = path.resolve(process.env.UPLOAD_DIR || './uploads');
fs.mkdirSync(dir, { recursive: true });

const allowed = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, dir),
  filename: (req, file, cb) => cb(null, `${uuid()}${path.extname(file.originalname).toLowerCase()}`)
});

const upload = multer({
  storage,
  limits: { fileSize: Number(process.env.MAX_FILE_MB || 20) * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => allowed.has(file.mimetype) ? cb(null, true) : cb(new Error('Only PDF, JPG and PNG files are allowed'))
});

router.post('/', upload.single('document'), async (req, res, next) => {
  try {
    const { sessionId, copies = 1, colorMode = 'Black & White', paperSize = 'A4', sides = 'Single-sided', branchId = 'b1', scheduledAt = null, printMode = 'standard' } = req.body;
    if (!req.file) return res.status(400).json({ message: 'Select a document' });

    const [sessions] = await pool.query('SELECT id FROM upload_sessions WHERE id=? AND expires_at>NOW()', [sessionId]);
    if (!sessions.length) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ message: 'Upload session expired. Refresh the page and try again.' });
    }

    const id = uuid();
    const c = Math.max(1, Math.min(20, Number(copies) || 1));

    await pool.query(
      'INSERT INTO orders (id, session_id, original_name, stored_name, mime_type, file_size, copies, color_mode, paper_size, sides, branch_id, scheduled_at, print_mode) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      [
        id, sessionId, path.basename(req.file.originalname).slice(0, 255),
        req.file.filename, req.file.mimetype, req.file.size, c,
        ['Color', 'Black & White'].includes(colorMode) ? colorMode : 'Black & White',
        ['A4', 'A3', 'Letter', 'Legal'].includes(paperSize) ? paperSize : 'A4',
        ['Single-sided', 'Double-sided'].includes(sides) ? sides : 'Single-sided',
        branchId, scheduledAt || null, printMode
      ]
    );

    req.io.emit('order:new', { id, branchId });
    res.status(201).json({ order: { id, status: 'pending', originalName: req.file.originalname, printMode } });
  } catch (e) {
    next(e);
  }
});

router.get('/', requireOwner, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, original_name AS originalName, file_size AS fileSize, copies, color_mode AS colorMode, paper_size AS paperSize, sides, status, branch_id AS branchId, scheduled_at AS scheduledAt, print_mode AS printMode, assigned_staff_id AS assignedStaffId, created_at AS createdAt FROM orders ORDER BY created_at DESC LIMIT 200'
    );
    res.json({ orders: rows.map(x => ({ ...x, sizeLabel: `${(x.fileSize / 1024 / 1024).toFixed(2)} MB` })) });
  } catch (e) {
    next(e);
  }
});

router.get('/track/:id', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT o.id, o.original_name AS originalName, o.status, o.created_at AS createdAt, o.copies, o.color_mode AS colorMode, o.paper_size AS paperSize, o.sides, o.print_mode AS printMode, b.name AS branchName FROM orders o LEFT JOIN branches b ON o.branch_id = b.id WHERE o.id=?',
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ message: 'Order not found' });

    const [qRows] = await pool.query("SELECT COUNT(*) AS position FROM orders WHERE status IN ('pending', 'approved', 'queued') AND created_at < (SELECT created_at FROM orders WHERE id=?)", [req.params.id]);
    const queuePosition = (rows[0].status === 'completed' || rows[0].status === 'rejected' || rows[0].status === 'failed') ? 0 : Number(qRows[0].position || 0) + 1;

    res.json({ order: { ...rows[0], queuePosition } });
  } catch (e) {
    next(e);
  }
});

router.patch('/:id/settings', requireOwner, async (req, res, next) => {
  try {
    const { copies, colorMode, paperSize, sides, printMode } = req.body;
    await pool.query(
      'UPDATE orders SET copies=?, color_mode=?, paper_size=?, sides=?, print_mode=? WHERE id=?',
      [Math.max(1, Number(copies) || 1), colorMode, paperSize, sides, printMode, req.params.id]
    );
    req.io.emit('order:updated', { id: req.params.id });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.get('/:id/receipt', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT o.*, b.name AS branchName, b.location AS branchLocation FROM orders o LEFT JOIN branches b ON o.branch_id = b.id WHERE o.id=?',
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ message: 'Order not found' });
    const order = rows[0];
    const rate = order.color_mode === 'Color' ? 10 : 3;
    const amount = order.copies * rate;

    res.json({
      receipt: {
        receiptNo: `RCT-${order.id.slice(0, 8).toUpperCase()}`,
        orderId: order.id,
        documentName: order.original_name,
        branch: order.branchName || 'Main Counter Station',
        location: order.branchLocation || 'Main Gate',
        copies: order.copies,
        colorMode: order.color_mode,
        paperSize: order.paper_size,
        sides: order.sides,
        status: order.status,
        ratePerCopy: `₹${rate}.00`,
        totalAmount: `₹${amount}.00`,
        date: order.created_at
      }
    });
  } catch (e) {
    next(e);
  }
});

router.post('/feedback', async (req, res, next) => {
  try {
    const { orderId, rating, comment } = req.body;
    if (!orderId || !rating) return res.status(400).json({ message: 'Order ID and rating required' });
    const id = uuid();
    await pool.query('INSERT INTO feedback (id, order_id, rating, comment) VALUES (?, ?, ?, ?)', [id, orderId, Number(rating), comment || '']);
    res.status(201).json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.patch('/:id/assign', requireOwner, async (req, res, next) => {
  try {
    const { staffId } = req.body;
    await pool.query('UPDATE orders SET assigned_staff_id=? WHERE id=?', [staffId, req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.patch('/:id/status', requireOwner, async (req, res, next) => {
  try {
    const allowedStatus = ['approved', 'rejected', 'queued', 'printing', 'completed', 'failed'];
    if (!allowedStatus.includes(req.body.status)) return res.status(400).json({ message: 'Invalid order status' });
    const [r] = await pool.query('UPDATE orders SET status=? WHERE id=?', [req.body.status, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ message: 'Order not found' });
    req.io.emit('order:updated', { id: req.params.id, status: req.body.status });
    res.json({ ok: true, status: req.body.status });
  } catch (e) {
    next(e);
  }
});

router.delete('/:id', requireOwner, async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT stored_name FROM orders WHERE id=?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ message: 'Order not found' });
    await pool.query('DELETE FROM orders WHERE id=?', [req.params.id]);
    const file = path.join(dir, rows[0].stored_name);
    if (fs.existsSync(file)) fs.unlinkSync(file);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.get('/print-jobs', requireOwner, async (req, res, next) => {
  try {
    const [rows] = await pool.query("SELECT id, original_name AS originalName, stored_name AS storedName, mime_type AS mimeType FROM orders WHERE status='queued' ORDER BY created_at ASC LIMIT 10");
    res.json({ jobs: rows });
  } catch (e) {
    next(e);
  }
});

// Serve File Inline for On-Screen Owner View-Only Inspection (No Download)
router.get('/:id/file', requireOwner, async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT stored_name, original_name, mime_type FROM orders WHERE id=?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ message: 'File not found' });
    const filePath = path.join(dir, rows[0].stored_name);
    res.setHeader('Content-Type', rows[0].mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(rows[0].original_name)}"`);
    res.sendFile(filePath);
  } catch (e) {
    next(e);
  }
});

export default router;
