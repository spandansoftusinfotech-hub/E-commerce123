'use strict';

const express = require('express');
const db = require('../db');
const { authenticate, authorize } = require('../auth');

const router = express.Router();

// GET /api/products — anyone logged in can browse the catalog.
// Suppliers can pass ?mine=1 to see only their own products.
router.get('/', authenticate, (req, res) => {
  let rows;
  if (req.query.mine === '1' && req.user.role === 'supplier') {
    rows = db
      .prepare(`SELECT p.*, u.name AS supplier_name
                FROM products p JOIN users u ON u.id = p.supplier_id
                WHERE p.supplier_id = ? ORDER BY p.created_at DESC`)
      .all(req.user.id);
  } else {
    rows = db
      .prepare(`SELECT p.*, u.name AS supplier_name
                FROM products p JOIN users u ON u.id = p.supplier_id
                ORDER BY p.created_at DESC`)
      .all();
  }
  res.json({ products: rows });
});

// POST /api/products — only suppliers (or admin) can add products.
router.post('/', authenticate, authorize('supplier', 'admin'), (req, res) => {
  const { name, description, price, stock } = req.body || {};
  if (!name || price == null) {
    return res.status(400).json({ error: 'Product name and price are required.' });
  }

  // A supplier always owns the product they create. Admin can pass supplier_id.
  const supplier_id =
    req.user.role === 'admin' && req.body.supplier_id ? req.body.supplier_id : req.user.id;

  const info = db
    .prepare(
      'INSERT INTO products (name, description, price, stock, supplier_id) VALUES (?, ?, ?, ?, ?)'
    )
    .run(name, description || '', Number(price), Number(stock) || 0, supplier_id);

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ product });
});

// PUT /api/products/:id — owner supplier or admin.
router.put('/:id', authenticate, authorize('supplier', 'admin'), (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  if (req.user.role !== 'admin' && product.supplier_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only edit your own products.' });
  }

  const { name, description, price, stock } = req.body || {};
  db.prepare(
    'UPDATE products SET name = ?, description = ?, price = ?, stock = ? WHERE id = ?'
  ).run(
    name ?? product.name,
    description ?? product.description,
    price != null ? Number(price) : product.price,
    stock != null ? Number(stock) : product.stock,
    product.id
  );

  res.json({ product: db.prepare('SELECT * FROM products WHERE id = ?').get(product.id) });
});

// DELETE /api/products/:id — owner supplier or admin.
router.delete('/:id', authenticate, authorize('supplier', 'admin'), (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  if (req.user.role !== 'admin' && product.supplier_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only delete your own products.' });
  }
  db.prepare('DELETE FROM products WHERE id = ?').run(product.id);
  res.json({ ok: true });
});

module.exports = router;
