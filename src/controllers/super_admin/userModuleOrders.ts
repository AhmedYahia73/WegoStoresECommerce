import { Request, Response } from "express";
import { and, asc, desc, eq, gte, like, lte, ne, or, sql, SQL } from "drizzle-orm";
import { db } from "../../models/db";
import {
  modulePackages,
  paymentMethods,
  userModuleOrders,
  userModuleSubscriptions,
  users,
} from "../../models/schema";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText } from "../../utils/localization";
import { buildPaginationMeta, getPaginationParams } from "../../utils/pagination";
import { deleteImage, uploadImage } from "../../utils/handleImages";
import {
  activateOrRenewModuleExtraSubscription,
  activateOrRenewModuleSubscription,
  getCairoTodayStr,
  pushTenantNotification,
} from "../../services/moduleSubscriptionService";
import { parseJsonIfNeeded } from "../../utils/localization";
import type { OrderExtraSnapshotItem } from "../../models/central/userModuleOrders";

// 1. Get All Module Orders (Paginated, excludes "faild")
export async function getAllUserModuleOrders(req: Request, res: Response) {
  const lang = req.query.lang as string | undefined;
  const { page, limit, offset } = getPaginationParams(req);
  const { user_id, module_package_id, status, order_type, from, to, search } = req.query;

  const conditions: SQL[] = [ne(userModuleOrders.status, "faild")];

  if (typeof user_id === "string" && user_id.trim()) {
    conditions.push(eq(userModuleOrders.user_id, user_id.trim()));
  }
  if (typeof module_package_id === "string" && module_package_id.trim()) {
    conditions.push(eq(userModuleOrders.module_package_id, module_package_id.trim()));
  }
  if (typeof status === "string" && ["pending", "approve", "reject"].includes(status.trim())) {
    conditions.push(eq(userModuleOrders.status, status.trim() as any));
  }
  if (typeof order_type === "string" && ["new", "renewal"].includes(order_type.trim())) {
    conditions.push(eq(userModuleOrders.order_type, order_type.trim() as any));
  }
  if (typeof from === "string" && from.trim()) {
    conditions.push(gte(userModuleOrders.createdAt, new Date(from.trim())));
  }
  if (typeof to === "string" && to.trim()) {
    const toDate = new Date(to.trim());
    toDate.setHours(23, 59, 59, 999);
    conditions.push(lte(userModuleOrders.createdAt, toDate));
  }
  if (typeof search === "string" && search.trim()) {
    const pattern = `%${search.trim()}%`;
    conditions.push(
      or(
        like(users.name, pattern),
        like(users.phone, pattern),
        like(users.subdomain, pattern)
      )!
    );
  }

  const whereClause = and(...conditions);

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(userModuleOrders)
    .leftJoin(users, eq(userModuleOrders.user_id, users.id))
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select({
      id: userModuleOrders.id,
      user_id: userModuleOrders.user_id,
      user_name: users.name,
      user_phone: users.phone,
      user_subdomain: users.subdomain,
      module_package_id: userModuleOrders.module_package_id,
      package_name: modulePackages.name,
      package_pos: modulePackages.pos,
      package_supplier: modulePackages.supplier,
      order_type: userModuleOrders.order_type,
      package_price: userModuleOrders.package_price,
      service_fees: userModuleOrders.service_fees,
      extras_total: userModuleOrders.extras_total,
      extras_snapshot: userModuleOrders.extras_snapshot,
      price: userModuleOrders.price,
      duration_months: userModuleOrders.duration_months,
      payment_method_id: userModuleOrders.payment_method_id,
      payment_method_name: paymentMethods.name,
      payment_method: userModuleOrders.payment_method,
      status: userModuleOrders.status,
      reject_reason: userModuleOrders.reject_reason,
      receipt: userModuleOrders.receipt,
      transaction_id: userModuleOrders.transaction_id,
      createdAt: userModuleOrders.createdAt,
      updatedAt: userModuleOrders.updatedAt,
    })
    .from(userModuleOrders)
    .leftJoin(users, eq(userModuleOrders.user_id, users.id))
    .leftJoin(modulePackages, eq(userModuleOrders.module_package_id, modulePackages.id))
    .leftJoin(paymentMethods, eq(userModuleOrders.payment_method_id, paymentMethods.id))
    .where(whereClause)
    .orderBy(desc(userModuleOrders.createdAt))
    .limit(limit)
    .offset(offset);

  const formatted = rows.map((r) => ({
    id: r.id,
    user_id: r.user_id,
    user_name: r.user_name,
    user_phone: r.user_phone,
    user_subdomain: r.user_subdomain,
    module_package_id: r.module_package_id,
    package_name: r.package_name ? getLocalizedText(r.package_name, lang) : null,
    pos: Boolean(r.package_pos),
    supplier: Boolean(r.package_supplier),
    order_type: r.order_type,
    package_price: Number(r.package_price ?? r.price),
    service_fees: Number(r.service_fees ?? 0),
    extras_total: Number(r.extras_total ?? 0),
    extras: ((parseJsonIfNeeded(r.extras_snapshot) || []) as OrderExtraSnapshotItem[]).map((ex) => ({
      id: ex.id,
      name: getLocalizedText(ex.name, lang),
      is_once: Boolean(ex.is_once),
      billing_cycle: ex.billing_cycle,
      price: Number(ex.price),
    })),
    price: Number(r.price),
    duration_months: r.duration_months,
    payment_method: r.payment_method,
    payment_method_details: r.payment_method_id
      ? { id: r.payment_method_id, name: r.payment_method_name ?? null }
      : null,
    status: r.status,
    reject_reason: r.reject_reason ?? null,
    receipt: r.receipt ?? null,
    transaction_id: r.transaction_id ?? null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));

  return SuccessResponse(
    res,
    {
      user_module_orders: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Relational Lists for Filter Dropdowns
export async function getUserModuleOrdersLists(req: Request, res: Response) {
  const lang = req.query.lang as string | undefined;

  const [usersList, pkgRows, pmRows] = await Promise.all([
    db.select({ id: users.id, name: users.name, phone: users.phone }).from(users),
    db
      .select()
      .from(modulePackages)
      .orderBy(asc(modulePackages.sort), asc(modulePackages.price)),
    db
      .select({ id: paymentMethods.id, name: paymentMethods.name })
      .from(paymentMethods)
      .where(eq(paymentMethods.status, true)),
  ]);

  return SuccessResponse(
    res,
    {
      users: usersList,
      module_packages: pkgRows.map((p) => ({
        id: p.id,
        name: getLocalizedText(p.name, lang),
        price: Number(p.price),
        duration_months: p.duration_months,
        pos: Boolean(p.pos),
        supplier: Boolean(p.supplier),
      })),
      payment_methods: pmRows,
    },
    200
  );
}

// 3. Status Counts for Super Admin Dashboard Badges
export async function getUserModuleOrderCounts(req: Request, res: Response) {
  const rows = await db
    .select({
      status: userModuleOrders.status,
      total: sql<number>`count(*)`,
    })
    .from(userModuleOrders)
    .where(ne(userModuleOrders.status, "faild"))
    .groupBy(userModuleOrders.status);

  const counts = { pending: 0, approve: 0, reject: 0, total: 0 };
  for (const r of rows) {
    const n = Number(r.total || 0);
    if (r.status === "pending" || r.status === "approve" || r.status === "reject") {
      counts[r.status] = n;
      counts.total += n;
    }
  }
  return SuccessResponse(res, { counts }, 200);
}

// 4. Get Single Module Order By ID
export async function getUserModuleOrderById(req: Request, res: Response) {
  const lang = req.query.lang as string | undefined;
  const [r] = await db
    .select({
      id: userModuleOrders.id,
      user_id: userModuleOrders.user_id,
      user_name: users.name,
      user_phone: users.phone,
      user_subdomain: users.subdomain,
      module_package_id: userModuleOrders.module_package_id,
      package_name: modulePackages.name,
      package_pos: modulePackages.pos,
      package_supplier: modulePackages.supplier,
      order_type: userModuleOrders.order_type,
      package_price: userModuleOrders.package_price,
      service_fees: userModuleOrders.service_fees,
      extras_total: userModuleOrders.extras_total,
      extras_snapshot: userModuleOrders.extras_snapshot,
      price: userModuleOrders.price,
      duration_months: userModuleOrders.duration_months,
      payment_method_id: userModuleOrders.payment_method_id,
      payment_method_name: paymentMethods.name,
      payment_method: userModuleOrders.payment_method,
      status: userModuleOrders.status,
      reject_reason: userModuleOrders.reject_reason,
      receipt: userModuleOrders.receipt,
      transaction_id: userModuleOrders.transaction_id,
      createdAt: userModuleOrders.createdAt,
      updatedAt: userModuleOrders.updatedAt,
    })
    .from(userModuleOrders)
    .leftJoin(users, eq(userModuleOrders.user_id, users.id))
    .leftJoin(modulePackages, eq(userModuleOrders.module_package_id, modulePackages.id))
    .leftJoin(paymentMethods, eq(userModuleOrders.payment_method_id, paymentMethods.id))
    .where(and(eq(userModuleOrders.id, req.params.id), ne(userModuleOrders.status, "faild")))
    .limit(1);

  if (!r) throw new NotFound("Module order not found");

  return SuccessResponse(
    res,
    {
      user_module_order: {
        id: r.id,
        user_id: r.user_id,
        user_name: r.user_name,
        user_phone: r.user_phone,
        user_subdomain: r.user_subdomain,
        module_package_id: r.module_package_id,
        package_name: r.package_name ? getLocalizedText(r.package_name, lang) : null,
        pos: Boolean(r.package_pos),
        supplier: Boolean(r.package_supplier),
        order_type: r.order_type,
        package_price: Number(r.package_price ?? r.price),
        service_fees: Number(r.service_fees ?? 0),
        extras_total: Number(r.extras_total ?? 0),
        extras: ((parseJsonIfNeeded(r.extras_snapshot) || []) as OrderExtraSnapshotItem[]).map((ex) => ({
          id: ex.id,
          name: getLocalizedText(ex.name, lang),
          is_once: Boolean(ex.is_once),
          billing_cycle: ex.billing_cycle,
          price: Number(ex.price),
        })),
        price: Number(r.price),
        duration_months: r.duration_months,
        payment_method: r.payment_method,
        payment_method_details: r.payment_method_id
          ? { id: r.payment_method_id, name: r.payment_method_name ?? null }
          : null,
        status: r.status,
        reject_reason: r.reject_reason ?? null,
        receipt: r.receipt ?? null,
        transaction_id: r.transaction_id ?? null,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      },
    },
    200
  );
}

// 5. Create Module Order Manually by Super Admin
export async function createUserModuleOrder(req: Request, res: Response) {
  const { user_id, module_package_id, price, duration_months, payment_method_id, payment_method, receipt } =
    req.body;

  const [[userRow], [pkg]] = await Promise.all([
    db.select({ id: users.id }).from(users).where(eq(users.id, user_id)).limit(1),
    db.select().from(modulePackages).where(eq(modulePackages.id, module_package_id)).limit(1),
  ]);
  if (!userRow) throw new NotFound("User not found");
  if (!pkg) throw new NotFound("Module package not found");

  const todayStr = getCairoTodayStr();
  const [existingSub] = await db
    .select({ id: userModuleSubscriptions.id })
    .from(userModuleSubscriptions)
    .where(
      and(
        eq(userModuleSubscriptions.user_id, user_id),
        eq(userModuleSubscriptions.module_package_id, module_package_id),
        eq(userModuleSubscriptions.status, "active"),
        gte(userModuleSubscriptions.end_date, todayStr)
      )
    )
    .limit(1);

  const receiptUrl = receipt ? await uploadImage(req, receipt, "user_module_orders") : null;

  await db.insert(userModuleOrders).values({
    user_id,
    module_package_id,
    order_type: existingSub ? "renewal" : "new",
    price: Number(price ?? pkg.price).toFixed(2),
    duration_months: Math.trunc(Number(duration_months ?? pkg.duration_months ?? 1)),
    payment_method_id: payment_method_id || null,
    payment_method: payment_method?.trim() || "manuel",
    status: "pending",
    receipt: receiptUrl || null,
  });

  return SuccessResponse(res, { message: "Module order created successfully" }, 201);
}

// 6. Approve or Reject Module Subscription / Renewal Order
export async function updateUserModuleOrderStatus(req: Request, res: Response) {
  const { id } = req.params;
  const { status, reject_reason } = req.body as {
    status: "approve" | "reject";
    reject_reason?: string | null;
  };

  const [order] = await db
    .select()
    .from(userModuleOrders)
    .where(eq(userModuleOrders.id, id))
    .limit(1);
  if (!order) throw new NotFound("Module order not found");

  if (order.status === "approve") {
    throw new BadRequest("This module order is already approved");
  }

  const [[userRow], [pkg]] = await Promise.all([
    db.select().from(users).where(eq(users.id, order.user_id)).limit(1),
    db.select().from(modulePackages).where(eq(modulePackages.id, order.module_package_id)).limit(1),
  ]);
  const pkgName = pkg ? getLocalizedText(pkg.name, "ar") || getLocalizedText(pkg.name, "en") : "Module Package";

  if (status === "approve") {
    await db
      .update(userModuleOrders)
      .set({ status: "approve", reject_reason: null })
      .where(eq(userModuleOrders.id, id));

    const activation = await activateOrRenewModuleSubscription({
      userId: order.user_id,
      modulePackageId: order.module_package_id,
      durationMonths: order.duration_months,
      source: "order",
    });

    const extrasSnap = (parseJsonIfNeeded(order.extras_snapshot) || []) as OrderExtraSnapshotItem[];
    const activatedExtras = [];
    for (const ex of extrasSnap) {
      const exAct = await activateOrRenewModuleExtraSubscription({
        userId: order.user_id,
        extraId: ex.id,
        billingCycle: ex.billing_cycle,
        source: "order",
      });
      activatedExtras.push({ extra_id: ex.id, billing_cycle: ex.billing_cycle, ...exAct });
    }

    if (userRow?.subdomain) {
      await pushTenantNotification(
        userRow.subdomain,
        `تمت الموافقة على تفعيل/تجديد باقة "${pkgName}" حتى تاريخ ${activation.end_date}.`,
        "package_activated"
      );
    }

    return SuccessResponse(
      res,
      {
        message: "Module order approved and subscription activated",
        subscription: {
          id: activation.subscriptionId,
          is_renewal: activation.isRenewal,
          start_date: activation.start_date,
          end_date: activation.end_date,
        },
        activated_extras: activatedExtras,
      },
      200
    );
  }

  const trimmedReason = reject_reason?.trim() || "";
  if (!trimmedReason) {
    throw new BadRequest("reject_reason is required when rejecting an order");
  }

  await db
    .update(userModuleOrders)
    .set({ status: "reject", reject_reason: trimmedReason })
    .where(eq(userModuleOrders.id, id));

  if (userRow?.subdomain) {
    await pushTenantNotification(
      userRow.subdomain,
      `تم رفض طلب اشتراك/تجديد باقة "${pkgName}". السبب: ${trimmedReason}`,
      "package_rejected"
    );
  }

  return SuccessResponse(
    res,
    { message: "Module order rejected", status: "reject", reject_reason: trimmedReason },
    200
  );
}

// 7. Delete Module Order
export async function deleteUserModuleOrder(req: Request, res: Response) {
  const { id } = req.params;
  const [existing] = await db
    .select()
    .from(userModuleOrders)
    .where(eq(userModuleOrders.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Module order not found");

  if (existing.receipt) {
    await deleteImage(existing.receipt).catch(() => {});
  }
  await db.delete(userModuleOrders).where(eq(userModuleOrders.id, id));
  return SuccessResponse(res, { message: "Module order deleted successfully" }, 200);
}
