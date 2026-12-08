# Section Themes API Documentation

## Overview
قسم الإدارة الكامل للـ **Section Themes** - موضوعات/نسق كل قسم

---

## Endpoints

### 1️⃣ Get All Section Themes
```
GET /api/super_admin/section_themes
```

**Query Parameters:**
- `page` (optional) - رقم الصفحة (default: 1)
- `limit` (optional) - عدد النتائج (default: 10)
- `section_id` (optional) - فلترة حسب القسم
- `status` (optional) - فلترة حسب الحالة (true/false)

**Response:**
```json
{
  "success": true,
  "data": {
    "sectionThemes": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": "Theme 1",
        "section_id": "550e8400-e29b-41d4-a716-446655440001",
        "status": true,
        "createdAt": "2024-01-15T10:30:00Z",
        "updatedAt": "2024-01-15T10:30:00Z",
        "section": {
          "id": "550e8400-e29b-41d4-a716-446655440001",
          "name": "Main Section"
        }
      }
    ],
    "pagination": {
      "total": 50,
      "page": 1,
      "limit": 10,
      "pages": 5
    }
  },
  "statusCode": 200
}
```

---

### 2️⃣ Get Section Themes by Section ID ✅
```
GET /api/super_admin/section_themes/by-section?section_id=xxx
```

**Query Parameters:**
- `section_id` (required) - معرف القسم (UUID)
- `page` (optional) - رقم الصفحة
- `limit` (optional) - عدد النتائج
- `status` (optional) - فلترة حسب الحالة

**Response:** نفس تنسيق الـ endpoint الأول

---

### 3️⃣ Get Active Sections List
```
GET /api/super_admin/section_themes/lists
```

**Response:**
```json
{
  "success": true,
  "data": {
    "sections": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440001",
        "name": "Main Section"
      },
      {
        "id": "550e8400-e29b-41d4-a716-446655440002",
        "name": "Special Section"
      }
    ]
  },
  "statusCode": 200
}
```

---

### 4️⃣ Get Section Theme by ID
```
GET /api/super_admin/section_themes/:id
```

**URL Parameters:**
- `id` (required) - معرف الموضوع (UUID)

**Response:**
```json
{
  "success": true,
  "data": {
    "sectionTheme": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Theme 1",
      "section_id": "550e8400-e29b-41d4-a716-446655440001",
      "status": true,
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-15T10:30:00Z",
      "section": {
        "id": "550e8400-e29b-41d4-a716-446655440001",
        "name": "Main Section"
      }
    }
  },
  "statusCode": 200
}
```

---

### 5️⃣ Create Section Theme
```
POST /api/super_admin/section_themes
```

**Request Body:**
```json
{
  "name": "Theme 1",
  "section_id": "550e8400-e29b-41d4-a716-446655440001",
  "status": true
}
```

**Body Fields:**
- `name` (required) - اسم الموضوع
- `section_id` (required) - معرف القسم (UUID)
- `status` (optional) - الحالة (default: true)

**Response:**
```json
{
  "success": true,
  "data": {
    "message": "Section theme created successfully"
  },
  "statusCode": 201
}
```

---

### 6️⃣ Update Section Theme
```
PUT /api/super_admin/section_themes/:id
```

**URL Parameters:**
- `id` (required) - معرف الموضوع (UUID)

**Request Body:**
```json
{
  "name": "Updated Theme",
  "section_id": "550e8400-e29b-41d4-a716-446655440001",
  "status": false
}
```

**Body Fields:**
- `name` (optional) - اسم جديد
- `section_id` (optional) - معرف قسم جديد
- `status` (optional) - حالة جديدة

**Response:**
```json
{
  "success": true,
  "data": {
    "message": "Section theme updated successfully"
  },
  "statusCode": 200
}
```

---

### 7️⃣ Delete Section Theme
```
DELETE /api/super_admin/section_themes/:id
```

**URL Parameters:**
- `id` (required) - معرف الموضوع (UUID)

**Response:**
```json
{
  "success": true,
  "data": {
    "message": "Section theme deleted successfully"
  },
  "statusCode": 200
}
```

---

### 8️⃣ Bulk Delete Section Themes
```
DELETE /api/super_admin/section_themes/bulk
```

**Request Body:**
```json
{
  "ids": [
    "550e8400-e29b-41d4-a716-446655440000",
    "550e8400-e29b-41d4-a716-446655440001"
  ]
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "message": "2 section theme(s) deleted successfully",
    "deletedCount": 2
  },
  "statusCode": 200
}
```

---

## Error Responses

### 404 Not Found
```json
{
  "success": false,
  "error": "Section theme not found",
  "statusCode": 404
}
```

### 409 Conflict
```json
{
  "success": false,
  "error": "Section theme name already exists for this section",
  "statusCode": 409
}
```

### 400 Bad Request
```json
{
  "success": false,
  "error": "Invalid section ID",
  "statusCode": 400
}
```

---

## Authentication
جميع الـ endpoints تحتاج على:
- **Header**: `Authorization: Bearer <admin_token>`
- **Role**: Admin فقط (تم التحقق من الصلاحيات بـ `checkOnlyAdmin`)

---

## Notes
- جميع الـ IDs يجب أن تكون UUID format
- الـ names يتم تقليص المسافات تلقائياً (trim)
- عند حذف قسم، سيتم حذف جميع الموضوعات المرتبطة به تلقائياً (cascade delete)
