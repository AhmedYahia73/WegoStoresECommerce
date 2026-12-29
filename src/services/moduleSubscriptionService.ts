import { randomUUID } from "crypto";
import { and, desc, eq, gte } from "drizzle-orm";
import { db, pool } from "../models/db";
import {
  modulePackages,
  normalizeModuleFeatures,
  POS_FEATURE_KEYS,
  SUPPLIER_FEATURE_KEYS,
  userModuleSubscriptions,
  users,
  type ModuleFeaturesMap,
} from "../models/schema";
import { NotFound } from "../Errors";
import { getLocalizedText, parseJsonIfNeeded } from "../utils/localization";

const CAIRO_TZ = "Africa/Cairo";

export function getCairoTodayStr(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CAIRO_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function addMonthsSafe(baseStr: string, monthsToAdd: number): string {
  const [year, month, day] = baseStr.slice(0, 10).split("-").map(Number);
  const totalMonths = year * 12 + (month - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthIndex = ((totalMonths % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, maxDay);
  return `${targetYear}-${String(targetMonthIndex + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

export function computeDaysRemaining(endDateStr: string, todayStr: string = getCairoTodayStr()): number {
  const end = new Date(`${endDateStr.slice(0, 10)}T00:00:00.000Z`).getTime();
  const today = new Date(`${todayStr.slice(0, 10)}T00:00:00.000Z`).getTime();
  return Math.max(0, Math.ceil((end - today) / (24 * 60 * 60 * 1000)));
}

/**
 * Syncs `pos_setting.enabled` inside the tenant's wildcard MySQL database so legacy POS flags stay aligned.
 */
export async function syncTenantPosSettingFlag(subdomain: string, enabled: boolean): Promise<void> {
  if (!subdomain) return;
  const conn = await pool.getConnection();
  try {
    await conn.query(
      `UPDATE \`${subdomain}\`.\`pos_setting\` SET \`enabled\` = ?;`,
      [enabled ? 1 : 0]
    );
  } catch {
    // Ignore if tenant schema or pos_setting table does not exist yet
  } finally {
    conn.release();
  }
}

/**
 * Inserts an in-app notification directly into a tenant's `notifications` table.
 */
export async function pushTenantNotification(
  subdomain: string,
  body: string,
  type: string = "package_expiry"
): Promise<void> {
  if (!subdomain) return;
  const conn = await pool.getConnection();
  try {
    await conn.query(
      `INSERT INTO \`${subdomain}\`.\`notifications\` (\`id\`, \`type\`, \`body\`, \`is_read\`) VALUES (UUID(), ?, ?, 0);`,
      [type, body]
    );
  } catch {
    // Fallback if older tenant schema has no `type` column
    try {
      await conn.query(
        `INSERT INTO \`${subdomain}\`.\`notifications\` (\`id\`, \`body\`, \`is_read\`) VALUES (UUID(), ?, 0);`,
        [body]
      );
    } catch {
      // Ignore if notifications table doesn't exist
    }
  } finally {
    conn.release();
  }
}

/**
 * Computes effective module entitlements for a tenant user as the Union (OR) of:
 * 1. All active non-expired `user_module_subscriptions` rows (`status = 'active' AND end_date >= today`)
 * 2. Direct Super Admin boolean overrides (`users.pos_override`, `users.supplier_override`)
 */
export async function getUserEffectiveModules(userId: string, lang?: string) {
  const todayStr = getCairoTodayStr();

  const [[userRow], subRows] = await Promise.all([
    db
      .select({
        id: users.id,
        subdomain: users.subdomain,
        pos_override: users.pos_override,
        supplier_override: users.supplier_override,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1),
    db
      .select({
        sub: userModuleSubscriptions,
        pkg: modulePackages,
      })
      .from(userModuleSubscriptions)
      .innerJoin(modulePackages, eq(userModuleSubscriptions.module_package_id, modulePackages.id))
      .where(
        and(
          eq(userModuleSubscriptions.user_id, userId),
          eq(userModuleSubscriptions.status, "active"),
          gte(userModuleSubscriptions.end_date, todayStr)
        )
      )
      .orderBy(desc(userModuleSubscriptions.end_date)),
  ]);

  const posOverride = Boolean(userRow?.pos_override);
  const supplierOverride = Boolean(userRow?.supplier_override);

  const features: Record<string, boolean> = {};
  for (const k of POS_FEATURE_KEYS) features[k] = posOverride;
  for (const k of SUPPLIER_FEATURE_KEYS) features[k] = supplierOverride;

  let posActive = posOverride;
  let supplierActive = supplierOverride;

  const activeSubscriptions = subRows.map(({ sub, pkg }) => {
    const pkgFeatures = normalizeModuleFeatures(
      Boolean(pkg.pos),
      Boolean(pkg.supplier),
      parseJsonIfNeeded(pkg.features) as ModuleFeaturesMap
    );

    if (pkg.pos) posActive = true;
    if (pkg.supplier) supplierActive = true;

    for (const k of POS_FEATURE_KEYS) {
      if (pkgFeatures[k]) {
        features[k] = true;
        posActive = true;
      }
    }
    for (const k of SUPPLIER_FEATURE_KEYS) {
      if (pkgFeatures[k]) {
        features[k] = true;
        supplierActive = true;
      }
    }

    const daysRemaining = computeDaysRemaining(sub.end_date, todayStr);

    return {
      id: sub.id,
      package_id: pkg.id,
      package_name: getLocalizedText(pkg.name, lang),
      pos: Boolean(pkg.pos),
      supplier: Boolean(pkg.supplier),
      start_date: sub.start_date,
      end_date: sub.end_date,
      days_remaining: daysRemaining,
      expiring_soon: daysRemaining <= 3,
      source: sub.source,
    };
  });

  return {
    pos: posActive,
    supplier: supplierActive,
    pos_override: posOverride,
    supplier_override: supplierOverride,
    features: features as unknown as Required<ModuleFeaturesMap>,
    active_subscriptions: activeSubscriptions,
  };
}

/**
 * Activates a new module subscription or extends an existing active one for `(userId, modulePackageId)`.
 * Also syncs `pos_setting.enabled` inside the tenant schema.
 */
export async function activateOrRenewModuleSubscription(params: {
  userId: string;
  modulePackageId: string;
  durationMonths?: number;
  startDate?: string;
  endDate?: string;
  source: "order" | "super_admin" | "wallet";
}) {
  const { userId, modulePackageId, source } = params;

  const [[userRow], [pkg]] = await Promise.all([
    db
      .select({ id: users.id, subdomain: users.subdomain })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1),
    db
      .select()
      .from(modulePackages)
      .where(eq(modulePackages.id, modulePackageId))
      .limit(1),
  ]);

  if (!userRow) throw new NotFound("User not found");
  if (!pkg) throw new NotFound("Module package not found");

  const todayStr = getCairoTodayStr();
  const months = Math.max(1, Math.trunc(params.durationMonths ?? pkg.duration_months ?? 1));

  const [existingActive] = await db
    .select()
    .from(userModuleSubscriptions)
    .where(
      and(
        eq(userModuleSubscriptions.user_id, userId),
        eq(userModuleSubscriptions.module_package_id, modulePackageId),
        eq(userModuleSubscriptions.status, "active"),
        gte(userModuleSubscriptions.end_date, todayStr)
      )
    )
    .orderBy(desc(userModuleSubscriptions.end_date))
    .limit(1);

  let subscriptionId: string;
  let finalStartDate: string;
  let finalEndDate: string;
  let isRenewal = false;

  if (existingActive) {
    isRenewal = true;
    subscriptionId = existingActive.id;
    finalStartDate = params.startDate || existingActive.start_date;
    finalEndDate = params.endDate || addMonthsSafe(existingActive.end_date, months);

    await db
      .update(userModuleSubscriptions)
      .set({
        start_date: finalStartDate,
        end_date: finalEndDate,
        expiry_notified: false,
        status: "active",
      })
      .where(eq(userModuleSubscriptions.id, existingActive.id));
  } else {
    subscriptionId = randomUUID();
    finalStartDate = params.startDate || todayStr;
    finalEndDate = params.endDate || addMonthsSafe(finalStartDate, months);

    await db.insert(userModuleSubscriptions).values({
      id: subscriptionId,
      user_id: userId,
      module_package_id: modulePackageId,
      start_date: finalStartDate,
      end_date: finalEndDate,
      status: "active",
      expiry_notified: false,
      source,
    });
  }

  // Recompute effective modules and sync tenant pos_setting.enabled
  const effective = await getUserEffectiveModules(userId);
  await syncTenantPosSettingFlag(userRow.subdomain, effective.pos);

  return {
    subscriptionId,
    isRenewal,
    start_date: finalStartDate,
    end_date: finalEndDate,
    effective,
  };
}
