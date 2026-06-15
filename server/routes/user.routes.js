'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { authenticate, authorize } = require('../auth');
const { publicUser } = require('./auth.routes');

const router = express.Router();

// Everything here is admin-only.

// GET /api/users — list all users (optionally filter by ?role=).
router.get('/', authenticate, authorize('admin'), (req, res) => {
  let rows;
  if (req.query.role) {
    rows = db.prepare('SELECT * FROM users WHERE role = ? ORDER BY created_at DESC').all(req.query.role);
  } else {
    rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all();
  }
  res.json({ users: rows.map(publicUser) });
});

// POST /api/users — admin creates a user with any role (including admin/supplier).
router.post('/', authenticate, authorize('admin'), (req, res) => {
  const { name, email, password, role } = req.body || {};
  if (!name || !email || !password || !role) {
    return res.status(400).json({ error: 'name, email, password and role are required.' });
  }
  if (!['admin', 'client', 'supplier'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role.' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(409).json({ error: 'Email already in use.' });

  const password_hash = bcrypt.hashSync(String(password), 10);
  const info = db
    .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(name, email, password_hash, role);
  res.status(201).json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid)) });
});

// DELETE /api/users/:id — admin removes a user (cannot delete themselves).
router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own admin account.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ ok: true });
});

module.exports = router;
