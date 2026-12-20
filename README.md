# CHAMA YANGU — Kenyan Group Savings & Safaricom M-Pesa Platform

A full-stack financial web application for Kenyan Chamas featuring the updated CHAMA YANGU design system and real backend-connected Safaricom M-Pesa Daraja STK Push integration.

## Brand Colour System

- **Main Background:** `#8B6A61`
- **White Surfaces & Cards:** `#FFFFFF`
- **Primary Brand Accent & CTAs:** `#471405`

## Project Structure

- `index.html` — Main Registration Page
- `PAGES/login.html` — Member & Treasurer Login Page
- `PAGES/directory.html` — Chama Directory with search & frequency filtering
- `PAGES/portal.html` — Chama Portal (member roster & contribution feed)
- `PAGES/dashboard.html` — Member Financial Dashboard, `M-PESA TRANSACTION HISTORY`, receipt downloads & `REPAY LOAN WITH M-PESA`
- `PAGES/treasurer.html` — Treasurer M-Pesa Management Dashboard, reconciliation, CSV financial reports & auditable adjustments
- `CSS/main.css` & `style.css` — Shared design system and responsive layout
- `JS/` — Frontend API client (`api.js`), shared header/modal/receipt UI (`ui.js`), and page controllers
- `ASSETS/` — White and deep brown `CHAMA YANGU` SVG logos
- `backend/` — Node.js + Express backend with Safaricom Daraja OAuth2, STK Push, STK Query, callback processing, timeout sweeper, and immutable audit rules

## Running Locally

1. Install Node.js (v18 or newer).
2. Install backend dependencies:
   ```powershell
   cd backend
   npm install
   ```
3. Configure environment variables:
   - Copy `backend/.env.example` to `backend/.env`
   - To connect live Safaricom Daraja Sandbox/Production, set:
     - `DARAJA_ENV=sandbox` (or `production`)
     - `DARAJA_CONSUMER_KEY`, `DARAJA_CONSUMER_SECRET`, `DARAJA_SHORTCODE`, `DARAJA_PASSKEY`
     - `DARAJA_CALLBACK_URL` (public HTTPS URL pointing to `/api/mpesa/callback`)
     - `DARAJA_CALLBACK_TOKEN`
     - `DARAJA_SIMULATE_CALLBACK=false`
   - When `DARAJA_SIMULATE_CALLBACK=true` and live Daraja credentials are not set, the backend runs a local sandbox callback simulation so you can test the full STK Push -> Callback -> Balance Update -> Reconciliation lifecycle end-to-end.
4. Start the server:
   ```powershell
   npm start
   ```
5. Open `http://localhost:3000` in your browser.

## Demo Accounts

- **Member:** `wanjiku@chamayangu.co.ke` / `Member@2026`
- **Treasurer:** `treasurer@chamayangu.co.ke` / `Treasurer@2026`

## M-Pesa Security & Audit Guarantees

- **No M-Pesa PIN on website:** Members always enter their M-Pesa PIN privately on their Safaricom phone via STK Push.
- **Server-side credentials only:** Daraja consumer keys, secrets, and passkeys live strictly in `backend/.env` and are never sent to frontend JavaScript.
- **Duplicate & callback protection:** Requests enforce idempotency keys, reject duplicate `MpesaReceiptNumber` values, validate callback amounts, and never re-credit finalized transactions.
- **Immutable confirmed records:** Confirmed M-Pesa transaction amounts and transaction codes cannot be edited (`PUT`/`PATCH` return `403`); all corrections go through the auditable adjustment ledger.
