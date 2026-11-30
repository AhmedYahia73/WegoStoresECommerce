import { Request, Response } from "express";
import { db } from "../../models/db";
import { themes } from "../../models/schema";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";

// 1. Get All Themes (Paginated)
export async function getAllThemes(req: Request, res: Response) {
  const { page, limit, offset } = getPaginationParams(req);

  const [countResult] = await db.select({ total: sql<number>`count(*)` }).from(themes);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select()
    .from(themes)
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      themes: list,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Get Active Themes Selection for Dropdowns
export async function getThemesSelection(_req: Request, res: Response) {
  const list = await db
    .select({
      id: themes.id,
      name: themes.name,
    })
    .from(themes)
    .where(eq(themes.status, true));

  return SuccessResponse(res, { themes: list }, 200);
}

// 3. Get Theme By ID
export async function getThemeById(req: Request, res: Response) {
  const { id } = req.params;

  const row = await db.select().from(themes).where(eq(themes.id, id)).limit(1);
  if (!row[0]) {
    throw new NotFound("Theme not found");
  }

  return SuccessResponse(res, { theme: row[0] }, 200);
}

// 4. Create Theme
export async function createTheme(req: Request, res: Response) {
  const { name, status } = req.body;
  const trimmedName = name.trim();

  const existing = await db
    .select({ id: themes.id })
    .from(themes)
    .where(eq(themes.name, trimmedName))
    .limit(1);

  if (existing[0]) {
    throw new ConflictError("Theme name already exists");
  }

  await db.insert(themes).values({
    name: trimmedName,
    status: status !== undefined ? status : true,
  });

  return SuccessResponse(res, { message: "Theme created successfully" }, 201);
}

// 5. Update Theme
export async function updateTheme(req: Request, res: Response) {
  const { id } = req.params;
  const { name, status } = req.body;

  const existing = await db.select().from(themes).where(eq(themes.id, id)).limit(1);
  if (!existing[0]) {
    throw new NotFound("Theme not found");
  }

  const updateData: Partial<typeof themes.$inferInsert> = {};

  if (name !== undefined) {
    const trimmedName = name.trim();
    if (trimmedName !== existing[0].name) {
      const duplicate = await db
        .select({ id: themes.id })
        .from(themes)
        .where(and(eq(themes.name, trimmedName), ne(themes.id, id)))
        .limit(1);

      if (duplicate[0]) {
        throw new ConflictError("Theme name already exists");
      }
    }
    updateData.name = trimmedName;
  }

  if (status !== undefined) {
    updateData.status = status;
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(themes).set(updateData).where(eq(themes.id, id));
  }

  return SuccessResponse(res, { message: "Theme updated successfully" }, 200);
}

// 6. Delete Theme
export async function deleteTheme(req: Request, res: Response) {
  const { id } = req.params;

  const existing = await db.select({ id: themes.id }).from(themes).where(eq(themes.id, id)).limit(1);
  if (!existing[0]) {
    throw new NotFound("Theme not found");
  }

  await db.delete(themes).where(eq(themes.id, id));

  return SuccessResponse(res, { message: "Theme deleted successfully" }, 200);
}

// 7. Bulk Delete Themes
export async function bulkDeleteThemes(req: Request, res: Response) {
  const { ids } = req.body as { ids: string[] };

  const existing = await db.select().from(themes).where(inArray(themes.id, ids));
  if (existing.length === 0) {
    return SuccessResponse(res, { message: "No matching themes found", deletedCount: 0 }, 200);
  }

  await db.delete(themes).where(inArray(themes.id, ids));

  return SuccessResponse(
    res,
    {
      message: `${existing.length} theme(s) deleted successfully`,
      deletedCount: existing.length,
    },
    200
  );
}
