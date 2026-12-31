# Super Admin API — Technical Q&A

---

## 1. The super admin base path.

```text
https://super.wegostores.com/api
```

---

## 2. The create-client and create-store request and response, including how a package and extras are attached.

There is **no separate endpoint** for `create-client` vs `create-store` — both are created together in a single tenant-provisioning request (each `user` in the central database represents both the client account and their store/tenant schema).

### Super Admin Endpoint
- **Method & URL:** `POST https://super.wegostores.com/api/super_admin/users`
- **Headers:**
  - `Authorization: Bearer <SUPER_ADMIN_JWT_TOKEN>`
  - `Content-Type: application/json`

### Request Body
```json
{
  "name": "Ahmed Ali",
  "email": "ahmed@example.com",
  "subdomain": "zara",
  "phone": "+201001234567",
  "sales_name": "Mohamed Hassan",
  "password": "password123",
  "package_id": "11111111-2222-3333-4444-555555555555",
  "wallet": 0
}
```
- `sales_name`, `package_id`, and `wallet` are optional.

### Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "message": "User and tenant schema created successfully",
    "subdomain": "api-zara"
  }
}
```

### How Online Packages and Extras Are Attached
- **Online Package (`packages` table):**
  - Attached directly on creation by passing `package_id` in `POST /api/super_admin/users`, or updated later via `PUT /api/super_admin/users/:id`.
  - When `package_id` is provided, the backend reads the selected row from `packages` and sets `package_id`, `orders_from`, `orders_to`, `start_date` (today), and `end_date` (1 month from start date) on the `users` record.
  - For public self-signup (`POST /api/auth/signup` + `POST /api/auth/verify`, `/api/auth/signup/google`, `/api/auth/signup/apple`), the starter online package with `sort = 1` is attached automatically.
- **Extras:**
  - There are **no extras** attached to Online `packages` today.
  - The existing `module_extras` / `extras` system belongs only to the POS & Supplier module subscriptions and is not attached during `POST /api/super_admin/users` (it can only be activated later via `PUT /api/super_admin/users/:id` or module orders).

---

## 3. Whether a package has only the one price in your sample, or also monthly and yearly prices.

An Online Package (`packages` table) has **only one `price` field (`decimal(10, 2)`)**. It does **not** have `monthly_price` or `yearly_price`.

Current `packages` fields:
- `id` (UUID)
- `name` (multilingual JSON object, e.g. `{ "ar": "...", "en": "..." }`)
- `price` (single price, `decimal(10, 2)`)
- `orders_from` (`int`)
- `orders_to` (`int | null`)
- `sort` (`int`)
- `createdAt`, `updatedAt`

---

## 4. The current settings response, so the new profit fields can be added without changing the old keys.

### Super Admin Settings Endpoints
- **Fetch:** `GET https://super.wegostores.com/api/super_admin/settings`
- **Create / Update (Upsert):** `POST https://super.wegostores.com/api/super_admin/settings`
- **Headers:** `Authorization: Bearer <SUPER_ADMIN_JWT_TOKEN>`

### Current Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "settings": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "perimission_days": 7,
      "createdAt": "2026-12-01T10:00:00.000Z",
      "updatedAt": "2026-12-15T12:30:00.000Z"
    }
  }
}
```
*(If no settings record exists yet, `"settings"` is `null`.)*

> **Important:** Keep the existing key name `perimission_days` unchanged (including its exact spelling) when adding the new profit fields.

---

## 5. How a store subdomain is created today.

1. **Optional Availability Check (Public Signup):**
   - `POST https://super.wegostores.com/api/auth/check-subdomain` sanitizes the input (lowercase `a-z`, `0-9`, `-` only), rejects reserved names (`www`, `api`, `admin`, etc.), checks uniqueness against central `users.subdomain`, and suggests an available alternative if taken.
2. **Normalization (`api-<name>`):**
   - Any submitted subdomain (e.g. `"zara"`) is normalized via `formatApiSubdomain()` and stored in central `users.subdomain` as `api-zara`.
3. **Atomic Database Provisioning (with Rollback):**
   - Inserts the tenant row into central `users`.
   - Runs `CREATE DATABASE IF NOT EXISTS \`api-zara\`` and creates all tenant tables + default seed data (languages `ar`/`en`, `admin` role, default currency/cash account, etc.).
   - Seeds the store owner record in `api-zara.admin`.
   - If any step fails, both the `users` row and the tenant schema are rolled back.
4. **Wildcard Routing (No Per-Store DNS/Plesk Provisioning):**
   - No per-store DNS record or Plesk subdomain API call is made when creating a store; routing relies on **wildcard subdomains** (`*.wegostores.com`).
   - Incoming requests to `SubAdminECommerce` resolve the tenant from the host / `x-subdomain` header, verify it against central `users.subdomain`, and execute all queries against that tenant's MySQL schema (`req.db`).
   - In `GET /api/super_admin/users`, the `api-` prefix is stripped and returned as the public storefront link: `https://zara.wegostores.com`.
