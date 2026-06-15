'use strict';

require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

require('./db'); // initialize database + schema on boot
require('./seed').ensureSeed(); // create demo accounts if the DB is empty

const { router: authRouter } = require('./routes/auth.routes');
const productRouter = require('./routes/product.routes');
const orderRouter = require('./routes/order.routes');
const notificationRouter = require('./routes/notification.routes');
const userRouter = require('./routes/user.routes');

const app = express();
app.use(cors());
app.use(express.json());

// API routes
app.use('/api/auth', authRouter);
app.use('/api/products', productRouter);
app.use('/api/orders', orderRouter);
app.use('/api/notifications', notificationRouter);
app.use('/api/users', userRouter);

app.get('/api/health', (req, res) => res.json({ ok: true }));

// Serve the frontend
app.use(express.static(path.join(__dirname, '..', 'public')));

// Fallback to index.html for any non-API route (simple SPA behaviour).
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// Central error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n  Spandan E-commerce running at http://localhost:${PORT}\n`);
});
