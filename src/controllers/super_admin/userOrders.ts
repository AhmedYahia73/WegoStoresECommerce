import { Request, Response } from "express";
import { db } from "../../models/db";
import {
  userOrders,
  users,
  packages,
  paymentMethods,
  type UserOrderExtraItem,
} from "../../models/schema";
import { asc, eq, ne, and, gte, lte, inArray, sql, SQL } from "drizzle-orm";
import { NotFound, BadRequest } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { activateOrRenewModuleExtraSubscription } from "../../services/moduleSubscriptionService";
import { recordOrderProfit, settleAffiliateProfits } from "../../services/affiliateProfitService";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import { uploadImage, deleteImage } from "../../utils/handleImages";

function formatOrderExtras(snapshot: unknown, lang?: string) {
  return ((parseJsonIfNeeded(snapshot) || []) as UserOrderExtraItem[]).map((ex) => ({
    ...ex,
    name: getLocalizedText(ex.name, lang),
  }));
}

// 1. Get All User Orders (Paginated with filters: user_id, package_id, status, from, to date range)
export async function getAllUserOrders(req: Request, res: Response) {
  const lang = req.query.lang as string | undefined;
  const { page, limit, offset } = getPaginationParams(req);
  const { user_id, package_id, status, from, to } = req.query;

  const conditions: SQL[] = [ne(userOrders.status, "faild")];

  if (user_id && typeof user_id === "string") {
    conditions.push(eq(userOrders.user_id, user_id));
  }
  if (package_id && typeof package_id === "string") {
    conditions.push(eq(userOrders.package_id, package_id));
  }
  if (status && typeof status === "string") {
    conditions.push(eq(userOrders.status, status as any));
  }
  if (from && typeof from === "string") {
    conditions.push(gte(userOrders.createdAt, new Date(from)));
  }
  if (to && typeof to === "string") {
    const toDate = new Date(to);
    toDate.setHours(23, 59, 59, 999);
    conditions.push(lte(userOrders.createdAt, toDate));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(userOrders)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select({
      id: userOrders.id,
      price: userOrders.price,
      user_id: userOrders.user_id,
      user_name: users.name,
      user_phone: users.phone,
      package_id: userOrders.package_id,
      package_name: packages.name,
      payment_method_id: userOrders.payment_method_id,
      payment_method_name: paymentMethods.name,
      payment_method: userOrders.payment_method,
      status: userOrders.status,
      reject_reason: userOrders.reject_reason,
      receipt: userOrders.receipt,
      platform_price: userOrders.platform_price,
      extras: userOrders.extras_snapshot,
      createdAt: userOrders.createdAt,
      updatedAt: userOrders.updatedAt,
    })
    .from(userOrders)
    .leftJoin(users, eq(userOrders.user_id, users.id))
    .leftJoin(packages, eq(userOrders.package_id, packages.id))
    .leftJoin(paymentMethods, eq(userOrders.payment_method_id, paymentMethods.id))
    .where(whereClause)
    .limit(limit)
    .offset(offset);

  const formatted = list.map((item) => ({
    id: item.id,
    price: item.price,
    user_id: item.user_id,
    user_name: item.user_name,
    user_phone: item.user_phone,
    package_id: item.package_id,
    package_name: item.package_name ? getLocalizedText(item.package_name, lang) : null,
    payment_method: item.payment_method,
    payment_method_id: item.payment_method_id
      ? {
          id: item.payment_method_id,
          name: item.payment_method_name ?? null,
        }
      : null,
    status: item.status,
    reject_reason: item.reject_reason,
    receipt: item.receipt,
    platform_price: item.platform_price,
    extras: formatOrderExtras(item.extras, lang),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  }));

  return SuccessResponse(
    res,
    {
      user_orders: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Relational Lists Endpoint: fetch users [id, name, phone] and packages [id, name localized]
export async function getUserOrdersLists(req: Request, res: Response) {
  const lang = req.query.lang as string | undefined;

  const usersList = await db
    .select({
      id: users.id,
      name: users.name,
      phone: users.phone,
    })
    .from(users);

  const packagesList = await db
    .select({
      id: packages.id,
      name: packages.name,
      price: packages.price,
      orders_from: packages.orders_from,
      orders_to: packages.orders_to,
      sort: packages.sort,
    })
    .from(packages)
    .orderBy(asc(packages.sort));

  const formattedPackages = packagesList.map((pkg) => ({
    id: pkg.id,
    name: getLocalizedText(pkg.name, lang),
    price: pkg.price,
    orders_from: pkg.orders_from,
    orders_to: pkg.orders_to,
    sort: pkg.sort,
  }));

  const paymentMethodsList = await db
    .select({
      id: paymentMethods.id,
      name: paymentMethods.name,
    })
    .from(paymentMethods)
    .where(eq(paymentMethods.status, true));

  return SuccessResponse(
    res,
    {
      users: usersList,
      packages: formattedPackages,
      payment_methods: paymentMethodsList,
    },
    200
  );
}

// 3. Get User Order By ID
export async function getUserOrderById(req: Request, res: Response) {
  const { id } = req.params;
  const lang = req.query.lang as string | undefined;

  const row = await db
    .select({
      id: userOrders.id,
      price: userOrders.price,
      user_id: userOrders.user_id,
      user_name: users.name,
      user_phone: users.phone,
      package_id: userOrders.package_id,
      package_name: packages.name,
      payment_method_id: userOrders.payment_method_id,
      payment_method_name: paymentMethods.name,
      payment_method: userOrders.payment_method,
      status: userOrders.status,
      reject_reason: userOrders.reject_reason,
      receipt: userOrders.receipt,
      platform_price: userOrders.platform_price,
      extras: userOrders.extras_snapshot,
      createdAt: userOrders.createdAt,
      updatedAt: userOrders.updatedAt,
    })
    .from(userOrders)
    .leftJoin(users, eq(userOrders.user_id, users.id))
    .leftJoin(packages, eq(userOrders.package_id, packages.id))
    .leftJoin(paymentMethods, eq(userOrders.payment_method_id, paymentMethods.id))
    .where(and(eq(userOrders.id, id), ne(userOrders.status, "faild")))
    .limit(1);

  if (!row[0]) throw new NotFound("Order not found");

  const { payment_method_name, ...orderData } = row[0];
  const formatted = {
    ...orderData,
    extras: formatOrderExtras(orderData.extras, lang),
    package_name: row[0].package_name ? getLocalizedText(row[0].package_name, lang) : null,
    payment_method: row[0].payment_method,
    payment_method_id: row[0].payment_method_id
      ? {
          id: row[0].payment_method_id,
          name: payment_method_name ?? null,
        }
      : null,
  };

  return SuccessResponse(res, { user_order: formatted }, 200);
}

// 4. Create User Order
export async function createUserOrder(req: Request, res: Response) {
  const { package_id, price, user_id, receipt, payment_method_id, payment_method } = req.body;

  // Verify user exists
  const user = await db.select({ id: users.id }).from(users).where(eq(users.id, user_id)).limit(1);
  if (!user[0]) throw new NotFound("User not found");

  // Verify package exists
  const pkg = await db
    .select({ id: packages.id, price: packages.price })
    .from(packages)
    .where(eq(packages.id, package_id))
    .limit(1);
  if (!pkg[0]) throw new NotFound("Package not found");

  const normalizedPaymentMethodId =
    typeof payment_method_id === "string" && payment_method_id.trim()
      ? payment_method_id.trim()
      : null;

  if (normalizedPaymentMethodId) {
    const [pm] = await db
      .select({ id: paymentMethods.id })
      .from(paymentMethods)
      .where(eq(paymentMethods.id, normalizedPaymentMethodId))
      .limit(1);
    if (!pm) throw new NotFound("Payment method not found");
  }

  const resolvedPaymentMethod =
    typeof payment_method === "string" && payment_method.trim()
      ? payment_method.trim()
      : "manuel";

  const receiptUrl = receipt ? await uploadImage(req, receipt, "user_orders") : null;

  await db.insert(userOrders).values({
    package_id,
    price: String(price),
    platform_price: pkg[0].price,
    user_id,
    payment_method_id: normalizedPaymentMethodId,
    payment_method: resolvedPaymentMethod,
    status: "pending",
    receipt: receiptUrl || null,
  });

  return SuccessResponse(res, { message: "User order created successfully" }, 201);
}

// Shared helper to approve a user order: activates the package and the extras, and records the
// affiliate profit. Everything is one transaction, and the order row is locked, so an order is
// approved once even if the gateway callback and a super admin arrive together.
export async function approveUserOrderRecord(
  order: typeof userOrders.$inferSelect,
  options?: { idempotent?: boolean }
) {
  const result = await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(userOrders)
      .where(eq(userOrders.id, order.id))
      .for("update");
    if (!current) throw new NotFound("Order not found");

    const [pkg] = current.package_id
      ? await tx.select().from(packages).where(eq(packages.id, current.package_id)).limit(1)
      : [];
    if (current.package_id && !pkg) {
      throw new NotFound("Associated package not found");
    }
    const subscription = pkg
      ? { package_id: pkg.id, orders_from: pkg.orders_from, orders_to: pkg.orders_to }
      : null;

    if (current.status === "approve") {
      if (!options?.idempotent) throw new BadRequest("This order is already approved");
      return { alreadyApproved: true, subscription, affiliateId: null };
    }

    if (subscription) {
      await tx
        .update(users)
        .set({ ...subscription, upgrade_notified: false, date_blocked: null })
        .where(eq(users.id, current.user_id));
    }

    for (const extra of (parseJsonIfNeeded(current.extras_snapshot) || []) as UserOrderExtraItem[]) {
      await activateOrRenewModuleExtraSubscription({
        userId: current.user_id,
        extraId: extra.id,
        billingCycle: extra.billing_cycle,
        source: "order",
        executor: tx,
      });
    }

    await tx
      .update(userOrders)
      .set({ status: "approve", reject_reason: null })
      .where(eq(userOrders.id, current.id));

    const affiliateId = await recordOrderProfit(tx, current);
    return { alreadyApproved: false, subscription, affiliateId };
  });

  if (result.affiliateId) {
    // The payment is saved. If this fails, the scheduled settlement credits the profit later.
    await settleAffiliateProfits(result.affiliateId).catch((err) =>
      console.error("[Affiliate] Profit settlement failed:", err?.message || err)
    );
  }

  return { alreadyApproved: result.alreadyApproved, subscription: result.subscription };
}

// 5. Change Order Status (Approve or Reject)
export async function changeUserOrderStatus(req: Request, res: Response) {
  const { id } = req.params;
  const { status, reject_reason } = req.body;

  const orderRows = await db
    .select()
    .from(userOrders)
    .where(eq(userOrders.id, id))
    .limit(1);

  if (!orderRows[0]) throw new NotFound("Order not found");

  const order = orderRows[0];

  if (status === "reject") {
    if (!reject_reason || reject_reason.trim().length === 0) {
      throw new BadRequest("reject_reason is required when rejecting an order");
    }

    // An approved order already activated the package and may have paid an affiliate
    const [rejected] = await db
      .update(userOrders)
      .set({
        status: "reject",
        reject_reason,
      })
      .where(and(eq(userOrders.id, id), ne(userOrders.status, "approve")));
    if (!rejected.affectedRows) {
      throw new BadRequest("This order is already approved");
    }

    return SuccessResponse(
      res,
      { message: "Order rejected successfully", status: "reject", reject_reason },
      200
    );
  }

  if (status === "approve") {
    const { subscription } = await approveUserOrderRecord(order);

    return SuccessResponse(
      res,
      {
        message: "Order approved successfully and user subscription activated",
        status: "approve",
        subscription,
      },
      200
    );
  }

  throw new BadRequest("Invalid status");
}

// 6. Delete User Order
export async function deleteUserOrder(req: Request, res: Response) {
  const { id } = req.params;

  const existing = await db.select().from(userOrders).where(eq(userOrders.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("Order not found");

  if (existing[0].receipt) {
    await deleteImage(existing[0].receipt);
  }

  await db.delete(userOrders).where(eq(userOrders.id, id));

  return SuccessResponse(res, { message: "Order deleted successfully" }, 200);
}

// 7. Bulk Delete User Orders
export async function bulkDeleteUserOrders(req: Request, res: Response) {
  const { ids } = req.body as { ids: string[] };

  const existing = await db.select().from(userOrders).where(inArray(userOrders.id, ids));
  if (existing.length === 0) {
    return SuccessResponse(res, { message: "No matching orders found", deletedCount: 0 }, 200);
  }

  for (const order of existing) {
    if (order.receipt) {
      await deleteImage(order.receipt);
    }
  }

  await db.delete(userOrders).where(inArray(userOrders.id, ids));

  return SuccessResponse(
    res,
    {
      message: `${existing.length} order(s) deleted successfully`,
      deletedCount: existing.length,
    },
    200
  );
}
