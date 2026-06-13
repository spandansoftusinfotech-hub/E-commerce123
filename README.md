# Spandan E-commerce — Role-Based Shop

A small full-stack e-commerce app with **three roles** and the rule you asked for:
when a client orders a product, the **supplier gets a notification**, and the
supplier can see the **daily orders but NOT the client's private profile**.

## Roles

| Role         | Can do                                                                          | Cannot do                                  |
|--------------|---------------------------------------------------------------------------------|--------------------------------------------|
| **Client**   | Browse products, place orders, see own orders, edit own profile                 | See other users, manage products           |
| **Supplier** | Add/edit/delete own products, see **daily orders** for their products, get **notifications**, update order status | **See the client's name/email/phone/address** |
| **Admin**    | Manage all users, see all orders (with customer details), see all products      | —                                          |

The privacy rule lives in [server/routes/order.routes.js](server/routes/order.routes.js):
- `orderForOwnerOrAdmin()` returns the full customer details.
- `orderForSupplier()` returns only the supplier's own items and an anonymous
  `Customer #<id>` tag — **no private profile fields**.

## Tech

- **Backend:** Node.js + Express + SQLite (`better-sqlite3`) — a single `data.sqlite` file, no DB server to install.
- **Auth:** JWT tokens + `bcryptjs` password hashing + role-based middleware (`authenticate`, `authorize`).
- **Frontend:** plain HTML/CSS/JavaScript (no build step).

## Run it

```bash
npm install      # install dependencies
npm start        # start the server
```

Then open **http://localhost:3000**.

The first run automatically creates demo accounts:

| Role     | Email                | Password      | Owns product        |
|----------|----------------------|---------------|---------------------|
| Admin    | admin@shop.com       | `admin123`    | —                   |
| Client   | client@shop.com      | `client123`   | —                   |
| Supplier | supplier1@shop.com   | `supplier123` | Vacuum Cleaner      |
| Supplier | supplier2@shop.com   | `supplier123` | Butterfly Massager  |
| Supplier | supplier3@shop.com   | `supplier123` | Mobile Holder       |
| Supplier | supplier4@shop.com   | `supplier123` | Mobile Pad          |
| Supplier | supplier5@shop.com   | `supplier123` | Car Air Freshener   |

### Try the full flow
1. Log in as **client@shop.com**, add products to the cart, and place an order.
2. Log out, log in as the supplier who owns one of those products (e.g.
   **supplier1@shop.com** for the Vacuum Cleaner) — you'll see a **notification**
   and the order under **Daily Orders** (customer shown only as `Customer #2`, no profile).
3. Log in as **admin@shop.com** to see all users and all orders with full details.

## Project layout

```
server/
  index.js                 Express app + static file serving
  db.js                    SQLite connection + schema
  auth.js                  JWT + authenticate/authorize middleware
  seed.js                  Demo accounts & products
  routes/
    auth.routes.js         register / login / me / update profile
    product.routes.js      product CRUD (supplier-owned)
    order.routes.js        place order + role-aware listing + notifications
    notification.routes.js supplier notifications
    user.routes.js         admin user management
public/
  index.html               login + dashboard shell
  css/style.css
  js/app.js                client / supplier / admin dashboards
```

## Configuration

Copy `.env.example` to `.env` to change the port or set a strong `JWT_SECRET`
for production. Without a `.env`, sensible development defaults are used.

## Notes for next time

This is the foundation (auth + roles + order→supplier notifications). Natural
next steps: payments, product images, real-time notifications (WebSockets),
search/filtering, and email alerts.
