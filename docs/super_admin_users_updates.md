# Super Admin Users API — Documentation & Changelog

Base URL: `https://super.wegostores.com`

---

## شرح التعديلات (Summary of Changes)

1. **تعديل حقل `subdomain` في Fetch All (`GET /api/super_admin/users`)**:
   - يتم حذف البادئة `api-` من قيمة الـ `subdomain` المخزنة في قاعدة البيانات وتحويلها إلى رابط مباشر للمتجر على الدومين الرئيسي (`wegostores.com` أو قيمة `PLESK_PARENT_DOMAIN` / `PARENT_DOMAIN`).
   - مثال: `api-zara` ← `https://zara.wegostores.com`.
   - تم التعديل على نفس المفتاح `subdomain` مباشرة بدون إضافة مفاتيح مكررة.
   - ملاحظة: في `GET /api/super_admin/users/:id` يبقى `subdomain` كما هو بدون تحويل لرابط حتى يعمل نموذج التعديل (Edit Form) بشكل طبيعي.

2. **تعديل صيغة `createdAt` في Fetch All (`GET /api/super_admin/users`)**:
   - تم تنسيق `createdAt` بصيغة `YYYY-MM-DD HH:mm` (مثال: `2026-12-31 11:36`) بدلاً من صيغة ISO الطويلة.

3. **إضافة حقل `sales_name` (اختياري / Optional)**:
   - تم إضافة العمود `sales_name VARCHAR(255) NULL` إلى جدول `users` في قاعدة البيانات المركزية (`src/models/central/users.ts`, `src/models/setup.ts`, `src/utils/syncCentralSchema.ts`).
   - يمكن إرسال `sales_name` كحقل اختياري عند إنشاء مستخدم جديد (`POST /api/super_admin/users`) أو تعديله (`PUT /api/super_admin/users/:id`)، كما يمكن إرسال `null` أو نص فارغ لمسح القيمة عند التعديل.
   - يظهر الحقل `sales_name` في استجابة كل من `GET /api/super_admin/users` و `GET /api/super_admin/users/:id`.

4. **تشغيل الـ Migration على السيرفر**:
   - بعد رفع التعديلات يجب تشغيل الأمر التالي لإضافة العمود `sales_name` على جدول `users` الحالي بدون فقدان أي بيانات:
     ```bash
     npm run db:migrate
     ```

---

## Common Headers

جميع الـ Endpoints التالية تتطلب صلاحية Super Admin:

| Header | Required | Value / Example | Description |
| --- | --- | --- | --- |
| `Authorization` | Yes | `Bearer <SUPER_ADMIN_JWT_TOKEN>` | توكن السوبر أدمن |
| `Content-Type` | Yes (POST/PUT) | `application/json` | نوع محتوى الـ Request Body |

---

## 1. Fetch All Users (Paginated)

**Endpoint:** `GET /api/super_admin/users`

### Headers
- `Authorization: Bearer <SUPER_ADMIN_JWT_TOKEN>`

### Query Params

| Param | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `page` | number | No | `1` | رقم الصفحة |
| `limit` | number | No | `10` | عدد العناصر في الصفحة |
| `lang` | string | No | First active lang | لغة أسماء الباقات والموديولات (مثال: `ar`, `en`) |

**Example URL:**
`GET https://super.wegostores.com/api/super_admin/users?page=1&limit=10&lang=ar`

### Response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "users": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": "Ahmed Ali",
        "email": "ahmed@example.com",
        "subdomain": "https://zara.wegostores.com",
        "phone": "+201001234567",
        "sales_name": "Mohamed Hassan",
        "package_id": "11111111-2222-3333-4444-555555555555",
        "package_name": "الباقة الاحترافية",
        "package_names": {
          "ar": "الباقة الاحترافية",
          "en": "Pro Package"
        },
        "orders_from": 0,
        "orders_to": 500,
        "orders": 12,
        "orders_count": 12,
        "wallet": "150.00",
        "start_date": "2026-12-01",
        "end_date": "2027-01-01",
        "date_blocked": null,
        "createdAt": "2026-12-31 11:36",
        "updatedAt": "2026-12-31T09:36:57.000Z",
        "modules": {
          "pos": true,
          "supplier": false
        }
      }
    ],
    "pagination": {
      "total": 45,
      "page": 1,
      "limit": 10,
      "totalPages": 5
    }
  }
}
```

---

## 2. Fetch User By ID

**Endpoint:** `GET /api/super_admin/users/:id`

### Headers
- `Authorization: Bearer <SUPER_ADMIN_JWT_TOKEN>`

### Path Params

| Param | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string (UUID) | Yes | معرّف المستخدم |

### Query Params

| Param | Type | Required | Description |
| --- | --- | --- | --- |
| `lang` | string | No | لغة أسماء الباقات والموديولات (`ar`, `en`) |

### Response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Ahmed Ali",
      "email": "ahmed@example.com",
      "subdomain": "api-zara",
      "phone": "+201001234567",
      "sales_name": "Mohamed Hassan",
      "package_id": "11111111-2222-3333-4444-555555555555",
      "package_name": "الباقة الاحترافية",
      "package_names": {
        "ar": "الباقة الاحترافية",
        "en": "Pro Package"
      },
      "orders_from": 0,
      "orders_to": 500,
      "orders": 12,
      "orders_count": 12,
      "wallet": "150.00",
      "start_date": "2026-12-01",
      "end_date": "2027-01-01",
      "date_blocked": null,
      "createdAt": "2026-12-31T09:36:57.000Z",
      "updatedAt": "2026-12-31T09:36:57.000Z",
      "modules": {
        "pos": true,
        "supplier": false
      }
    }
  }
}
```

---

## 3. Add User (Create)

**Endpoint:** `POST /api/super_admin/users`

### Headers
- `Authorization: Bearer <SUPER_ADMIN_JWT_TOKEN>`
- `Content-Type: application/json`

### Request Body

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | string | Yes | اسم المستخدم / صاحب المتجر |
| `email` | string (email) | Yes | البريد الإلكتروني (فريد) |
| `subdomain` | string | Yes | اسم النطاق الفرعي (حروف وأرقام و `-` و `_` فقط، يتم تخزينه تلقائياً بصيغة `api-<name>`) |
| `phone` | string | Yes | رقم الهاتف (فريد) |
| `sales_name` | string \| null | **No (Optional)** | اسم مسؤول المبيعات (حد أقصى 255 حرف) |
| `password` | string | Yes | كلمة المرور (على الأقل 6 أحرف) |
| `package_id` | string (UUID) \| null | No | معرّف الباقة |
| `wallet` | number \| string | No | رصيد المحفظة الافتتاحي (الافتراضي `0`) |

**Example Body:**

```json
{
  "name": "Ahmed Ali",
  "email": "ahmed@example.com",
  "subdomain": "zara",
  "phone": "+201001234567",
  "sales_name": "Mohamed Hassan",
  "password": "password123",
  "package_id": "11111111-2222-3333-4444-555555555555",
  "wallet": 150
}
```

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

---

## 4. Edit User (Update)

**Endpoint:** `PUT /api/super_admin/users/:id`

### Headers
- `Authorization: Bearer <SUPER_ADMIN_JWT_TOKEN>`
- `Content-Type: application/json`

### Path Params

| Param | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string (UUID) | Yes | معرّف المستخدم المراد تعديله |

### Request Body

جميع الحقول اختيارية في التعديل:

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | string | No | اسم المستخدم |
| `email` | string (email) | No | البريد الإلكتروني |
| `subdomain` | string | No | النطاق الفرعي الجديد |
| `phone` | string | No | رقم الهاتف |
| `sales_name` | string \| null | **No (Optional)** | اسم مسؤول المبيعات (أرسل `null` أو `""` لمسح القيمة) |
| `password` | string | No | كلمة المرور الجديدة (على الأقل 6 أحرف) |
| `package_id` | string (UUID) \| null | No | معرّف الباقة (أو `null` لإلغاء الباقة) |
| `wallet` | number \| string | No | رصيد المحفظة |
| `pos_override` | boolean | No | تفعيل/تعطيل POS يدوياً |
| `supplier_override` | boolean | No | تفعيل/تعطيل Supplier يدوياً |
| `module_package_id` | string (UUID) \| null | No | تفعيل باقة موديول سريعة |
| `module_packages` | array | No | تفعيل أو تمديد عدة باقات موديولات |
| `cancel_subscription_ids` | string[] | No | إلغاء اشتراكات موديولات |
| `extras` | array | No | تفعيل أو تمديد إضافات (Extras) |
| `cancel_extra_subscription_ids` | string[] | No | إلغاء اشتراكات إضافات |

**Example Body:**

```json
{
  "name": "Ahmed Ali Updated",
  "sales_name": "Karim Adel"
}
```

### Response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "message": "User updated successfully",
    "modules": {
      "pos": true,
      "supplier": false
    }
  }
}
```
