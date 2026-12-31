import { Request, Response } from "express";
import { db } from "../../models/db";
import {
  users,
  packages,
  orders,
  moduleExtras,
  modulePackages,
  userModuleExtraSubscriptions,
  userModuleSubscriptions,
  normalizeModuleFeatures,
  type ModuleFeaturesMap,
} from "../../models/schema";
import {
  activateOrRenewModuleExtraSubscription,
  activateOrRenewModuleSubscription,
  getUserEffectiveModules,
  syncTenantPosSettingFlag,
} from "../../services/moduleSubscriptionService";
import { asc, eq, and, ne, inArray, sql } from "drizzle-orm";
import bcrypt from "bcrypt";
import { ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import { getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { calculateSubscriptionEndDate } from "../../utils/subscription";
import { formatApiSubdomain, formatSubdomainLink, stripApiPrefix } from "../../utils/subdomain";
import { provisionTenantUser } from "../../services/tenantProvisionService";
import { assertNotAffiliateSubdomain } from "../../services/affiliateDomainService";
import {
  renameTenantSchema,
  deleteTenantSchema,
} from "../../services/tenantSchemaService";
import { deleteTenantUploads, deleteUserOrderFiles } from "../../services/cascadeDeleteService";

function formatDateTime(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

// 1. Get All Users (Paginated, includes package info, subscription dates & orders count)
export async function getAllUsers(req: Request, res: Response) {
  const lang = req.query.lang as string | undefined;
  const { page, limit, offset } = getPaginationParams(req);

  const [countResult] = await db.select({ total: sql<number>`count(*)` }).from(users);
  const total = Number(countResult?.total || 0);

  const allUsers = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      subdomain: users.subdomain,
      phone: users.phone,
      sales_name: users.sales_name,
      package_id: users.package_id,
      package_name: packages.name,
      orders_from: users.orders_from,
      orders_to: users.orders_to,
      orders: users.orders,
      wallet: users.wallet,
      start_date: users.start_date,
      end_date: users.end_date,
      date_blocked: users.date_blocked,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .leftJoin(packages, eq(users.package_id, packages.id))
    .limit(limit)
    .offset(offset);

  // Fetch count of orders for each user from table `orders`
  const userIds = allUsers.map((u) => u.id);
  const orderCounts =
    userIds.length > 0
      ? await db
          .select({
            user_id: orders.user_id,
            count: sql<number>`count(*)`,
          })
          .from(orders)
          .where(inArray(orders.user_id, userIds))
          .groupBy(orders.user_id)
      : [];

  const countsMap = new Map<string, number>();
  for (const row of orderCounts) {
    countsMap.set(row.user_id, Number(row.count || 0));
  }

  const formattedUsers = await Promise.all(
    allUsers.map(async (user) => ({
      ...user,
      subdomain: formatSubdomainLink(user.subdomain),
      createdAt: formatDateTime(user.createdAt),
      package_name: user.package_name ? getLocalizedText(user.package_name, lang) : null,
      package_names: user.package_name ? parseJsonIfNeeded(user.package_name) : null,
      orders_count: countsMap.get(user.id) || 0,
      modules: await getUserEffectiveModules(user.id, lang),
    }))
  );

  return SuccessResponse(
    res,
    {
      users: formattedUsers,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Get Users Relational Lists (e.g. packages for user add/edit)
export async function getUsersLists(req: Request, res: Response) {
  const lang = req.query.lang as string | undefined;

  const [packagesList, modulePackagesRaw, moduleExtrasRaw] = await Promise.all([
    db
      .select({
        id: packages.id,
        name: packages.name,
        price: packages.price,
        orders_from: packages.orders_from,
        orders_to: packages.orders_to,
        sort: packages.sort,
      })
      .from(packages)
      .orderBy(asc(packages.sort)),
    db
      .select()
      .from(modulePackages)
      .where(eq(modulePackages.status, true))
      .orderBy(asc(modulePackages.sort), asc(modulePackages.price)),
    db
      .select()
      .from(moduleExtras)
      .where(eq(moduleExtras.status, true))
      .orderBy(asc(moduleExtras.sort), asc(moduleExtras.createdAt)),
  ]);

  const formattedPackages = packagesList.map((pkg) => ({
    id: pkg.id,
    name: getLocalizedText(pkg.name, lang),
    price: pkg.price,
    orders_from: pkg.orders_from,
    orders_to: pkg.orders_to,
    sort: pkg.sort,
  }));

  const formattedModulePackages = modulePackagesRaw.map((mp) => ({
    id: mp.id,
    name: getLocalizedText(mp.name, lang),
    price: Number(mp.price),
    service_fees: Number(mp.service_fees ?? 0),
    duration_months: mp.duration_months,
    pos: Boolean(mp.pos),
    supplier: Boolean(mp.supplier),
    features: normalizeModuleFeatures(
      Boolean(mp.pos),
      Boolean(mp.supplier),
      parseJsonIfNeeded(mp.features) as ModuleFeaturesMap
    ),
  }));

  const formattedModuleExtras = moduleExtrasRaw.map((ex) => ({
    id: ex.id,
    name: getLocalizedText(ex.name, lang),
    is_once: Boolean(ex.is_once),
    price: ex.price !== null ? Number(ex.price) : null,
    monthly_price: ex.monthly_price !== null ? Number(ex.monthly_price) : null,
    yearly_price: ex.yearly_price !== null ? Number(ex.yearly_price) : null,
  }));

  return SuccessResponse(
    res,
    {
      packages: formattedPackages,
      module_packages: formattedModulePackages,
      module_extras: formattedModuleExtras,
    },
    200
  );
}

// 3. Get Users Selection (id, name, phone)
export async function getUsersSelection(req: Request, res: Response) {
  const list = await db
    .select({
      id: users.id,
      name: users.name,
      phone: users.phone,
    })
    .from(users);

  return SuccessResponse(res, { users: list }, 200);
}

// 4. Get User By ID
export async function getUserById(req: Request, res: Response) {
  const { id } = req.params;
  const lang = req.query.lang as string | undefined;

  const userRow = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      subdomain: users.subdomain,
      phone: users.phone,
      sales_name: users.sales_name,
      package_id: users.package_id,
      package_name: packages.name,
      orders_from: users.orders_from,
      orders_to: users.orders_to,
      orders: users.orders,
      wallet: users.wallet,
      start_date: users.start_date,
      end_date: users.end_date,
      date_blocked: users.date_blocked,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .leftJoin(packages, eq(users.package_id, packages.id))
    .where(eq(users.id, id))
    .limit(1);

  if (!userRow[0]) {
    throw new NotFound("User not found");
  }

  // Count orders for this user
  const [orderCountRow] = await db
    .select({ count: sql<number>`count(*)` })
    .from(orders)
    .where(eq(orders.user_id, id));

  const modules = await getUserEffectiveModules(id, lang);

  const formatted = {
    ...userRow[0],
    package_name: userRow[0].package_name ? getLocalizedText(userRow[0].package_name, lang) : null,
    package_names: userRow[0].package_name ? parseJsonIfNeeded(userRow[0].package_name) : null,
    orders_count: Number(orderCountRow?.count || 0),
    modules,
  };

  return SuccessResponse(res, { user: formatted }, 200);
}

// 5. Create User
export async function createUser(req: Request, res: Response) {
  const {
    name,
    email,
    subdomain,
    phone,
    sales_name,
    password,
    package_id,
    wallet,
    pos_override,
    supplier_override,
    module_package_id,
    module_packages,
    cancel_subscription_ids,
    extras,
    cancel_extra_subscription_ids,
  } = req.body;

  const { subdomain: apiSubdomain } = await provisionTenantUser({
    name,
    email,
    subdomain,
    phone,
    sales_name,
    password,
    package_id,
    wallet,
  });

  return SuccessResponse(
    res,
    {
      message: "User and tenant schema created successfully",
      subdomain: apiSubdomain,
    },
    201
  );
}

// 6. Update User
export async function updateUser(req: Request, res: Response) {
  const { id } = req.params;
  const {
    name,
    email,
    subdomain,
    phone,
    sales_name,
    password,
    package_id,
    wallet,
    pos_override,
    supplier_override,
    module_package_id,
    module_packages,
    cancel_subscription_ids,
    extras,
    cancel_extra_subscription_ids,
  } = req.body;

  const existingUser = await db
    .select()
    .from(users)
    .where(eq(users.id, id))
    .limit(1);

  if (!existingUser[0]) {
    throw new NotFound("User not found");
  }

  if (email && email !== existingUser[0].email) {
    const emailTaken = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, email), ne(users.id, id)))
      .limit(1);

    if (emailTaken[0]) {
      throw new ConflictError("Email already exists");
    }
  }

  const oldSubdomain = existingUser[0].subdomain;
  const normalizedSubdomain =
    subdomain !== undefined ? formatApiSubdomain(subdomain) : undefined;
  const isSubdomainChanged = Boolean(
    normalizedSubdomain && normalizedSubdomain !== oldSubdomain
  );

  if (isSubdomainChanged && normalizedSubdomain) {
    const baseSubdomain = stripApiPrefix(normalizedSubdomain);
    await assertNotAffiliateSubdomain(normalizedSubdomain);
    const subdomainTaken = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          inArray(users.subdomain, [normalizedSubdomain, baseSubdomain]),
          ne(users.id, id)
        )
      )
      .limit(1);

    if (subdomainTaken[0]) {
      throw new ConflictError("Subdomain already exists");
    }
  }

  if (phone && phone !== existingUser[0].phone) {
    const phoneTaken = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.phone, phone), ne(users.id, id)))
      .limit(1);

    if (phoneTaken[0]) {
      throw new ConflictError("Phone already exists");
    }
  }

  const updateData: Partial<typeof users.$inferInsert> = {};
  if (name !== undefined) updateData.name = name;
  if (email !== undefined) updateData.email = email;
  if (normalizedSubdomain !== undefined) updateData.subdomain = normalizedSubdomain;
  if (phone !== undefined) updateData.phone = phone;
  if (sales_name !== undefined) {
    updateData.sales_name = sales_name ? sales_name.trim() || null : null;
  }
  if (password !== undefined) {
    updateData.password = await bcrypt.hash(password, 10);
  }
  if (wallet !== undefined) {
    updateData.wallet = String(wallet);
  }
  if (pos_override !== undefined) {
    updateData.pos_override = Boolean(pos_override);
  }
  if (supplier_override !== undefined) {
    updateData.supplier_override = Boolean(supplier_override);
  }

  // Handle package change
  if (package_id !== undefined) {
    if (package_id === null || package_id === "") {
      updateData.package_id = null;
      updateData.orders_from = 0;
      updateData.orders_to = 0;
      updateData.upgrade_notified = false;
      updateData.date_blocked = null;
      updateData.start_date = null;
      updateData.end_date = null;
    } else {
      const pkg = await db.select().from(packages).where(eq(packages.id, package_id)).limit(1);
      if (!pkg[0]) {
        throw new NotFound("Selected package not found");
      }
      const now = new Date();
      updateData.package_id = pkg[0].id;
      updateData.orders_from = pkg[0].orders_from;
      updateData.orders_to = pkg[0].orders_to;
      updateData.upgrade_notified = false;
      updateData.date_blocked = null;
      updateData.start_date = now.toISOString().split("T")[0];
      updateData.end_date = calculateSubscriptionEndDate(now);
    }
  }

  // If subdomain changed, rename the MySQL database / schema
  if (isSubdomainChanged && normalizedSubdomain) {
    await renameTenantSchema(oldSubdomain, normalizedSubdomain);
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(users).set(updateData).where(eq(users.id, id));
  }

  // Handle module package subscription cancellation if requested
  if (Array.isArray(cancel_subscription_ids) && cancel_subscription_ids.length > 0) {
    await db
      .update(userModuleSubscriptions)
      .set({ status: "canceled" })
      .where(
        and(
          eq(userModuleSubscriptions.user_id, id),
          inArray(userModuleSubscriptions.id, cancel_subscription_ids)
        )
      );
  }

  // Handle single quick module_package_id activation
  if (typeof module_package_id === "string" && module_package_id.trim()) {
    await activateOrRenewModuleSubscription({
      userId: id,
      modulePackageId: module_package_id.trim(),
      source: "super_admin",
    });
  }

  // Handle multiple module_packages activations/extensions
  if (Array.isArray(module_packages) && module_packages.length > 0) {
    for (const item of module_packages) {
      await activateOrRenewModuleSubscription({
        userId: id,
        modulePackageId: item.package_id,
        durationMonths: item.duration_months,
        startDate: item.start_date,
        endDate: item.end_date,
        source: "super_admin",
      });
    }
  }

  // Handle extra subscription cancellation if requested
  if (Array.isArray(cancel_extra_subscription_ids) && cancel_extra_subscription_ids.length > 0) {
    await db
      .update(userModuleExtraSubscriptions)
      .set({ status: "canceled" })
      .where(
        and(
          eq(userModuleExtraSubscriptions.user_id, id),
          inArray(userModuleExtraSubscriptions.id, cancel_extra_subscription_ids)
        )
      );
  }

  // Handle direct extra activation/extension
  if (Array.isArray(extras) && extras.length > 0) {
    for (const ex of extras) {
      await activateOrRenewModuleExtraSubscription({
        userId: id,
        extraId: ex.extra_id,
        billingCycle: ex.billing_cycle,
        startDate: ex.start_date,
        endDate: ex.end_date,
        source: "super_admin",
      });
    }
  }

  // Always sync tenant pos_setting.enabled whenever module overrides or subscriptions changed
  const effectiveModules = await getUserEffectiveModules(id);
  if (
    pos_override !== undefined ||
    supplier_override !== undefined ||
    module_package_id !== undefined ||
    (Array.isArray(module_packages) && module_packages.length > 0) ||
    (Array.isArray(cancel_subscription_ids) && cancel_subscription_ids.length > 0)
  ) {
    const activeSubdomain = normalizedSubdomain || oldSubdomain;
    await syncTenantPosSettingFlag(activeSubdomain, effectiveModules.pos);
  }

  return SuccessResponse(
    res,
    { message: "User updated successfully", modules: effectiveModules },
    200
  );
}

// 7. Delete User
export async function deleteUser(req: Request, res: Response) {
  const { id } = req.params;

  const existingUser = await db
    .select({ id: users.id, subdomain: users.subdomain })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);

  if (!existingUser[0]) {
    throw new NotFound("User not found");
  }

  // 1. Delete user order & wallet order receipt files from central server
  await deleteUserOrderFiles([id]);

  // 2. Delete all tenant uploaded files (products, categories, variants, etc.) before dropping schema
  await deleteTenantUploads(existingUser[0].subdomain);

  // 3. Drop tenant wildcard database/schema
  await deleteTenantSchema(existingUser[0].subdomain);

  // 4. Delete user from central database
  await db.delete(users).where(eq(users.id, id));

  return SuccessResponse(res, { message: "User and tenant schema deleted successfully" }, 200);
}
