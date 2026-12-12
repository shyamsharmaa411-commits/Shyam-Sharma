# GadgetKart — Indian Electronics & Hardware E-Commerce Platform

A full-stack electronics e-commerce platform built with **React + TypeScript + Tailwind CSS**, **Express REST API**, and a dual-engine relational database (**SQLite** for local development, **PostgreSQL** for production), featuring **Firebase Indian Mobile OTP Authentication (+91)**, **Razorpay / Cashfree / Manual UPI payment verification**, **500+ Bulk CSV Product Import**, and a **Database-Backed Admin CMS Dashboard**.

---

## Project Structure

- `server.ts` — Express server entry point, Razorpay/Cashfree webhook signature endpoints, CSRF protection, upload serving, and Vite integration.
- `server/db.ts` — Dual-engine relational database adapter (SQLite via `better-sqlite3` locally, PostgreSQL via `pg` when `DATABASE_URL` is configured).
- `server/migrations.ts` — Automated versioned SQL schema migrations for all 17 relational tables (`users`, `admins`, `categories`, `products`, `product_images`, `cart_items`, `wishlist_items`, `addresses`, `orders`, `order_items`, `payments`, `notifications`, `reviews`, `promotions`, `site_settings`, `inventory_logs`, `newsletter_subscribers`), plus additive upgrade seeding all 20 electronics categories and 520 demonstration SKUs (priced at ₹1 and labeled `DEMO / SAMPLE PRICING` until updated in Admin).
- `server/seedCatalog.ts` — Preloaded 20-category, 520-product catalog seed with local studio photography and SVG hardware plates.
- `server/auth.ts` — Backend Firebase ID token cryptographic verification, Development Test OTP mode, Admin `scrypt` password hashing, HMAC session tokens, rate limiting, and CSRF validation.
- `server/payments.ts` — Razorpay order creation & HMAC-SHA256 verification, Cashfree order creation & webhook verification, and Manual UPI Intent/QR mode.
- `server/uploads.ts` — Secure high-resolution product & banner image uploader (`JPG`, `PNG`, `WEBP` up to 5MB with magic-byte verification).
- `server/routes/` — Modular REST endpoints (`public.ts`, `customer.ts`, `admin.ts`).
- `src/` — React storefront, product detail view, cart drawer, checkout flow, customer profile, and separate Admin Portal.

---

## Beginner Setup Guide (Windows & VS Code)

### 1. Prerequisites
1. Install **Node.js 22 LTS** from https://nodejs.org (check "Add to PATH" during installation).
2. Install **Visual Studio Code** from https://code.visualstudio.com.
3. Open the `gadgetkart` folder in VS Code (**File -> Open Folder**).
4. Open the integrated terminal in VS Code (**Terminal -> New Terminal**).

### 2. Install Dependencies
Run in the VS Code terminal:
```bash
npm install
```

### 3. Configure Environment Variables
1. Copy `.env.example` to `.env` in the project root:
   - On Windows PowerShell: `Copy-Item .env.example .env`
2. Open `.env` in VS Code to configure your credentials:
   - **Database**: Leave `DATABASE_URL=` blank for automatic local SQLite (`./data/gadgetkart.db`). For PostgreSQL in production, set `DATABASE_URL="postgresql://user:password@host:5432/gadgetkart"`.
   - **Firebase Phone Auth**: Add your Firebase Web SDK keys (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`) and `FIREBASE_PROJECT_ID`. *(If left blank during local development, GadgetKart activates a clearly labeled Development Test OTP Mode so you can test the login and checkout flow without SMS charges.)*
   - **Payment Gateway**: Set `PAYMENT_PROVIDER=razorpay` (with `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`), `cashfree`, or `manual` (with `MANUAL_UPI_ID` and `MANUAL_UPI_MERCHANT_NAME`).

### 4. Start the Development Server
```bash
npm run dev
```
Open your browser to **http://localhost:3000**.

---

## Firebase Phone Authentication Setup (India +91)

1. Go to https://console.firebase.google.com and create/select a project.
2. Open **Build -> Authentication -> Sign-in method -> Phone** and click **Enable**.
3. Note: Real SMS OTP delivery on Firebase requires upgrading your Firebase project to the **Blaze (pay-as-you-go)** plan (Firebase includes a free monthly SMS tier depending on region, after which carrier SMS fees apply).
4. **Testing without SMS charges**: Under **Phone -> Phone numbers for testing**, add a test number such as `+91 99999 00000` with code `123456`.
5. Under **Authentication -> Settings -> Authorized domains**, add `localhost` and your production domain.
6. Copy your Web App config values from **Project Settings -> Your apps** into `.env` (`VITE_FIREBASE_*` and `FIREBASE_PROJECT_ID`).

---

## Payment Gateway Setup (India)

### Option A: Razorpay (Recommended for Automated Confirmation)
1. Create a Razorpay account and generate API keys in **Settings -> API Keys**.
2. Add `PAYMENT_PROVIDER=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` to `.env`.
3. Configure your Razorpay Webhook URL to `https://your-domain.com/api/webhooks/razorpay` listening for `payment.captured`.

### Option B: Cashfree Payments
1. Set `PAYMENT_PROVIDER=cashfree`, `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_WEBHOOK_SECRET`, and `CASHFREE_ENV=sandbox` (or `production`).
2. Configure your Cashfree Webhook URL to `https://your-domain.com/api/webhooks/cashfree`.

### Option C: Manual UPI Mode (When Gateway Keys Are Not Configured)
- Leave `PAYMENT_PROVIDER=manual` and set `MANUAL_UPI_ID=yourmerchant@upi`.
- Customers receive a UPI Intent / ID prompt and can submit their 12-digit **UTR Reference**.
- Orders remain **Pending** until an administrator independently verifies the credit in their bank statement and clicks **Verify & Mark Paid** in **Admin Console -> Orders & Payments**.

---

## Admin Setup & Store Operations

1. Click **Admin Console** in the footer (or visit `/admin`).
2. **First-Run Setup**: If `ADMIN_INITIAL_EMAIL` / `ADMIN_INITIAL_PASSWORD` are not set in `.env`, GadgetKart displays an inline **Claim Primary Admin Account** form on first visit. Once created, that setup route permanently locks.
3. **Adding Products**:
   - Single product: Go to **Products & CSV -> Add Product**, enter SKU, brand, category, INR prices, stock, specs JSON, and upload high-resolution JPG/PNG/WEBP photographs.
   - Bulk 500+ products: Click **CSV Template** to download `gadgetkart_products_template.csv`, fill in your authentic product inventory, and click **Bulk Import CSV**.
4. **Managing Orders**: Go to **Orders & Payments** to verify manual UPI UTR numbers, mark payments Paid/Refunded, and update tracking carrier & AWB codes.
5. **Customizing Website Content**: Go to **Website Content** to edit the announcement bar, hero headline, subtitle, banner images, featured brands, contact details, and footer copy.

---

## Production Deployment

1. Set `NODE_ENV=production`, a strong `SESSION_SECRET`, `DATABASE_URL` (PostgreSQL), `ADMIN_INITIAL_EMAIL` / `ADMIN_INITIAL_PASSWORD` (if not already claimed in DB), Firebase keys, and Razorpay/Cashfree secrets in your hosting environment.
2. Build the frontend bundle and start the server:
```bash
npm run build
npm start
```
