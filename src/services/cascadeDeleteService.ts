import { Request } from "express";
import { inArray } from "drizzle-orm";
import { db } from "../models/db";
import { packages, userOrders, walletOrders } from "../models/schema";
import { ConflictError } from "../Errors";
import { deleteImage } from "../utils/handleImages";

/**
 * Reads `delete_children` (or `delete_childreen` alias) from body or query.
 * Defaults to `false` when omitted.
 */
export function shouldDeleteChildren(req: Request): boolean {
  const raw =
    req.body?.delete_children ??
    req.body?.delete_childreen ??
    req.query?.delete_children ??
    req.query?.delete_childreen;

  if (typeof raw === "boolean") return raw;
  if (typeof raw === "string") {
    const normalized = raw.trim().toLowerCase();
    return normalized === "true" || normalized === "1";
  }
  return false;
}

export async function deletePackagesWithDependencies(
  packageIds: string[],
  deleteChildren: boolean
): Promise<number> {
  if (packageIds.length === 0) return 0;

  const existing = await db.select().from(packages).where(inArray(packages.id, packageIds));
  if (existing.length === 0) return 0;

  const existingIds = existing.map((p) => p.id);

  const relatedOrders = await db
    .select({ id: userOrders.id, receipt: userOrders.receipt })
    .from(userOrders)
    .where(inArray(userOrders.package_id, existingIds));

  if (relatedOrders.length > 0 && !deleteChildren) {
    throw new ConflictError(
      "Cannot delete package(s) because they are referenced by user orders. Pass delete_children=true to delete them."
    );
  }

  if (relatedOrders.length > 0) {
    for (const order of relatedOrders) {
      if (order.receipt) await deleteImage(order.receipt);
    }
    await db.delete(userOrders).where(inArray(userOrders.package_id, existingIds));
  }

  await db.delete(packages).where(inArray(packages.id, existingIds));
  return existing.length;
}

export async function deleteUserOrderFiles(userIds: string[]): Promise<void> {
  if (userIds.length === 0) return;

  const [uOrders, wOrders] = await Promise.all([
    db
      .select({ receipt: userOrders.receipt })
      .from(userOrders)
      .where(inArray(userOrders.user_id, userIds)),
    db
      .select({ receipt: walletOrders.receipt })
      .from(walletOrders)
      .where(inArray(walletOrders.user_id, userIds)),
  ]);

  for (const order of uOrders) {
    if (order.receipt) await deleteImage(order.receipt);
  }
  for (const order of wOrders) {
    if (order.receipt) await deleteImage(order.receipt);
  }
}
