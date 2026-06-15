'use strict';

// ---------------------------------------------------------------------------
// Tiny client-side app. No framework — just fetch + DOM.
// ---------------------------------------------------------------------------

const state = {
  token: localStorage.getItem('token') || null,
  user: JSON.parse(localStorage.getItem('user') || 'null'),
  cart: {}, // productId -> { product, qty }
};

// --- API helper -------------------------------------------------------------
async function api(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

// --- UI helpers -------------------------------------------------------------
const $ = (sel) => document.querySelector(sel);

function toast(msg, isError = false) {
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'toast' + (isError ? ' error' : '');
  setTimeout(() => el.classList.add('hidden'), 2600);
  el.classList.remove('hidden');
}

function badge(status) {
  return `<span class="badge ${status}">${status}</span>`;
}

function money(n) {
  return '$' + Number(n).toFixed(2);
}

function saveSession(token, user) {
  state.token = token;
  state.user = user;
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
}

function clearSession() {
  state.token = null;
  state.user = null;
  state.cart = {};
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

// --- View switching ---------------------------------------------------------
function render() {
  if (state.token && state.user) {
    $('#authView').classList.add('hidden');
    $('#dashView').classList.remove('hidden');
    $('#userBox').classList.remove('hidden');
    $('#userLabel').innerHTML = `${state.user.name} <span class="pill">${state.user.role}</span>`;
    renderDashboard();
  } else {
    $('#authView').classList.remove('hidden');
    $('#dashView').classList.add('hidden');
    $('#userBox').classList.add('hidden');
  }
}

function renderDashboard() {
  if (state.user.role === 'client') return renderClient();
  if (state.user.role === 'supplier') return renderSupplier();
  if (state.user.role === 'admin') return renderAdmin();
}

// --- Auth handlers ----------------------------------------------------------
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const which = tab.dataset.tab;
    $('#loginForm').classList.toggle('hidden', which !== 'login');
    $('#registerForm').classList.toggle('hidden', which !== 'register');
  });
});

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    const data = await api('POST', '/api/auth/login', {
      email: f.email.value,
      password: f.password.value,
    });
    saveSession(data.token, data.user);
    render();
    toast(`Welcome, ${data.user.name}!`);
  } catch (err) {
    toast(err.message, true);
  }
});

$('#registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    const data = await api('POST', '/api/auth/register', {
      name: f.name.value,
      email: f.email.value,
      password: f.password.value,
      role: f.role.value,
    });
    saveSession(data.token, data.user);
    render();
    toast('Account created!');
  } catch (err) {
    toast(err.message, true);
  }
});

$('#logoutBtn').addEventListener('click', () => {
  clearSession();
  render();
});

// ===========================================================================
// CLIENT DASHBOARD
// ===========================================================================
async function renderClient() {
  const root = $('#dashContent');
  root.innerHTML = `
    <div class="tabbar">
      <button data-v="shop" class="active">🛍️ Shop</button>
      <button data-v="orders">📦 My Orders</button>
      <button data-v="profile">👤 My Profile</button>
    </div>
    <div id="clientPane"></div>`;
  wireTabs(root, {
    shop: clientShop,
    orders: clientOrders,
    profile: profilePane,
  });
  clientShop();
}

async function clientShop() {
  const pane = $('#clientPane');
  pane.innerHTML = '<p class="muted">Loading products…</p>';
  const { products } = await api('GET', '/api/products');
  const cartCount = Object.values(state.cart).reduce((s, c) => s + c.qty, 0);

  pane.innerHTML = `
    <div class="row">
      <div class="col">
        <div class="section-title"><h3>Products</h3></div>
        <div class="grid" id="productGrid"></div>
      </div>
      <div class="col" style="max-width:320px">
        <div class="card">
          <div class="section-title"><h3>Cart</h3><span class="pill">${cartCount} item(s)</span></div>
          <div id="cartBox"></div>
        </div>
      </div>
    </div>`;

  const grid = $('#productGrid');
  grid.innerHTML = products
    .map(
      (p) => `
    <div class="product">
      <h4>${esc(p.name)}</h4>
      <div class="muted">${esc(p.description || '')}</div>
      <div class="price">${money(p.price)}</div>
      <div class="muted">Sold by ${esc(p.supplier_name)} · ${p.stock} in stock</div>
      <button class="btn btn-primary btn-sm" data-add="${p.id}" ${p.stock < 1 ? 'disabled' : ''}>
        ${p.stock < 1 ? 'Out of stock' : 'Add to cart'}
      </button>
    </div>`
    )
    .join('');

  grid.querySelectorAll('[data-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = products.find((x) => x.id == btn.dataset.add);
      const line = state.cart[p.id] || { product: p, qty: 0 };
      line.qty += 1;
      state.cart[p.id] = line;
      clientShop();
    });
  });

  renderCart();
}

function renderCart() {
  const box = $('#cartBox');
  const lines = Object.values(state.cart);
  if (lines.length === 0) {
    box.innerHTML = '<p class="muted">Your cart is empty.</p>';
    return;
  }
  let total = 0;
  box.innerHTML =
    lines
      .map((l) => {
        total += l.product.price * l.qty;
        return `<div class="cart-line">
          <span style="flex:1">${esc(l.product.name)}</span>
          <input type="number" min="1" value="${l.qty}" data-qty="${l.product.id}" />
          <button class="btn btn-ghost btn-sm" data-rm="${l.product.id}">✕</button>
        </div>`;
      })
      .join('') +
    `<hr/><div class="section-title"><strong>Total</strong><strong>${money(total)}</strong></div>
     <button class="btn btn-primary" id="placeOrderBtn" style="width:100%">Place order</button>`;

  box.querySelectorAll('[data-qty]').forEach((inp) =>
    inp.addEventListener('change', () => {
      const id = inp.dataset.qty;
      state.cart[id].qty = Math.max(1, parseInt(inp.value, 10) || 1);
      renderCart();
    })
  );
  box.querySelectorAll('[data-rm]').forEach((btn) =>
    btn.addEventListener('click', () => {
      delete state.cart[btn.dataset.rm];
      clientShop();
    })
  );
  $('#placeOrderBtn').addEventListener('click', placeOrder);
}

async function placeOrder() {
  const items = Object.values(state.cart).map((l) => ({ product_id: l.product.id, quantity: l.qty }));
  try {
    await api('POST', '/api/orders', { items });
    state.cart = {};
    toast('Order placed! Suppliers have been notified.');
    clientOrders();
    document.querySelector('.tabbar [data-v="orders"]').click();
  } catch (err) {
    toast(err.message, true);
  }
}

async function clientOrders() {
  const pane = $('#clientPane');
  pane.innerHTML = '<p class="muted">Loading orders…</p>';
  const { orders } = await api('GET', '/api/orders');
  if (orders.length === 0) {
    pane.innerHTML = '<div class="card"><p class="muted">No orders yet.</p></div>';
    return;
  }
  pane.innerHTML = orders
    .map(
      (o) => `<div class="card">
        <div class="section-title">
          <h3>Order #${o.id} ${badge(o.status)}</h3>
          <span class="muted">${o.created_at}</span>
        </div>
        <table>
          <tr><th>Product</th><th>Qty</th><th>Price</th></tr>
          ${o.items.map((it) => `<tr><td>${esc(it.product_name)}</td><td>${it.quantity}</td><td>${money(it.price)}</td></tr>`).join('')}
        </table>
        <p style="text-align:right"><strong>Total: ${money(o.total)}</strong></p>
      </div>`
    )
    .join('');
}

// ===========================================================================
// SUPPLIER DASHBOARD
// ===========================================================================
async function renderSupplier() {
  const root = $('#dashContent');
  let unread = 0;
  try {
    unread = (await api('GET', '/api/notifications')).unread;
  } catch (_) {}
  root.innerHTML = `
    <div class="tabbar">
      <button data-v="orders" class="active">📋 Daily Orders</button>
      <button data-v="notes">🔔 Notifications ${unread ? `<span class="pill">${unread}</span>` : ''}</button>
      <button data-v="products">📦 My Products</button>
      <button data-v="profile">👤 My Profile</button>
    </div>
    <div id="supPane"></div>`;
  wireTabs(root, {
    orders: supplierOrders,
    notes: supplierNotes,
    products: supplierProducts,
    profile: profilePane,
  }, '#supPane');
  supplierOrders();
}

async function supplierOrders() {
  const pane = $('#supPane');
  pane.innerHTML = `
    <div class="section-title">
      <h3>Orders for your products</h3>
      <div>
        <button class="btn btn-ghost btn-sm" id="allOrders">All</button>
        <button class="btn btn-primary btn-sm" id="todayOrders">Today only</button>
      </div>
    </div>
    <div id="supOrderList"><p class="muted">Loading…</p></div>`;

  const load = async (day) => {
    const { orders } = await api('GET', '/api/orders' + (day ? '?day=today' : ''));
    const list = $('#supOrderList');
    if (orders.length === 0) {
      list.innerHTML = '<div class="card"><p class="muted">No orders to show.</p></div>';
      return;
    }
    list.innerHTML = orders
      .map(
        (o) => `<div class="card">
          <div class="section-title">
            <h3>Order #${o.id} ${badge(o.status)}</h3>
            <span class="muted">${o.created_at}</span>
          </div>
          <p class="muted">From: ${esc(o.customer)} &nbsp;·&nbsp; <em>(private profile hidden)</em></p>
          <table>
            <tr><th>Your product</th><th>Qty</th><th>Price</th></tr>
            ${o.items.map((it) => `<tr><td>${esc(it.product_name)}</td><td>${it.quantity}</td><td>${money(it.price)}</td></tr>`).join('')}
          </table>
          <p style="text-align:right"><strong>Subtotal: ${money(o.subtotal)}</strong></p>
          <div class="section-title">
            <span class="muted">Update status:</span>
            <select data-status="${o.id}">
              ${['pending', 'accepted', 'shipped', 'delivered', 'cancelled']
                .map((s) => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s}</option>`)
                .join('')}
            </select>
          </div>
        </div>`
      )
      .join('');

    list.querySelectorAll('[data-status]').forEach((sel) =>
      sel.addEventListener('change', async () => {
        try {
          await api('PUT', `/api/orders/${sel.dataset.status}/status`, { status: sel.value });
          toast('Order status updated.');
        } catch (err) {
          toast(err.message, true);
        }
      })
    );
  };

  $('#todayOrders').addEventListener('click', () => load(true));
  $('#allOrders').addEventListener('click', () => load(false));
  load(true); // default: today's orders
}

async function supplierNotes() {
  const pane = $('#supPane');
  pane.innerHTML = '<p class="muted">Loading…</p>';
  const { notifications } = await api('GET', '/api/notifications');
  pane.innerHTML = `
    <div class="section-title">
      <h3>Notifications</h3>
      <button class="btn btn-ghost btn-sm" id="markAll">Mark all read</button>
    </div>
    <div id="noteList"></div>`;
  const list = $('#noteList');
  if (notifications.length === 0) {
    list.innerHTML = '<p class="muted">No notifications yet. They appear when a client orders your products.</p>';
  } else {
    list.innerHTML = notifications
      .map(
        (n) => `<div class="notif ${n.is_read ? '' : 'unread'}">
          <div>${esc(n.message)}</div>
          <div class="muted">${n.created_at}</div>
        </div>`
      )
      .join('');
  }
  $('#markAll').addEventListener('click', async () => {
    await api('PUT', '/api/notifications/read-all');
    renderSupplier();
  });
}

async function supplierProducts() {
  const pane = $('#supPane');
  pane.innerHTML = '<p class="muted">Loading…</p>';
  const { products } = await api('GET', '/api/products?mine=1');
  pane.innerHTML = `
    <div class="row">
      <div class="col">
        <div class="section-title"><h3>Your products</h3></div>
        <div id="myProducts"></div>
      </div>
      <div class="col" style="max-width:320px">
        <div class="card">
          <h3>Add a product</h3>
          <form id="addProduct" class="form">
            <label>Name <input name="name" required /></label>
            <label>Description <input name="description" /></label>
            <label>Price <input name="price" type="number" step="0.01" min="0" required /></label>
            <label>Stock <input name="stock" type="number" min="0" value="0" /></label>
            <button class="btn btn-primary" type="submit">Add product</button>
          </form>
        </div>
      </div>
    </div>`;

  const mp = $('#myProducts');
  mp.innerHTML = products.length
    ? `<table><tr><th>Name</th><th>Price</th><th>Stock</th><th></th></tr>
       ${products
         .map(
           (p) => `<tr>
            <td>${esc(p.name)}</td><td>${money(p.price)}</td><td>${p.stock}</td>
            <td><button class="btn btn-danger btn-sm" data-del="${p.id}">Delete</button></td>
          </tr>`
         )
         .join('')}</table>`
    : '<p class="muted">You have not added any products yet.</p>';

  mp.querySelectorAll('[data-del]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      if (!confirm('Delete this product?')) return;
      await api('DELETE', `/api/products/${btn.dataset.del}`);
      toast('Product deleted.');
      supplierProducts();
    })
  );

  $('#addProduct').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api('POST', '/api/products', {
        name: f.name.value,
        description: f.description.value,
        price: f.price.value,
        stock: f.stock.value,
      });
      toast('Product added.');
      supplierProducts();
    } catch (err) {
      toast(err.message, true);
    }
  });
}

// ===========================================================================
// ADMIN DASHBOARD
// ===========================================================================
async function renderAdmin() {
  const root = $('#dashContent');
  root.innerHTML = `
    <div class="tabbar">
      <button data-v="users" class="active">👥 Users</button>
      <button data-v="orders">📦 All Orders</button>
      <button data-v="products">🏷️ All Products</button>
      <button data-v="profile">👤 My Profile</button>
    </div>
    <div id="adminPane"></div>`;
  wireTabs(root, {
    users: adminUsers,
    orders: adminOrders,
    products: adminProducts,
    profile: profilePane,
  }, '#adminPane');
  adminUsers();
}

async function adminUsers() {
  const pane = $('#adminPane');
  pane.innerHTML = '<p class="muted">Loading…</p>';
  const { users } = await api('GET', '/api/users');
  pane.innerHTML = `
    <div class="row">
      <div class="col">
        <div class="section-title"><h3>All users</h3></div>
        <table>
          <tr><th>Name</th><th>Email</th><th>Role</th><th></th></tr>
          ${users
            .map(
              (u) => `<tr>
              <td>${esc(u.name)}</td><td>${esc(u.email)}</td><td><span class="pill">${u.role}</span></td>
              <td>${u.id === state.user.id ? '<span class="muted">you</span>' : `<button class="btn btn-danger btn-sm" data-del="${u.id}">Delete</button>`}</td>
            </tr>`
            )
            .join('')}
        </table>
      </div>
      <div class="col" style="max-width:320px">
        <div class="card">
          <h3>Create user</h3>
          <form id="createUser" class="form">
            <label>Name <input name="name" required /></label>
            <label>Email <input name="email" type="email" required /></label>
            <label>Password <input name="password" type="password" minlength="6" required /></label>
            <label>Role
              <select name="role">
                <option value="client">client</option>
                <option value="supplier">supplier</option>
                <option value="admin">admin</option>
              </select>
            </label>
            <button class="btn btn-primary" type="submit">Create</button>
          </form>
        </div>
      </div>
    </div>`;

  pane.querySelectorAll('[data-del]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      if (!confirm('Delete this user?')) return;
      try {
        await api('DELETE', `/api/users/${btn.dataset.del}`);
        toast('User deleted.');
        adminUsers();
      } catch (err) {
        toast(err.message, true);
      }
    })
  );

  $('#createUser').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api('POST', '/api/users', {
        name: f.name.value,
        email: f.email.value,
        password: f.password.value,
        role: f.role.value,
      });
      toast('User created.');
      adminUsers();
    } catch (err) {
      toast(err.message, true);
    }
  });
}

async function adminOrders() {
  const pane = $('#adminPane');
  pane.innerHTML = '<p class="muted">Loading…</p>';
  const { orders } = await api('GET', '/api/orders');
  if (orders.length === 0) {
    pane.innerHTML = '<div class="card"><p class="muted">No orders yet.</p></div>';
    return;
  }
  pane.innerHTML = orders
    .map(
      (o) => `<div class="card">
        <div class="section-title">
          <h3>Order #${o.id} ${badge(o.status)}</h3>
          <span class="muted">${o.created_at}</span>
        </div>
        <p class="muted">Customer: ${esc(o.client.name)} (${esc(o.client.email)})</p>
        <table>
          <tr><th>Product</th><th>Qty</th><th>Price</th></tr>
          ${o.items.map((it) => `<tr><td>${esc(it.product_name)}</td><td>${it.quantity}</td><td>${money(it.price)}</td></tr>`).join('')}
        </table>
        <p style="text-align:right"><strong>Total: ${money(o.total)}</strong></p>
      </div>`
    )
    .join('');
}

async function adminProducts() {
  const pane = $('#adminPane');
  pane.innerHTML = '<p class="muted">Loading…</p>';
  const { products } = await api('GET', '/api/products');
  pane.innerHTML = `<div class="card"><table>
    <tr><th>Name</th><th>Supplier</th><th>Price</th><th>Stock</th></tr>
    ${products
      .map(
        (p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.supplier_name)}</td><td>${money(p.price)}</td><td>${p.stock}</td></tr>`
      )
      .join('')}
  </table></div>`;
}

// ===========================================================================
// Shared: profile pane (all roles can edit their own profile)
// ===========================================================================
async function profilePane(selector) {
  const pane = document.querySelector(selector);
  const { user } = await api('GET', '/api/auth/me');
  pane.innerHTML = `
    <div class="card" style="max-width:480px">
      <h3>My Profile</h3>
      <form id="profileForm" class="form">
        <label>Name <input name="name" value="${esc(user.name)}" /></label>
        <label>Email <input value="${esc(user.email)}" disabled /></label>
        <label>Phone <input name="phone" value="${esc(user.phone || '')}" /></label>
        <label>Address <input name="address" value="${esc(user.address || '')}" /></label>
        <button class="btn btn-primary" type="submit">Save</button>
      </form>
      <p class="hint">Your phone and address are private. Suppliers never see them.</p>
    </div>`;
  $('#profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const { user: updated } = await api('PUT', '/api/auth/me', {
      name: f.name.value,
      phone: f.phone.value,
      address: f.address.value,
    });
    state.user.name = updated.name;
    localStorage.setItem('user', JSON.stringify(state.user));
    $('#userLabel').innerHTML = `${updated.name} <span class="pill">${state.user.role}</span>`;
    toast('Profile saved.');
  });
}

// --- Tab wiring helper ------------------------------------------------------
function wireTabs(root, handlers, paneSel) {
  root.querySelectorAll('.tabbar button').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('.tabbar button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const fn = handlers[btn.dataset.v];
      // profilePane needs the pane selector; others find their own.
      if (fn === profilePane) fn(paneSel || '#clientPane');
      else fn();
    });
  });
}

// Escape user-provided text before putting it in HTML.
function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// Verify the stored session is still valid, then render.
(async function boot() {
  if (state.token) {
    try {
      await api('GET', '/api/auth/me');
    } catch (_) {
      clearSession();
    }
  }
  render();
})();
