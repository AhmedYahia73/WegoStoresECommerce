# Super Admin — Monthly Module Packages, Service Fees & Extras API Documentation

> **Project:** `SuperECommerce` (Central Super Admin Backend)
> **Base URL:** `https://super.wegostores.com/api/super_admin`
> **Authentication Header (Required on all endpoints):**
> ```http
> Authorization: Bearer <SUPER_ADMIN_JWT_TOKEN>
> Content-Type: application/json
> ```

---

## 1. Summary of Changes (شرح التعديلات)

1. **`module_packages` (Monthly POS / Supplier / Bundle Packages + `service_fees`):**
   - Added `service_fees: DECIMAL(10, 2) NOT NULL DEFAULT 0.00` to `module_packages`.
   - `service_fees` is charged **once only** on a tenant's **very first module package subscription** (whether `pos`, `supplier`, or `bundle`). All subsequent subscriptions and renewals charge `service_fees = 0.00`.
2. **New CRUD: `module_extras` (`/api/super_admin/module-extras`):**
   - Optional add-ons that tenants can purchase alongside any module package (single or multiple extras in one checkout).
   - Localized multilingual `name` & `description` JSON (`{"ar": "...", "en": "..."}`) displayed according to `?lang=` on the tenant side.
   - Controlled by `is_once` boolean:
     - `is_once: true` → one-time add-on with single `price` (never expires, `end_date = null`, cannot be bought twice).
     - `is_once: false` → recurring add-on with both `monthly_price` (+1 month) and `yearly_price` (+12 months); the tenant chooses `billing_cycle: "monthly" | "yearly"` at checkout.
3. **`user_module_orders` (Full Price Breakdown + Extras Activation):**
   - Stores immutable invoice breakdown columns: `package_price`, `service_fees`, `extras_total`, `extras_snapshot`, and `price` (final total = `package_price + service_fees + extras_total`).
   - Approving an order (`PATCH /user-module-orders/:id/status` with `status: "approve"`) activates/extends BOTH the package subscription AND every extra in `extras_snapshot` inside `user_module_extra_subscriptions`.
4. **`PUT /api/super_admin/users/:id` & `GET /users/lists`:**
   - `/users/lists` now returns `module_packages` (with `service_fees`) and `module_extras`.
   - `GET /users` & `GET /users/:id` include `modules.active_extras[]`.
   - `PUT /users/:id` supports direct extra assignment (`extras[]`) and cancellation (`cancel_extra_subscription_ids[]`) alongside `module_package_id`, `module_packages[]`, `pos_override`, and `supplier_override`.

---

## 2. Module Extras CRUD (`/api/super_admin/module-extras`)

### 2.1 List All Module Extras
- **Method & Path:** `GET /api/super_admin/module-extras`
- **Headers:** `Authorization: Bearer <token>`
- **Query Params:**
  - `page` (optional, default `1`)
  - `limit` (optional, default `10`)
  - `lang` (optional, `en` | `ar`)
  - `is_once` (optional, `true` | `false`)
  - `status` (optional, `true` | `false`)
- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "module_extras": [
      {
        "id": "extra-uuid-1",
        "name": "Extra POS Terminal",
        "names": { "en": "Extra POS Terminal", "ar": "نقطة بيع إضافية" },
        "description": "Add an additional POS device",
        "descriptions": { "en": "Add an additional POS device", "ar": "إضافة جهاز كاشير إضافي" },
        "is_once": false,
        "price": null,
        "monthly_price": 100,
        "yearly_price": 1000,
        "status": true,
        "sort": 1,
        "createdAt": "2026-12-29T12:00:00.000Z",
        "updatedAt": "2026-12-29T12:00:00.000Z"
      },
      {
        "id": "extra-uuid-2",
        "name": "Hardware Setup & Training",
        "names": { "en": "Hardware Setup & Training", "ar": "تجهيز الأجهزة والتدريب" },
        "description": null,
        "descriptions": null,
        "is_once": true,
        "price": 500,
        "monthly_price": null,
        "yearly_price": null,
        "status": true,
        "sort": 2,
        "createdAt": "2026-12-29T12:00:00.000Z",
        "updatedAt": "2026-12-29T12:00:00.000Z"
      }
    ],
    "pagination": { "total": 2, "page": 1, "limit": 10, "totalPages": 1 }
  }
}
```

### 2.2 Dropdown Selection (Active Only)
- **Method & Path:** `GET /api/super_admin/module-extras/select?lang=en`
- **Response (`200 OK`):** `{ "success": true, "data": { "module_extras": [{ "id", "name", "is_once", "price", "monthly_price", "yearly_price" }] } }`

### 2.3 Get Single Module Extra
- **Method & Path:** `GET /api/super_admin/module-extras/:id?lang=en`
- **Path Params:** `id` (UUID)
- **Response (`200 OK`):** `{ "success": true, "data": { "module_extra": { ... } } }`

### 2.4 Create Module Extra
- **Method & Path:** `POST /api/super_admin/module-extras`
- **Headers:** `Authorization: Bearer <token>`, `Content-Type: application/json`
- **Body Example 1 (One-time extra, `is_once: true`):**
```json
{
  "name": { "en": "Hardware Setup", "ar": "تجهيز الأجهزة" },
  "description": { "en": "One-time onboarding fee", "ar": "رسوم تجهيز لمرة واحدة" },
  "is_once": true,
  "price": 500,
  "status": true,
  "sort": 1
}
```
- **Body Example 2 (Recurring extra, `is_once: false`):**
```json
{
  "name": { "en": "Extra POS Terminal", "ar": "نقطة بيع إضافية" },
  "is_once": false,
  "monthly_price": 100,
  "yearly_price": 1000,
  "status": true,
  "sort": 2
}
```
- **Response (`201 Created`):** `{ "success": true, "data": { "message": "Module extra created successfully" } }`

### 2.5 Update / Toggle Status / Delete Module Extra
- `PUT /api/super_admin/module-extras/:id` — Same body fields (all optional). Enforces `price` if `is_once = true`, or `monthly_price` + `yearly_price` if `is_once = false`.
- `PATCH /api/super_admin/module-extras/:id/status` — Optional body `{ "status": false }` (toggles if omitted).
- `DELETE /api/super_admin/module-extras/:id` — Blocked with `409 Conflict` if referenced by existing tenant extra subscriptions (disable status instead).

---

## 3. Module Packages CRUD (`/api/super_admin/module-packages`)

### 3.1 Endpoints
- `GET /api/super_admin/module-packages` (Query: `page`, `limit`, `lang`, `pos`, `supplier`, `status`)
- `GET /api/super_admin/module-packages/select?lang=en`
- `GET /api/super_admin/module-packages/:id?lang=en`
- `POST /api/super_admin/module-packages`
- `PUT /api/super_admin/module-packages/:id`
- `PATCH /api/super_admin/module-packages/:id/status`
- `DELETE /api/super_admin/module-packages/:id`

### 3.2 Create / Update Request Body (Updated with `service_fees`)
```json
{
  "name": { "en": "POS + Supplier Monthly Bundle", "ar": "باقة الكاشير والموردين الشهرية" },
  "description": { "en": "Full retail POS + inventory suite", "ar": "كل مزايا الكاشير والمخازن والموردين" },
  "price": 750,
  "service_fees": 250,
  "duration_months": 1,
  "pos": true,
  "supplier": true,
  "features": {
    "pos_core": true,
    "branches": true,
    "suppliers": true,
    "purchases": true,
    "payables": true
  },
  "status": true,
  "sort": 1
}
```
> *Note: Any omitted feature boolean defaults to `pos` (for POS keys) or `supplier` (for Supplier keys).*

---

## 4. Super Admin Module Orders (`/api/super_admin/user-module-orders`)

### 4.1 Endpoints
- `GET /api/super_admin/user-module-orders` (Query: `page`, `limit`, `lang`, `status=pending|approve|reject`, `order_type=new|renewal`, `user_id`, `module_package_id`, `from`, `to`, `search`)
- `GET /api/super_admin/user-module-orders/lists?lang=en`
- `GET /api/super_admin/user-module-orders/counts`
- `GET /api/super_admin/user-module-orders/:id?lang=en`
- `POST /api/super_admin/user-module-orders`
- `PATCH /api/super_admin/user-module-orders/:id/status`
- `DELETE /api/super_admin/user-module-orders/:id`

### 4.2 Order Response Shape (Updated with Breakdown & Extras)
```json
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
  "order_type": "new",
  "package_price": 750,
  "service_fees": 250,
  "extras_total": 600,
  "extras": [
    { "id": "extra-uuid-1", "name": "Extra POS Terminal", "is_once": false, "billing_cycle": "monthly", "price": 100 },
    { "id": "extra-uuid-2", "name": "Hardware Setup", "is_once": true, "billing_cycle": "once", "price": 500 }
  ],
  "price": 1600,
  "duration_months": 1,
  "payment_method": "manuel",
  "payment_method_details": { "id": "pm-uuid", "name": "Vodafone Cash" },
  "status": "pending",
  "reject_reason": null,
  "receipt": "https://api-ahmed.wegostores.com/uploads/receipt.jpg",
  "createdAt": "2026-12-29T12:00:00.000Z"
}
```

### 4.3 Approve or Reject (`PATCH /api/super_admin/user-module-orders/:id/status`)
- **Approve Body:** `{ "status": "approve" }`
  - Activates/extends the package subscription AND activates/extends every extra in `extras_snapshot`.
  - Pushes an in-app notification to the tenant's `notifications` table.
  - **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "message": "Module order approved and subscription activated",
    "subscription": { "id": "sub-uuid", "is_renewal": false, "start_date": "2026-12-29", "end_date": "2027-01-29" },
    "activated_extras": [
      { "extra_id": "extra-uuid-1", "billing_cycle": "monthly", "subscriptionId": "esub-1", "start_date": "2026-12-29", "end_date": "2027-01-29" },
      { "extra_id": "extra-uuid-2", "billing_cycle": "once", "subscriptionId": "esub-2", "start_date": "2026-12-29", "end_date": null }
    ]
  }
}
```
- **Reject Body:** `{ "status": "reject", "reject_reason": "Receipt image is unclear" }` (`reject_reason` is required).

---

## 5. Updated Super Admin Users Endpoints (`/api/super_admin/users`)

- **`GET /api/super_admin/users/lists?lang=en`**: Returns `{ packages, module_packages, module_extras }`.
- **`GET /api/super_admin/users` & `GET /api/super_admin/users/:id`**: Each user includes `modules` with `active_subscriptions[]` AND `active_extras[]`.
- **`PUT /api/super_admin/users/:id`** (Direct Activation / Override / Cancel):
```json
{
  "module_package_id": "pkg-uuid",
  "module_packages": [
    { "package_id": "pkg-uuid", "duration_months": 3, "start_date": "2026-12-29", "end_date": "2027-03-29" }
  ],
  "extras": [
    { "extra_id": "extra-uuid-once" },
    { "extra_id": "extra-uuid-recurring", "billing_cycle": "yearly" }
  ],
  "pos_override": false,
  "supplier_override": false,
  "cancel_subscription_ids": ["old-sub-uuid"],
  "cancel_extra_subscription_ids": ["old-extra-sub-uuid"]
}
```
