# Super Admin — Monthly Module Packages (POS & Supplier / Bundles) API Documentation

> **Project:** `SuperECommerce` (Central Super Admin Backend)
> **Base URL:** `https://super.wegostores.com/api/super_admin`
> **Authentication Header (Required on all endpoints):**
> ```http
> Authorization: Bearer <SUPER_ADMIN_JWT_TOKEN>
> Content-Type: application/json
> ```

---

## 1. Overview & Summary of Changes (شرح التعديلات)

Unlike the existing E-Commerce `packages` (which are tiered by monthly order counts `orders_from` / `orders_to`), the new **Monthly Module Packages** system is billed by **duration in months (`duration_months`)** and uses an **Entitlement Union (Boolean Feature Flags)** architecture:

1. **Flexible Boolean Packages (`module_packages`):**
   - A single package can enable **POS only** (`pos: true, supplier: false`), **Supplier & Inventory only** (`pos: false, supplier: true`), or **Both together as a Bundle** (`pos: true, supplier: true`).
   - Granular boolean flags under `features` allow creating Lite / Pro / Enterprise tiers. Any omitted sub-feature automatically defaults to its parent (`pos` or `supplier`) value.
2. **Active Subscriptions (`user_module_subscriptions`):**
   - Tracks every active, expired, or canceled monthly package per tenant (`start_date`, `end_date`, `status`, `expiry_notified`, `source`).
   - A tenant's effective entitlements are the **Union (OR)** of all their active non-expired subscriptions plus any direct Super Admin overrides (`users.pos_override`, `users.supplier_override`).
3. **Subscription & Renewal Orders (`user_module_orders`):**
   - Dedicated Super Admin management endpoints (`/user-module-orders`) to review receipts, filter by status/user/package, approve (auto-activating or extending `end_date + duration_months` without losing remaining days), or reject with a mandatory `reject_reason`.
   - Approving or rejecting automatically pushes an in-app notification to the tenant's `notifications` table and syncs `pos_setting.enabled` in the tenant's database.
4. **Direct Activation from `PUT /api/super_admin/users/:id`:**
   - Super Admin can directly assign/extend one or multiple module packages, cancel active subscriptions, or flip `pos_override` / `supplier_override` booleans right from the existing user update endpoint.

### Feature Boolean Keys
| Suite | Feature Key | Covered Tenant Modules |
|---|---|---|
| **POS (`pos: true`)** | `pos_core` | Points of Sale, Shifts, Cashiers, Cashier Shifts, POS Screen (`/api/pos/*`), POS Orders, Returns |
| **POS (`pos: true`)** | `branches` | Branches, Branch Prices, Bundle Branch Prices, `onlineWithPos` |
| **POS (`pos: true`)** | `pos_pricing` | POS Discounts, POS Taxes, Barcodes |
| **POS (`pos: true`)** | `financial_accounts` | Financial Accounts, Customer Groups |
| **POS (`pos: true`)** | `expenses_revenues` | Expense Categories, Expenses, Revenue Categories, Revenues, Wasted Products |
| **POS (`pos: true`)** | `installments_receivables` | Installments, Customer Receivables |
| **POS (`pos: true`)** | `pos_reports_ledger` | POS Reports (Financial/Products/Returns), General Ledger |
| **Supplier (`supplier: true`)** | `suppliers` | Suppliers Management & Statements |
| **Supplier (`supplier: true`)** | `warehouses_units` | Warehouses, Units |
| **Supplier (`supplier: true`)** | `purchases` | Purchases, Serials, Last Cost |
| **Supplier (`supplier: true`)** | `payables` | Supplier Payables, Split & Bulk FIFO Settlements |
| **Supplier (`supplier: true`)** | `transfers_stocking` | Stock Transfers, Stocking/Audits, Inventory Alerts |
| **Supplier (`supplier: true`)** | `currencies` | Multi-Currency Management |

---

## 2. Module Packages CRUD (`/api/super_admin/module-packages`)

### 2.1 List All Module Packages
- **Method & Path:** `GET /api/super_admin/module-packages`
- **Headers:** `Authorization: Bearer <token>`
- **Query Params:**
  - `page` (optional, default `1`)
  - `limit` (optional, default `10`)
  - `lang` (optional, e.g. `en` or `ar`)
  - `pos` (optional, `true` to filter packages that enable POS)
  - `supplier` (optional, `true` to filter packages that enable Supplier)
  - `status` (optional, `true` | `false`)
- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "module_packages": [
      {
        "id": "uuid",
        "name": "All-in-One POS & Supplier",
        "names": { "en": "All-in-One POS & Supplier", "ar": "باقة الكاشير والموردين الشاملة" },
        "description": "Full retail POS + inventory & supplier suite",
        "descriptions": { "en": "Full retail POS + inventory & supplier suite", "ar": "كل مزايا الكاشير والمخازن والموردين" },
        "price": 750,
        "duration_months": 1,
        "pos": true,
        "supplier": true,
        "features": {
          "pos_core": true,
          "branches": true,
          "pos_pricing": true,
          "financial_accounts": true,
          "expenses_revenues": true,
          "installments_receivables": true,
          "pos_reports_ledger": true,
          "suppliers": true,
          "warehouses_units": true,
          "purchases": true,
          "payables": true,
          "transfers_stocking": true,
          "currencies": true
        },
        "status": true,
        "sort": 1,
        "createdAt": "2026-12-29T10:00:00.000Z",
        "updatedAt": "2026-12-29T10:00:00.000Z"
      }
    ],
    "pagination": { "total": 3, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 2.2 Dropdown Selection (Active Only)
- **Method & Path:** `GET /api/super_admin/module-packages/select`
- **Query Params:** `lang` (optional)
- **Response (`200 OK`):** `{ "success": true, "data": { "module_packages": [{ "id", "name", "price", "duration_months", "pos", "supplier", "features" }] } }`

### 2.3 Get Single Module Package
- **Method & Path:** `GET /api/super_admin/module-packages/:id`
- **Path Params:** `id` (UUID)
- **Query Params:** `lang` (optional)
- **Response (`200 OK`):** `{ "success": true, "data": { "module_package": { ... } } }`

### 2.4 Create Module Package
- **Method & Path:** `POST /api/super_admin/module-packages`
- **Headers:** `Authorization: Bearer <token>`, `Content-Type: application/json`
- **Request Body:**
```json
{
  "name": { "en": "POS + Supplier Monthly Bundle", "ar": "باقة الكاشير والموردين الشهرية" },
  "description": { "en": "Includes POS, branches, suppliers, and purchases", "ar": "تشمل الكاشير والفروع والموردين والمشتريات" },
  "price": 750,
  "duration_months": 1,
  "pos": true,
  "supplier": true,
  "features": {
    "installments_receivables": true,
    "currencies": true
  },
  "status": true,
  "sort": 1
}
```
> *Note: Any omitted key in `features` automatically defaults to `pos` (for POS keys) or `supplier` (for Supplier keys).*
- **Response (`201 Created`):** `{ "success": true, "data": { "message": "Module package created successfully" } }`

### 2.5 Update Module Package
- **Method & Path:** `PUT /api/super_admin/module-packages/:id`
- **Path Params:** `id` (UUID)
- **Request Body:** Same fields as Create (all optional).
- **Response (`200 OK`):** `{ "success": true, "data": { "message": "Module package updated successfully" } }`

### 2.6 Toggle Status
- **Method & Path:** `PATCH /api/super_admin/module-packages/:id/status`
- **Request Body (optional):** `{ "status": false }` *(if omitted, toggles current boolean)*
- **Response (`200 OK`):** `{ "success": true, "data": { "message": "Module package status updated", "status": false } }`

### 2.7 Delete Module Package
- **Method & Path:** `DELETE /api/super_admin/module-packages/:id`
- **Business Rule:** Blocked with `409 Conflict` if referenced by existing subscriptions or orders (deactivate instead).
- **Response (`200 OK`):** `{ "success": true, "data": { "message": "Module package deleted successfully" } }`

---

## 3. Super Admin Module Orders Management (`/api/super_admin/user-module-orders`)

### 3.1 List All Subscription & Renewal Orders
- **Method & Path:** `GET /api/super_admin/user-module-orders`
- **Query Params:** `page`, `limit`, `lang`, `status` (`pending | approve | reject`), `order_type` (`new | renewal`), `user_id`, `module_package_id`, `from`, `to`, `search` (matches user name / phone / subdomain).
- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "user_module_orders": [
      {
        "id": "order-uuid",
        "user_id": "user-uuid",
        "user_name": "Ahmed Store",
        "user_phone": "01012345678",
        "user_subdomain": "api-ahmed",
        "module_package_id": "pkg-uuid",
        "package_name": "POS + Supplier Monthly Bundle",
        "pos": true,
        "supplier": true,
        "order_type": "renewal",
        "price": 750,
        "duration_months": 1,
        "payment_method": "manuel",
        "payment_method_details": { "id": "pm-uuid", "name": "Vodafone Cash" },
        "status": "pending",
        "reject_reason": null,
        "receipt": "https://api-ahmed.wegostores.com/uploads/receipt.jpg",
        "transaction_id": null,
        "createdAt": "2026-12-29T10:00:00.000Z",
        "updatedAt": "2026-12-29T10:00:00.000Z"
      }
    ],
    "pagination": { "total": 12, "page": 1, "limit": 10, "totalPages": 2 }
  }
}
```

### 3.2 Filter Lists & Dashboard Counts
- `GET /api/super_admin/user-module-orders/lists?lang=en` -> `{ "users": [...], "module_packages": [...], "payment_methods": [...] }`
- `GET /api/super_admin/user-module-orders/counts` -> `{ "counts": { "pending": 3, "approve": 20, "reject": 1, "total": 24 } }`

### 3.3 Get Single Order Details
- **Method & Path:** `GET /api/super_admin/user-module-orders/:id`
- **Response (`200 OK`):** `{ "success": true, "data": { "user_module_order": { ... } } }`

### 3.4 Create Module Order Manually (Super Admin)
- **Method & Path:** `POST /api/super_admin/user-module-orders`
- **Request Body:**
```json
{
  "user_id": "user-uuid",
  "module_package_id": "pkg-uuid",
  "price": 750,
  "duration_months": 1,
  "payment_method_id": "pm-uuid",
  "payment_method": "manuel"
}
```

### 3.5 Approve or Reject Module Order (الموافقة أو الرفض)
- **Method & Path:** `PATCH /api/super_admin/user-module-orders/:id/status`
- **Path Params:** `id` (Order UUID)
- **Request Body (Approve):**
```json
{
  "status": "approve"
}
```
- **Response on Approve (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "message": "Module order approved and subscription activated",
    "subscription": {
      "id": "sub-uuid",
      "is_renewal": true,
      "start_date": "2026-12-29",
      "end_date": "2027-02-28"
    }
  }
}
```
- **Request Body (Reject — `reject_reason` is REQUIRED):**
```json
{
  "status": "reject",
  "reject_reason": "Receipt image is unclear, please re-upload"
}
```
- **Response on Reject (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "message": "Module order rejected",
    "status": "reject",
    "reject_reason": "Receipt image is unclear, please re-upload"
  }
}
```

### 3.6 Delete Module Order
- **Method & Path:** `DELETE /api/super_admin/user-module-orders/:id`
- **Response (`200 OK`):** `{ "success": true, "data": { "message": "Module order deleted successfully" } }`

---

## 4. Updated Super Admin Users Endpoints (`/api/super_admin/users`)

### 4.1 `GET /api/super_admin/users/lists`
Now returns **both** E-Commerce `packages` and monthly `module_packages`:
```json
{
  "success": true,
  "data": {
    "packages": [ ... ],
    "module_packages": [
      { "id": "uuid", "name": "POS + Supplier Bundle", "price": 750, "duration_months": 1, "pos": true, "supplier": true, "features": { ... } }
    ]
  }
}
```

### 4.2 `GET /api/super_admin/users` & `GET /api/super_admin/users/:id`
Each user object now includes a `modules` object showing live entitlements and active subscriptions:
```json
{
  "modules": {
    "pos": true,
    "supplier": true,
    "pos_override": false,
    "supplier_override": false,
    "features": { "pos_core": true, "branches": true, "suppliers": true, ... },
    "active_subscriptions": [
      {
        "id": "sub-uuid",
        "package_id": "pkg-uuid",
        "package_name": "POS + Supplier Bundle",
        "pos": true,
        "supplier": true,
        "start_date": "2026-12-29",
        "end_date": "2027-01-29",
        "days_remaining": 31,
        "expiring_soon": false,
        "source": "super_admin"
      }
    ]
  }
}
```

### 4.3 `PUT /api/super_admin/users/:id` (Direct Activation / Renewal / Override)
- **Example URL:** `PUT https://super.wegostores.com/api/super_admin/users/150f56ba-ef0a-438e-9e35-9d8e3be582e0`
- **Headers:** `Authorization: Bearer <token>`, `Content-Type: application/json`
- **New Optional Body Fields (alongside existing `name`, `email`, `package_id`, `wallet`, etc.):**
```json
{
  "module_package_id": "pkg-uuid",
  "module_packages": [
    {
      "package_id": "pkg-uuid-1",
      "duration_months": 3,
      "start_date": "2026-12-29",
      "end_date": "2027-03-29"
    }
  ],
  "pos_override": false,
  "supplier_override": false,
  "cancel_subscription_ids": ["old-sub-uuid"]
}
```
- **Behavior:**
  - Sending `module_package_id` or `module_packages[]` activates or extends the subscription(s) immediately with `source: "super_admin"` and syncs `pos_setting.enabled` inside the tenant schema.
  - Sending `pos_override: true` or `supplier_override: true` grants direct access without requiring a package row.
  - Sending `cancel_subscription_ids` cancels those active subscriptions and re-syncs tenant access immediately.
- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "message": "User updated successfully",
    "modules": {
      "pos": true,
      "supplier": true,
      "pos_override": false,
      "supplier_override": false,
      "features": { ... },
      "active_subscriptions": [ ... ]
    }
  }
}
```
