import { Request, Response } from "express";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "../../models/db";
import { moduleExtras, userModuleExtraSubscriptions } from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { buildPaginationMeta, getPaginationParams } from "../../utils/pagination";

function formatExtra(item: typeof moduleExtras.$inferSelect, lang?: string) {
  return {
    id: item.id,
    name: getLocalizedText(item.name, lang),
    names: parseJsonIfNeeded(item.name),
    description: item.description ? getLocalizedText(item.description, lang) : null,
    descriptions: item.description ? parseJsonIfNeeded(item.description) : null,
    is_once: Boolean(item.is_once),
    price: item.price !== null && item.price !== undefined ? Number(item.price) : null,
    monthly_price:
      item.monthly_price !== null && item.monthly_price !== undefined
        ? Number(item.monthly_price)
        : null,
    yearly_price:
      item.yearly_price !== null && item.yearly_price !== undefined
        ? Number(item.yearly_price)
        : null,
    pos: Boolean(item.pos),
    status: Boolean(item.status),
    sort: item.sort,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export async function getAllModuleExtras(req: Request, res: Response) {
  const lang = req.query.lang as string | undefined;
  const { page, limit, offset } = getPaginationParams(req);

  const conds = [];
  if (req.query.is_once === "true") conds.push(eq(moduleExtras.is_once, true));
  if (req.query.is_once === "false") conds.push(eq(moduleExtras.is_once, false));
  if (req.query.status === "true") conds.push(eq(moduleExtras.status, true));
  if (req.query.status === "false") conds.push(eq(moduleExtras.status, false));

  const whereClause = conds.length > 0 ? and(...conds) : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(moduleExtras)
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select()
    .from(moduleExtras)
    .where(whereClause)
    .orderBy(asc(moduleExtras.sort), asc(moduleExtras.createdAt))
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      module_extras: rows.map((r) => formatExtra(r, lang)),
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

export async function getModuleExtrasSelection(req: Request, res: Response) {
  const lang = req.query.lang as string | undefined;
  const rows = await db
    .select()
    .from(moduleExtras)
    .where(eq(moduleExtras.status, true))
    .orderBy(asc(moduleExtras.sort), asc(moduleExtras.createdAt));

  return SuccessResponse(
    res,
    {
      module_extras: rows.map((r) => ({
        id: r.id,
        name: getLocalizedText(r.name, lang),
        is_once: Boolean(r.is_once),
        price: r.price !== null ? Number(r.price) : null,
        monthly_price: r.monthly_price !== null ? Number(r.monthly_price) : null,
        yearly_price: r.yearly_price !== null ? Number(r.yearly_price) : null,
        pos: Boolean(r.pos),
      })),
    },
    200
  );
}

export async function getModuleExtraById(req: Request, res: Response) {
  const lang = req.query.lang as string | undefined;
  const [row] = await db
    .select()
    .from(moduleExtras)
    .where(eq(moduleExtras.id, req.params.id))
    .limit(1);
  if (!row) throw new NotFound("Module extra not found");
  return SuccessResponse(res, { module_extra: formatExtra(row, lang) }, 200);
}

export async function createModuleExtra(req: Request, res: Response) {
  const { name, description, is_once, price, monthly_price, yearly_price, pos, status, sort } =
    req.body;
  const onceFlag = Boolean(is_once);

  await db.insert(moduleExtras).values({
    name: parseJsonIfNeeded(name),
    description: description ? parseJsonIfNeeded(description) : null,
    is_once: onceFlag,
    price: onceFlag && price !== undefined && price !== null ? Number(price).toFixed(2) : null,
    monthly_price:
      !onceFlag && monthly_price !== undefined && monthly_price !== null
        ? Number(monthly_price).toFixed(2)
        : null,
    yearly_price:
      !onceFlag && yearly_price !== undefined && yearly_price !== null
        ? Number(yearly_price).toFixed(2)
        : null,
    pos: Boolean(pos),
    status: status !== undefined ? Boolean(status) : true,
    sort: Math.trunc(Number(sort || 0)),
  });

  return SuccessResponse(res, { message: "Module extra created successfully" }, 201);
}

export async function updateModuleExtra(req: Request, res: Response) {
  const { id } = req.params;
  const [existing] = await db
    .select()
    .from(moduleExtras)
    .where(eq(moduleExtras.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Module extra not found");

  const nextIsOnce =
    req.body.is_once !== undefined ? Boolean(req.body.is_once) : Boolean(existing.is_once);
  const nextPrice = req.body.price !== undefined ? req.body.price : existing.price;
  const nextMonthly =
    req.body.monthly_price !== undefined ? req.body.monthly_price : existing.monthly_price;
  const nextYearly =
    req.body.yearly_price !== undefined ? req.body.yearly_price : existing.yearly_price;

  if (nextIsOnce && (nextPrice === null || nextPrice === undefined)) {
    throw new BadRequest("price is required when is_once is true");
  }
  if (!nextIsOnce && (nextMonthly === null || nextMonthly === undefined || nextYearly === null || nextYearly === undefined)) {
    throw new BadRequest("monthly_price and yearly_price are required when is_once is false");
  }

  const updateData: Partial<typeof moduleExtras.$inferInsert> = {};
  if (req.body.name !== undefined) updateData.name = parseJsonIfNeeded(req.body.name);
  if (req.body.description !== undefined) {
    updateData.description = req.body.description ? parseJsonIfNeeded(req.body.description) : null;
  }
  if (req.body.is_once !== undefined) updateData.is_once = nextIsOnce;
  if (nextIsOnce) {
    updateData.price = Number(nextPrice).toFixed(2);
    updateData.monthly_price = null;
    updateData.yearly_price = null;
  } else {
    updateData.price = null;
    updateData.monthly_price = Number(nextMonthly).toFixed(2);
    updateData.yearly_price = Number(nextYearly).toFixed(2);
  }
  if (req.body.pos !== undefined) updateData.pos = Boolean(req.body.pos);
  if (req.body.status !== undefined) updateData.status = Boolean(req.body.status);
  if (req.body.sort !== undefined) updateData.sort = Math.trunc(Number(req.body.sort));

  await db.update(moduleExtras).set(updateData).where(eq(moduleExtras.id, id));
  return SuccessResponse(res, { message: "Module extra updated successfully" }, 200);
}

export async function toggleModuleExtraStatus(req: Request, res: Response) {
  const { id } = req.params;
  const [existing] = await db
    .select()
    .from(moduleExtras)
    .where(eq(moduleExtras.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Module extra not found");

  const nextStatus = req.body?.status !== undefined ? Boolean(req.body.status) : !existing.status;
  await db.update(moduleExtras).set({ status: nextStatus }).where(eq(moduleExtras.id, id));
  return SuccessResponse(
    res,
    { message: "Module extra status updated", status: nextStatus },
    200
  );
}

export async function deleteModuleExtra(req: Request, res: Response) {
  const { id } = req.params;
  const [existing] = await db
    .select({ id: moduleExtras.id })
    .from(moduleExtras)
    .where(eq(moduleExtras.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Module extra not found");

  const [sub] = await db
    .select({ id: userModuleExtraSubscriptions.id })
    .from(userModuleExtraSubscriptions)
    .where(eq(userModuleExtraSubscriptions.extra_id, id))
    .limit(1);
  if (sub) {
    throw new ConflictError(
      "Module extra is linked to existing tenant subscriptions; disable its status instead"
    );
  }

  await db.delete(moduleExtras).where(eq(moduleExtras.id, id));
  return SuccessResponse(res, { message: "Module extra deleted successfully" }, 200);
}
