import { Request, Response } from "express";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "../../models/db";
import {
  modulePackages,
  normalizeModuleFeatures,
  userModuleOrders,
  userModuleSubscriptions,
  type ModuleFeaturesMap,
} from "../../models/schema";
import { ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { buildPaginationMeta, getPaginationParams } from "../../utils/pagination";

function formatPackage(item: typeof modulePackages.$inferSelect, lang?: string) {
  const pos = Boolean(item.pos);
  const supplier = Boolean(item.supplier);
  return {
    id: item.id,
    name: getLocalizedText(item.name, lang),
    names: parseJsonIfNeeded(item.name),
    description: item.description ? getLocalizedText(item.description, lang) : null,
    descriptions: item.description ? parseJsonIfNeeded(item.description) : null,
    price: Number(item.price),
    service_fees: Number(item.service_fees ?? 0),
    duration_months: item.duration_months,
    pos,
    supplier,
    features: normalizeModuleFeatures(pos, supplier, parseJsonIfNeeded(item.features) as ModuleFeaturesMap),
    status: Boolean(item.status),
    sort: item.sort,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export async function getAllModulePackages(req: Request, res: Response) {
  const lang = req.query.lang as string | undefined;
  const { page, limit, offset } = getPaginationParams(req);

  const conds = [];
  if (req.query.pos === "true") conds.push(eq(modulePackages.pos, true));
  if (req.query.supplier === "true") conds.push(eq(modulePackages.supplier, true));
  if (req.query.status === "true") conds.push(eq(modulePackages.status, true));
  if (req.query.status === "false") conds.push(eq(modulePackages.status, false));

  const whereClause = conds.length > 0 ? and(...conds) : undefined;

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(modulePackages)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const rows = await db
    .select()
    .from(modulePackages)
    .where(whereClause)
    .orderBy(asc(modulePackages.sort), asc(modulePackages.price))
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      module_packages: rows.map((r) => formatPackage(r, lang)),
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

export async function getModulePackagesSelection(req: Request, res: Response) {
  const lang = req.query.lang as string | undefined;
  const rows = await db
    .select()
    .from(modulePackages)
    .where(eq(modulePackages.status, true))
    .orderBy(asc(modulePackages.sort), asc(modulePackages.price));

  return SuccessResponse(
    res,
    {
      module_packages: rows.map((r) => ({
        id: r.id,
        name: getLocalizedText(r.name, lang),
        price: Number(r.price),
        service_fees: Number(r.service_fees ?? 0),
        duration_months: r.duration_months,
        pos: Boolean(r.pos),
        supplier: Boolean(r.supplier),
        features: normalizeModuleFeatures(
          Boolean(r.pos),
          Boolean(r.supplier),
          parseJsonIfNeeded(r.features) as ModuleFeaturesMap
        ),
      })),
    },
    200
  );
}

export async function getModulePackageById(req: Request, res: Response) {
  const lang = req.query.lang as string | undefined;
  const [row] = await db
    .select()
    .from(modulePackages)
    .where(eq(modulePackages.id, req.params.id))
    .limit(1);
  if (!row) throw new NotFound("Module package not found");

  return SuccessResponse(res, { module_package: formatPackage(row, lang) }, 200);
}

export async function createModulePackage(req: Request, res: Response) {
  const { name, description, price, service_fees, duration_months, pos, supplier, features, status, sort } =
    req.body;
  const normalizedFeatures = normalizeModuleFeatures(Boolean(pos), Boolean(supplier), features);

  await db.insert(modulePackages).values({
    name: parseJsonIfNeeded(name),
    description: description ? parseJsonIfNeeded(description) : null,
    price: Number(price).toFixed(2),
    service_fees: Number(service_fees ?? 0).toFixed(2),
    duration_months: Math.trunc(Number(duration_months || 1)),
    pos: Boolean(pos),
    supplier: Boolean(supplier),
    features: normalizedFeatures,
    status: status !== undefined ? Boolean(status) : true,
    sort: Math.trunc(Number(sort || 0)),
  });

  return SuccessResponse(res, { message: "Module package created successfully" }, 201);
}

export async function updateModulePackage(req: Request, res: Response) {
  const { id } = req.params;
  const [existing] = await db
    .select()
    .from(modulePackages)
    .where(eq(modulePackages.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Module package not found");

  const nextPos = req.body.pos !== undefined ? Boolean(req.body.pos) : Boolean(existing.pos);
  const nextSupplier =
    req.body.supplier !== undefined ? Boolean(req.body.supplier) : Boolean(existing.supplier);

  const updateData: Partial<typeof modulePackages.$inferInsert> = {};
  if (req.body.name !== undefined) updateData.name = parseJsonIfNeeded(req.body.name);
  if (req.body.description !== undefined) {
    updateData.description = req.body.description ? parseJsonIfNeeded(req.body.description) : null;
  }
  if (req.body.price !== undefined) updateData.price = Number(req.body.price).toFixed(2);
  if (req.body.service_fees !== undefined) {
    updateData.service_fees = Number(req.body.service_fees).toFixed(2);
  }
  if (req.body.duration_months !== undefined) {
    updateData.duration_months = Math.trunc(Number(req.body.duration_months));
  }
  if (req.body.pos !== undefined) updateData.pos = nextPos;
  if (req.body.supplier !== undefined) updateData.supplier = nextSupplier;
  if (req.body.pos !== undefined || req.body.supplier !== undefined || req.body.features !== undefined) {
    const mergedRaw =
      req.body.features !== undefined
        ? { ...(parseJsonIfNeeded(existing.features) || {}), ...req.body.features }
        : req.body.pos !== undefined || req.body.supplier !== undefined
          ? undefined
          : parseJsonIfNeeded(existing.features);
    updateData.features = normalizeModuleFeatures(nextPos, nextSupplier, mergedRaw);
  }
  if (req.body.status !== undefined) updateData.status = Boolean(req.body.status);
  if (req.body.sort !== undefined) updateData.sort = Math.trunc(Number(req.body.sort));

  if (Object.keys(updateData).length > 0) {
    await db.update(modulePackages).set(updateData).where(eq(modulePackages.id, id));
  }

  return SuccessResponse(res, { message: "Module package updated successfully" }, 200);
}

export async function toggleModulePackageStatus(req: Request, res: Response) {
  const { id } = req.params;
  const [existing] = await db
    .select()
    .from(modulePackages)
    .where(eq(modulePackages.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Module package not found");

  const nextStatus = req.body?.status !== undefined ? Boolean(req.body.status) : !existing.status;
  await db.update(modulePackages).set({ status: nextStatus }).where(eq(modulePackages.id, id));
  return SuccessResponse(
    res,
    { message: "Module package status updated", status: nextStatus },
    200
  );
}

export async function deleteModulePackage(req: Request, res: Response) {
  const { id } = req.params;
  const [existing] = await db
    .select({ id: modulePackages.id })
    .from(modulePackages)
    .where(eq(modulePackages.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Module package not found");

  const [[sub], [ord]] = await Promise.all([
    db
      .select({ id: userModuleSubscriptions.id })
      .from(userModuleSubscriptions)
      .where(eq(userModuleSubscriptions.module_package_id, id))
      .limit(1),
    db
      .select({ id: userModuleOrders.id })
      .from(userModuleOrders)
      .where(eq(userModuleOrders.module_package_id, id))
      .limit(1),
  ]);

  if (sub || ord) {
    throw new ConflictError(
      "Module package is linked to existing tenant subscriptions or orders; disable its status instead"
    );
  }

  await db.delete(modulePackages).where(eq(modulePackages.id, id));
  return SuccessResponse(res, { message: "Module package deleted successfully" }, 200);
}
