# ⬡ POS System v2.0 — Full-Stack with Paystack Payments

A complete **Node.js + Express + MySQL** Point of Sale system with all 8 core modules plus full **Paystack payment integration** — Card, MTN MoMo, Vodafone Cash, AirtelTigo Money, and Cash.

---

## 🚀 Quick Setup (3 Steps)

### Step 1 — Install
```bash
cd pos-system/backend
npm install
```

### Step 2 — Configure
```bash
cp .env.example .env
# Edit .env with your MySQL credentials and Paystack keys
```

### Step 3 — Run
```bash
node scripts/setup.js   # creates all DB tables automatically
npm start
# Open http://localhost:3000
# Login: admin / Admin@123
```

---

## 💳 Getting Your Paystack Keys (Free)

1. Sign up at **[paystack.com](https://paystack.com)** (select Ghana)
2. Go to **Settings → API Keys & Webhooks**
3. Copy your **Public Key** (`pk_test_...`) and **Secret Key** (`sk_test_...`)
4. Paste them into `.env`:
```env
PAYSTACK_PUBLIC_KEY=pk_test_xxxxxxxxxxxx
PAYSTACK_SECRET_KEY=sk_test_xxxxxxxxxxxx
```
5. Register your webhook URL in Paystack dashboard:
```
https://yourdomain.com/api/payments/webhook
```
> For local testing: use [ngrok](https://ngrok.com) → `ngrok http 3000`

---

## 💰 Payment Flows

| Method | How it works |
|--------|-------------|
| **Cash** | Enter amount tendered → auto change calculation → confirm |
| **Card** | Enter customer email → Paystack secure popup → auto-verify |
| **MTN MoMo** | Enter phone → customer approves on their phone → auto-confirm |
| **Vodafone Cash** | Same as MTN flow |
| **AirtelTigo Money** | Same as MTN flow |

---

## 🌐 Payment API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/payments/initialize` | Start card transaction |
| `POST` | `/api/payments/mobile-money/charge` | Send MoMo prompt |
| `POST` | `/api/payments/mobile-money/otp` | Submit OTP |
| `GET`  | `/api/payments/verify/:reference` | Verify payment |
| `POST` | `/api/payments/cash` | Record cash payment |
| `POST` | `/api/payments/webhook` | Paystack webhook receiver |
| `GET`  | `/api/payments/history` | Audit log (admin/manager) |

---

## 🧪 Paystack Test Credentials

**Test Cards:**
| Card | CVV | Result |
|------|-----|--------|
| `4084 0840 8408 4081` | `408` | ✅ Success |
| `5060 6666 6666 6666 666` | Any | ✅ Success (Verve) |

**Test MoMo Numbers:**
| Network | Number |
|---------|--------|
| MTN | `0551234987` |
| Vodafone | `0201234987` |
| AirtelTigo | `0271234987` |

---

## 📁 Project Files

```
pos-system/
├── backend/
│   ├── config/
│   │   ├── schema.sql              # Main DB schema
│   │   ├── payment_migration.sql   # Payment tables
│   │   └── db.js
│   ├── controllers/
│   │   ├── paystackController.js   # All payment logic
│   │   ├── salesController.js
│   │   ├── authController.js
│   │   ├── productController.js
│   │   ├── inventoryController.js
│   │   ├── customerController.js
│   │   ├── reportController.js
│   │   ├── receiptController.js
│   │   └── discountController.js
│   ├── middleware/auth.js
│   ├── routes/index.js
│   ├── scripts/setup.js            # Auto DB setup
│   ├── server.js
│   └── .env.example
└── frontend/
    ├── css/style.css
    ├── css/payment.css             # Payment modal styles
    ├── js/core.js
    ├── js/app.js
    ├── js/checkout.js
    ├── js/payment.js               # All payment flows
    ├── js/modules.js
    └── index.html
```

---

## 🔒 Security Notes
- Paystack webhooks verified with **HMAC-SHA512** signature
- All amounts validated **server-side** before gateway calls
- Database **transactions with rollback** on payment failures
- Full **audit trail** in `payment_transactions` table
- JWT auth on all payment endpoints (webhook excluded — uses signature)

---

*POS System v2.0 | Node.js + Express + MySQL + Paystack*
