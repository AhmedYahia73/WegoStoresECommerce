# توثيق APIs السوبر أدمن (`Super Admin`) — الأقسام (`Sections`)

> **Base Path:** `/api/super_admin/sections`
> **المصادقة:** جميع المسارات تتطلب `Authorization: Bearer <token>` مع صلاحية `checkOnlyAdmin()`.

---

## 1. جلب جميع الأقسام (`Get All Sections`)
- **API:** `GET /api/super_admin/sections`
- **Headers:**
  - `Authorization: Bearer <token>` (مطلوب)
- **Path Params:** لا يوجد
- **Query Params:**
  - `page` (`number`، اختياري، افتراضي `1`): رقم الصفحة.
  - `limit` (`number`، اختياري، افتراضي `10`): عدد العناصر في الصفحة.
  - `theme_id` (`UUID`، اختياري): فلترة الأقسام المرتبطة بقالب (`theme`) معين عبر جدول `theme_sections`.
  - `status` (`"true" | "false" | "1" | "0"`، اختياري): فلترة حسب الحالة.
- **Body:** لا يوجد
- **الشرح:** جلب قائمة الأقسام مع ترقيم الصفحات (`pagination`)، ويرجع مع كل قسم مصفوفة `theme_ids` ومصفوفة `themes: [{ id, name }]` للقوالب المرتبطة به.

---

## 2. جلب قائمة القوالب المرتبطة (`Get Relational Lists`)
- **API:** `GET /api/super_admin/sections/lists`
- **Headers:**
  - `Authorization: Bearer <token>` (مطلوب)
- **Path Params:** لا يوجد
- **Query Params:** لا يوجد
- **Body:** لا يوجد
- **الشرح:** جلب جميع القوالب النشطة (`themes` حيث `status = true`) بصيغة `[{ id, name }]` لاستخدامها في اختيار القوالب عند إضافة أو تعديل القسم.

---

## 3. جلب قسم محدد (`Get Section By ID`)
- **API:** `GET /api/super_admin/sections/:id`
- **Headers:**
  - `Authorization: Bearer <token>` (مطلوب)
- **Path Params:**
  - `id` (`UUID`، مطلوب): معرف القسم.
- **Query Params:** لا يوجد
- **Body:** لا يوجد
- **الشرح:** جلب تفاصيل قسم محدد بالمعرف مع `theme_ids` و`themes` المرتبطة به.

---

## 4. إنشاء قسم جديد (`Create Section`)
- **API:** `POST /api/super_admin/sections`
- **Headers:**
  - `Authorization: Bearer <token>` (مطلوب)
  - `Content-Type: application/json`
- **Path Params:** لا يوجد
- **Query Params:** لا يوجد
- **Body:**
  - `name` (`string`، مطلوب، غير فارغ): اسم القسم (يجب ألا يتكرر).
  - `theme_ids` (`UUID[]`، مطلوب، عنصر واحد على الأقل): مصفوفة معرفات القوالب (`themes`) التي سيتاح لها هذا القسم.
  - `status` (`boolean`، اختياري، افتراضي `true`): حالة التفعيل.
- **الشرح:** إنشاء قسم جديد في جدول `sections` وربطه بعدة قوالب في جدول `theme_sections` داخل Transaction بعد التحقق من وجود جميع القوالب وعدم تكرار اسم القسم.

---

## 5. تعديل قسم (`Update Section`)
- **API:** `PUT /api/super_admin/sections/:id`
- **Headers:**
  - `Authorization: Bearer <token>` (مطلوب)
  - `Content-Type: application/json`
- **Path Params:**
  - `id` (`UUID`، مطلوب): معرف القسم.
- **Query Params:** لا يوجد
- **Body:**
  - `name` (`string`، اختياري، غير فارغ): الاسم الجديد للقسم.
  - `theme_ids` (`UUID[]`، اختياري، عنصر واحد على الأقل): مصفوفة معرفات القوالب الجديدة (تستبدل الروابط القديمة بالكامل).
  - `status` (`boolean`، اختياري): حالة التفعيل.
- **الشرح:** تحديث بيانات القسم في `sections` واستبدال القوالب المرتبطة به في `theme_sections` داخل Transaction في حال إرسال `theme_ids`.

---

## 6. حذف قسم (`Delete Section`)
- **API:** `DELETE /api/super_admin/sections/:id`
- **Headers:**
  - `Authorization: Bearer <token>` (مطلوب)
- **Path Params:**
  - `id` (`UUID`، مطلوب): معرف القسم.
- **Query Params:** لا يوجد
- **Body:** لا يوجد
- **الشرح:** حذف قسم محدد من جدول `sections` (ويتم حذف روابطه في `theme_sections` و`section_themes` تلقائياً عبر `ON DELETE CASCADE`).

---

## 7. حذف جماعي للأقسام (`Bulk Delete Sections`)
- **API:** `DELETE /api/super_admin/sections/bulk`
- **Headers:**
  - `Authorization: Bearer <token>` (مطلوب)
  - `Content-Type: application/json`
- **Path Params:** لا يوجد
- **Query Params:**
  - `delete_children` (`boolean | string`، اختياري، alias: `delete_childreen`)
- **Body:**
  - `ids` (`string[]`، مطلوب، عنصر واحد على الأقل): مصفوفة معرفات الأقسام المراد حذفها.
  - `delete_children` (`boolean | string`، اختياري، alias: `delete_childreen`)
- **الشرح:** حذف مجموعة أقسام دفعة واحدة وإرجاع عدد السجلات المحذوفة (`deletedCount`).
