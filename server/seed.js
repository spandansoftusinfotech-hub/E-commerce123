'use strict';

const bcrypt = require('bcryptjs');
const db = require('./db');

// ---------------------------------------------------------------------------
// Demo data. 5 products — each one owned by a DIFFERENT supplier.
// Edit this list to change names, emails, passwords, prices or stock.
// ---------------------------------------------------------------------------
const SUPPLIERS = [
  {
    name: 'CleanHome Supplies',
    email: 'supplier1@shop.com',
    password: 'supplier123',
    phone: '555-0101',
    address: 'Warehouse 1, Industrial Rd',
    product: { name: 'Vacuum Cleaner', description: '1600W bagless vacuum cleaner', price: 129.99, stock: 15 },
  },
  {
    name: 'Relax Care',
    email: 'supplier2@shop.com',
    password: 'supplier123',
    phone: '555-0102',
    address: 'Unit 2, Wellness Park',
    product: { name: 'Butterfly Massager', description: 'Handheld vibration body massager', price: 24.99, stock: 40 },
  },
  {
    name: 'GripTech',
    email: 'supplier3@shop.com',
    password: 'supplier123',
    phone: '555-0103',
    address: 'Shop 3, Tech Market',
    product: { name: 'Mobile Holder', description: 'Adjustable car & desk phone holder', price: 9.99, stock: 100 },
  },
  {
    name: 'PadWorld',
    email: 'supplier4@shop.com',
    password: 'supplier123',
    phone: '555-0104',
    address: 'Block 4, Trade Center',
    product: { name: 'Mobile Pad', description: '10W wireless charging pad for phones', price: 14.5, stock: 60 },
  },
  {
    name: 'FreshDrive',
    email: 'supplier5@shop.com',
    password: 'supplier123',
    phone: '555-0105',
    address: 'Stall 5, Auto Bazaar',
    product: { name: 'Car Air Freshener', description: 'Long-lasting car perfume diffuser', price: 5.99, stock: 200 },
  },
];

// Create demo data only if there are no users yet. Safe to run repeatedly.
function ensureSeed() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (count > 0) return;

  console.log('  Seeding demo accounts and products...');

  const hash = (pw) => bcrypt.hashSync(pw, 10);
  const insertUser = db.prepare(
    'INSERT INTO users (name, email, password_hash, role, phone, address) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const insertProduct = db.prepare(
    'INSERT INTO products (name, description, price, stock, supplier_id) VALUES (?, ?, ?, ?, ?)'
  );

  // Admin and one client.
  insertUser.run('Site Admin', 'admin@shop.com', hash('admin123'), 'admin', null, null);
  insertUser.run('Jane Client', 'client@shop.com', hash('client123'), 'client', '555-0300', '42 Main Street, Apt 5');

  // Each supplier + their single product.
  for (const s of SUPPLIERS) {
    const supplierId = insertUser.run(s.name, s.email, hash(s.password), 'supplier', s.phone, s.address).lastInsertRowid;
    insertProduct.run(s.product.name, s.product.description, s.product.price, s.product.stock, supplierId);
  }

  console.log('  Demo accounts:');
  console.log('    admin    -> admin@shop.com / admin123');
  console.log('    client   -> client@shop.com / client123');
  for (const s of SUPPLIERS) {
    console.log(`    supplier -> ${s.email} / ${s.password}   (${s.name} — ${s.product.name})`);
  }
}

// Allow running directly: `npm run seed`
if (require.main === module) {
  ensureSeed();
  console.log('  Done.');
}

module.exports = { ensureSeed };
