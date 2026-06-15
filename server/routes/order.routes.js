'use strict';

const express = require('express');
const db = require('../db');
const { authenticate, authorize } = require('../auth');

const router = express.Router();

// ---------------------------------------------------------------------------
// Serializers — these decide WHAT each role is allowed to see about an order.
// This is where the rule "supplier sees the order but NOT the client's private
// profile" is enforced.
// ---------------------------------------------------------------------------

// Full view for the client who owns the order and for admins.
function orderForOwnerOrAdmin(order) {
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  const client = db.prepare('SELECT id, name, email, phone, address FROM users WHERE id = ?').get(order.client_id);
  return {
    id: order.id,
    status: order.status,
    total: order.total,
    created_at: order.created_at,
    client, // full customer details
    items,
  };
}

// Restricted view for a supplier: only THEIR items, and the customer is
// reduced to an anonymous reference. No name, email, phone or address.
function orderForSupplier(order, supplierId) {
  const items = db
    .prepare('SELECT id, product_id, product_name, quantity, price FROM order_items WHERE order_id = ? AND supplier_id = ?')
    .all(order.id, supplierId);
  if (items.length === 0) return null; // nothing of theirs in this order

  return {
    id: order.id,
    status: order.status,
    created_at: order.created_at,
    // Private profile is intentionally hidden. Supplier only gets an anonymous tag.
    customer: `Customer #${order.client_id}`,
    items,
    subtotal: items.reduce((sum, it) => sum + it.price * it.quantity, 0),
  };
}

// ---------------------------------------------------------------------------
// POST /api/orders — a client places an order.
// Body: { items: [{ product_id, quantity }] }
// Side effect: each supplier whose product was ordered gets a notification.
// ---------------------------------------------------------------------------
router.post('/', authenticate, authorize('client'), (req, res) => {
  const items = (req.body && req.body.items) || [];
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Your cart is empty.' });
  }

  // Run everything in a transaction so an order is all-or-nothing.
  const placeOrder = db.transaction(() => {
    const orderInfo = db
      .prepare('INSERT INTO orders (client_id, status, total) VALUES (?, ?, ?)')
      .run(req.user.id, 'pending', 0);
    const orderId = orderInfo.lastInsertRowid;

    let total = 0;
    const suppliersInvolved = new Set();

    for (const line of items) {
      const product = db.prepare('SELECT * FROM products WHERE id = ?').get(line.product_id);
      if (!product) {
        throw new Error(`Product ${line.product_id} no longer exists.`);
      }
      const qty = Math.max(1, parseInt(line.quantity, 10) || 1);
      if (product.stock < qty) {
        throw new Error(`Not enough stock for "${product.name}".`);
      }

      db.prepare(
        `INSERT INTO order_items (order_id, product_id, supplier_id, product_name, quantity, price)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(orderId, product.id, product.supplier_id, product.name, qty, product.price);

      db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(qty, product.id);

      total += product.price * qty;
      suppliersInvolved.add(product.supplier_id);
    }

    db.prepare('UPDATE orders SET total = ? WHERE id = ?').run(total, orderId);

    // Notify each involved supplier — WITHOUT leaking who the client is.
    const insertNote = db.prepare(
      'INSERT INTO notifications (supplier_id, order_id, message) VALUES (?, ?, ?)'
    );
    for (const supplierId of suppliersInvolved) {
      const theirItems = db
        .prepare('SELECT product_name, quantity FROM order_items WHERE order_id = ? AND supplier_id = ?')
        .all(orderId, supplierId);
      const summary = theirItems.map((i) => `${i.quantity} × ${i.product_name}`).join(', ');
      insertNote.run(supplierId, orderId, `New order #${orderId}: ${summary}`);
    }

    return orderId;
  });

  try {
    const orderId = placeOrder();
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    res.status(201).json({ order: orderForOwnerOrAdmin(order) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// GET /api/orders — role-aware listing.
//   client   -> their own orders (full detail)
//   supplier -> orders containing their products (client hidden). ?day=today filter.
//   admin    -> every order (full detail)
// ---------------------------------------------------------------------------
router.get('/', authenticate, (req, res) => {
  if (req.user.role === 'client') {
    const orders = db
      .prepare('SELECT * FROM orders WHERE client_id = ? ORDER BY created_at DESC')
      .all(req.user.id);
    return res.json({ orders: orders.map(orderForOwnerOrAdmin) });
  }

  if (req.user.role === 'admin') {
    const orders = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
    return res.json({ orders: orders.map(orderForOwnerOrAdmin) });
  }

  // supplier
  let sql = `SELECT DISTINCT o.* FROM orders o
             JOIN order_items oi ON oi.order_id = o.id
             WHERE oi.supplier_id = ?`;
  const params = [req.user.id];

  if (req.query.day === 'today') {
    sql += " AND date(o.created_at) = date('now')";
  }
  sql += ' ORDER BY o.created_at DESC';

  const orders = db.prepare(sql).all(...params);
  const visible = orders.map((o) => orderForSupplier(o, req.user.id)).filter(Boolean);
  return res.json({ orders: visible });
});

// ---------------------------------------------------------------------------
// PUT /api/orders/:id/status — supplier (for orders with their items) or admin.
// ---------------------------------------------------------------------------
router.put('/:id/status', authenticate, authorize('supplier', 'admin'), (req, res) => {
  const { status } = req.body || {};
  const allowed = ['pending', 'accepted', 'shipped', 'delivered', 'cancelled'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' });
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  if (req.user.role === 'supplier') {
    const owns = db
      .prepare('SELECT 1 FROM order_items WHERE order_id = ? AND supplier_id = ? LIMIT 1')
      .get(order.id, req.user.id);
    if (!owns) {
      return res.status(403).json({ error: 'This order does not contain your products.' });
    }
  }

  db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, order.id);
  res.json({ ok: true, status });
});

module.exports = router;
