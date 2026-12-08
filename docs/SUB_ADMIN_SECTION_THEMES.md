# Sub Admin - Section Themes API Documentation

## Overview
قسم الإدارة للـ **Section Themes** من قبل الـ Sub Admin (التاجر/المتجر)
- الـ Sub Admin يقدر يستخدم الـ section themes من الـ central super_admin
- يقدر يفعل (activate) موضوع معين للقسم
- يقدر يعدل بيانات الموضوع (title, image, وغيرها)

---

## Endpoints

### 1️⃣ Get All Section Themes by Section
```
GET /api/sub_admin/section_themes?section_id=<central_section_id>&page=1&limit=10
```

**Query Parameters:**
- `section_id` (required) - معرف القسم من الـ central database
- `page` (optional) - رقم الصفحة (default: 1)
- `limit` (optional) - عدد النتائج (default: 10)

**Description:**
جلب جميع الموضوعات المتاحة لقسم معين من الـ central database

**Response:**
```json
{
  "success": true,
  "data": {
    "sectionThemes": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": "hero-modern",
        "section_id": "550e8400-e29b-41d4-a716-446655440001",
        "status": true,
        "createdAt": "2024-01-15T10:30:00Z",
        "updatedAt": "2024-01-15T10:30:00Z",
        "section": {
          "id": "550e8400-e29b-41d4-a716-446655440001",
          "name": "hero"
        }
      },
      {
        "id": "550e8400-e29b-41d4-a716-446655440002",
        "name": "hero-minimal",
        "section_id": "550e8400-e29b-41d4-a716-446655440001",
        "status": true,
        "createdAt": "2024-01-15T10:30:00Z",
        "updatedAt": "2024-01-15T10:30:00Z",
        "section": {
          "id": "550e8400-e29b-41d4-a716-446655440001",
          "name": "hero"
        }
      }
    ],
    "pagination": {
      "total": 2,
      "page": 1,
      "limit": 10,
      "pages": 1
    }
  },
  "statusCode": 200
}
```

---

### 2️⃣ Activate Section Theme
```
POST /api/sub_admin/section_themes/activate
```

**Description:**
تفعيل موضوع معين لقسم معين في متجر التاجر

**Request Body:**
```json
{
  "section_id": "550e8400-e29b-41d4-a716-446655440001",
  "section_theme_id": "550e8400-e29b-41d4-a716-446655440000"
}
```

**Body Fields:**
- `section_id` (required) - معرف القسم من الـ central database
- `section_theme_id` (required) - معرف الموضوع اللي تبغى تفعله

**Response:**
```json
{
  "success": true,
  "data": {
    "message": "Section theme activated successfully",
    "activatedTheme": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "hero-modern",
      "section_id": "550e8400-e29b-41d4-a716-446655440001",
      "status": true
    }
  },
  "statusCode": 200
}
```

---

### 3️⃣ Update Section Theme Data
```
PUT /api/sub_admin/section_themes/data
```

**Description:**
تعديل بيانات الموضوع المفعل (title, image, وأي بيانات أخرى تخص الموضوع)

**Request Body:**
```json
{
  "section_name": "hero",
  "section_theme_name": "hero-modern",
  "data": [
    {
      "title": "Welcome to Our Store",
      "image": "https://example.com/hero-image.jpg",
      "subtitle": "Discover amazing products",
      "button_text": "Shop Now",
      "button_link": "/products"
    },
    {
      "title": "Special Offers",
      "image": "https://example.com/offers-image.jpg",
      "subtitle": "Limited time only",
      "discount": "50%"
    }
  ]
}
```

**Body Fields:**
- `section_name` (required) - اسم القسم (مثل: "hero", "products", "testimonials")
- `section_theme_name` (required) - اسم الموضوع المفعل (مثل: "hero-modern")
- `data` (required) - مصفوفة من البيانات اللي تخص الموضوع:
  - `title` (string) - العنوان الرئيسي
  - `image` (string) - رابط الصورة
  - وأي حقول إضافية حسب نوع الموضوع

**Response:**
```json
{
  "success": true,
  "data": {
    "message": "Section theme data updated successfully",
    "updatedData": {
      "section_name": "hero",
      "section_theme_name": "hero-modern",
      "data": [
        {
          "title": "Welcome to Our Store",
          "image": "https://example.com/hero-image.jpg",
          "subtitle": "Discover amazing products",
          "button_text": "Shop Now",
          "button_link": "/products"
        }
      ],
      "updatedAt": "2024-01-15T14:45:00Z"
    }
  },
  "statusCode": 200
}
```

---

## Error Responses

### 400 Bad Request
```json
{
  "success": false,
  "error": "Invalid section ID format",
  "statusCode": 400
}
```

### 404 Not Found - Section Theme
```json
{
  "success": false,
  "error": "Section theme not found",
  "statusCode": 404
}
```

### 404 Not Found - Section
```json
{
  "success": false,
  "error": "Section not found",
  "statusCode": 404
}
```

### 409 Conflict
```json
{
  "success": false,
  "error": "Section theme already activated for this section",
  "statusCode": 409
}
```

### 401 Unauthorized
```json
{
  "success": false,
  "error": "Unauthorized - Admin access required",
  "statusCode": 401
}
```

---

## Authentication
جميع الـ endpoints تحتاج على:
- **Header**: `Authorization: Bearer <sub_admin_token>`
- **Role**: Sub Admin (التاجر/إدارة المتجر)

---

## Data Persistence
- البيانات المدخلة (title, image, etc.) يتم تخزينها في جدول منفصل للـ tenant
- كل متجر (tenant) له بياناته الخاصة المستقلة
- الـ section themes من الـ central database تعتبر templates
- التاجر يستخدم هذه الـ templates و يملأ البيانات الخاصة به

---

## Workflow Example

**الخطوة 1:** جلب الموضوعات المتاحة للقسم
```bash
GET /api/sub_admin/section_themes?section_id=550e8400-e29b-41d4-a716-446655440001&page=1&limit=10
```

**الخطوة 2:** تفعيل موضوع معين
```bash
POST /api/sub_admin/section_themes/activate
{
  "section_id": "550e8400-e29b-41d4-a716-446655440001",
  "section_theme_id": "550e8400-e29b-41d4-a716-446655440000"
}
```

**الخطوة 3:** ملء بيانات الموضوع المفعل
```bash
PUT /api/sub_admin/section_themes/data
{
  "section_name": "hero",
  "section_theme_name": "hero-modern",
  "data": [
    {
      "title": "أهلاً بك في متجرنا",
      "image": "https://example.com/my-hero.jpg",
      "button_text": "اطلب الآن"
    }
  ]
}
```

---

## Notes
- الـ section themes هي templates محددة مسبقاً من قبل الـ super admin
- كل tenant (متجر) يفعل الموضوع اللي يبغاه و يملأ البيانات الخاصة به
- يمكن تغيير البيانات في أي وقت بـ PUT endpoint
- الـ images يفضل أن تكون من CDN أو server مستقل
