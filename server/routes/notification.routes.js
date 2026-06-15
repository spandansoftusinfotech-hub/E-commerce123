'use strict';

const express = require('express');
const db = require('../db');
const { authenticate, authorize } = require('../auth');

const router = express.Router();

// GET /api/notifications — a supplier's messages (newest first).
router.get('/', authenticate, authorize('supplier'), (req, res) => {
  const rows = db
    .prepare('SELECT * FROM notifications WHERE supplier_id = ? ORDER BY created_at DESC')
    .all(req.user.id);
  const unread = rows.filter((n) => !n.is_read).length;
  res.json({ notifications: rows, unread });
});

// PUT /api/notifications/:id/read — mark one as read.
router.put('/:id/read', authenticate, authorize('supplier'), (req, res) => {
  const note = db.prepare('SELECT * FROM notifications WHERE id = ?').get(req.params.id);
  if (!note || note.supplier_id !== req.user.id) {
    return res.status(404).json({ error: 'Notification not found.' });
  }
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(note.id);
  res.json({ ok: true });
});

// PUT /api/notifications/read-all — mark all as read.
router.put('/read-all', authenticate, authorize('supplier'), (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE supplier_id = ?').run(req.user.id);
  res.json({ ok: true });
});

module.exports = router;
