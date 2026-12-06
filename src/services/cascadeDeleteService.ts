import { Request } from "express";
import path from "path";
import fs from "fs/promises";
import { inArray } from "drizzle-orm";
import { db, pool } from "../models/db";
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

const TENANT_FILE_SOURCES: { table: string; columns: string[] }[] = [
  { table: "brand", columns: ["logo"] },
  { table: "bundle", columns: ["image", "gallery"] },
  { table: "category", columns: ["banner", "cover_image"] },
  { table: "customer", columns: ["image"] },
  { table: "fawry", columns: ["logo"] },
  { table: "gedia", columns: ["logo"] },
  { table: "kashier", columns: ["logo"] },
  { table: "orders", columns: ["receipt"] },
  { table: "payment_method", columns: ["icon"] },
  { table: "paymob", columns: ["logo", "wallet_logo"] },
  { table: "popup", columns: ["image"] },
  { table: "products", columns: ["image", "gallery"] },
  { table: "product_values", columns: ["image"] },
  { table: "settings", columns: ["logo"] },
  { table: "warranty", columns: ["logo"] },
];

function getTenantUploadRoots(): string[] {
  const candidates = [
    process.env.TENANT_UPLOADS_DIR ? path.resolve(process.env.TENANT_UPLOADS_DIR) : null,
    path.resolve(__dirname, "../../../TenantECommerce/uploads"),
    path.resolve(__dirname, "../../../SubAdminECommerce/uploads"),
    path.resolve(__dirname, "../../../public/uploads"),
    path.resolve(__dirname, "../../uploads"),
  ].filter((p): p is string => Boolean(p));

  return Array.from(new Set(candidates));
}

function extractRelativeUploadPath(urlOrPath: string): string | null {
  if (!urlOrPath) return null;
  let rel = urlOrPath.trim();
  if (!rel) return null;

  if (rel.startsWith("http://") || rel.startsWith("https://")) {
    try {
      rel = new URL(rel).pathname;
    } catch {
      return null;
    }
  }
  rel = rel.replace(/^\/+/, "");
  if (rel.startsWith("uploads/")) {
    rel = rel.slice("uploads/".length);
  }
  return rel || null;
}

function collectFileValues(val: unknown, out: Set<string>): void {
  if (!val) return;
  if (Array.isArray(val)) {
    for (const item of val) collectFileValues(item, out);
    return;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          collectFileValues(parsed, out);
          return;
        }
      } catch {
        // Not JSON array
      }
    }
    const rel = extractRelativeUploadPath(trimmed);
    if (rel) out.add(rel);
  }
}

/**
 * Deletes all uploaded files belonging to a tenant before dropping its schema:
 * 1. Scans all file columns in the tenant schema (handles legacy flat uploads).
 * 2. Removes the tenant's dedicated `uploads/<subdomain>` directory recursively.
 */
export async function deleteTenantUploads(subdomain: string): Promise<void> {
  const safeSubdomain = subdomain.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeSubdomain) return;

  const uploadRoots = getTenantUploadRoots();
  const filePathsToDelete = new Set<string>();

  const connection = await pool.getConnection();
  try {
    for (const { table, columns } of TENANT_FILE_SOURCES) {
      try {
        const selectCols = columns.map((c) => `\`${c}\``).join(", ");
        const [rows] = (await connection.query(
          `SELECT ${selectCols} FROM \`${safeSubdomain}\`.\`${table}\`;`
        )) as any[];

        if (Array.isArray(rows)) {
          for (const row of rows) {
            for (const col of columns) {
              collectFileValues(row[col], filePathsToDelete);
            }
          }
        }
      } catch {
        // Ignore if table or schema does not exist
      }
    }
  } finally {
    connection.release();
  }

  const folderNames = Array.from(
    new Set([safeSubdomain, safeSubdomain.replace(/^api-/i, "")].filter(Boolean))
  );

  for (const root of uploadRoots) {
    for (const rel of filePathsToDelete) {
      const fullPath = path.join(root, rel);
      await fs.unlink(fullPath).catch(() => {});
    }

    for (const folderName of folderNames) {
      const tenantFolder = path.join(root, folderName);
      await fs.rm(tenantFolder, { recursive: true, force: true }).catch(() => {});
    }
  }

  // Also trigger TenantECommerce internal cleanup endpoint (handles separate Plesk/OS users)
  const tenantApiUrl = process.env.TENANT_API_URL?.replace(/\/+$/, "");
  const internalSecret = process.env.INTERNAL_API_SECRET;
  if (tenantApiUrl && internalSecret) {
    try {
      await fetch(`${tenantApiUrl}/api/internal/tenant-uploads/${encodeURIComponent(safeSubdomain)}`, {
        method: "DELETE",
        headers: {
          "x-internal-secret": internalSecret,
        },
      });
    } catch {
      // Ignore network errors so user deletion still completes
    }
  }
}
