import { Request, Response } from "express";
import { and, eq, inArray, ne, sql, SQL } from "drizzle-orm";
import { db } from "../../models/db";
import { sections, themes } from "../../models/schema";
import { ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";

// 1. Get All Sections (Paginated)
export async function getAllSections(req: Request, res: Response) {
  const { page, limit, offset } = getPaginationParams(req);
  const themeIdFilter =
    typeof req.query.theme_id === "string" && req.query.theme_id.trim()
      ? req.query.theme_id.trim()
      : undefined;
  const statusFilter =
    typeof req.query.status === "string"
      ? req.query.status === "true" || req.query.status === "1"
      : undefined;

  const conditions: SQL[] = [];
  if (themeIdFilter) {
    conditions.push(eq(sections.theme_id, themeIdFilter));
  }
  if (statusFilter !== undefined) {
    conditions.push(eq(sections.status, statusFilter));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(sections)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select({
      id: sections.id,
      name: sections.name,
      theme_id: sections.theme_id,
      status: sections.status,
      createdAt: sections.createdAt,
      updatedAt: sections.updatedAt,
      theme: {
        id: themes.id,
        name: themes.name,
      },
    })
    .from(sections)
    .leftJoin(themes, eq(sections.theme_id, themes.id))
    .where(whereClause)
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      sections: list,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Get Relational Lists for Sections (Active Themes for Selection)
export async function getSectionsLists(_req: Request, res: Response) {
  const activeThemes = await db
    .select({
      id: themes.id,
      name: themes.name,
    })
    .from(themes)
    .where(eq(themes.status, true));

  return SuccessResponse(res, { themes: activeThemes }, 200);
}

// 3. Get Section By ID
export async function getSectionById(req: Request, res: Response) {
  const { id } = req.params;

  const [row] = await db
    .select({
      id: sections.id,
      name: sections.name,
      theme_id: sections.theme_id,
      status: sections.status,
      createdAt: sections.createdAt,
      updatedAt: sections.updatedAt,
      theme: {
        id: themes.id,
        name: themes.name,
      },
    })
    .from(sections)
    .leftJoin(themes, eq(sections.theme_id, themes.id))
    .where(eq(sections.id, id))
    .limit(1);

  if (!row) {
    throw new NotFound("Section not found");
  }

  return SuccessResponse(res, { section: row }, 200);
}

// 4. Create Section
export async function createSection(req: Request, res: Response) {
  const { name, theme_id, status } = req.body;
  const trimmedName = name.trim();

  const [themeRow] = await db
    .select({ id: themes.id })
    .from(themes)
    .where(eq(themes.id, theme_id))
    .limit(1);

  if (!themeRow) {
    throw new NotFound("Theme not found");
  }

  const [existing] = await db
    .select({ id: sections.id })
    .from(sections)
    .where(and(eq(sections.name, trimmedName), eq(sections.theme_id, theme_id)))
    .limit(1);

  if (existing) {
    throw new ConflictError("Section name already exists for this theme");
  }

  await db.insert(sections).values({
    name: trimmedName,
    theme_id,
    status: status !== undefined ? status : true,
  });

  return SuccessResponse(res, { message: "Section created successfully" }, 201);
}

// 5. Update Section
export async function updateSection(req: Request, res: Response) {
  const { id } = req.params;
  const { name, theme_id, status } = req.body;

  const [existing] = await db
    .select()
    .from(sections)
    .where(eq(sections.id, id))
    .limit(1);

  if (!existing) {
    throw new NotFound("Section not found");
  }

  const targetThemeId = theme_id !== undefined ? theme_id : existing.theme_id;
  const targetName = name !== undefined ? name.trim() : existing.name;

  if (theme_id !== undefined) {
    const [themeRow] = await db
      .select({ id: themes.id })
      .from(themes)
      .where(eq(themes.id, theme_id))
      .limit(1);

    if (!themeRow) {
      throw new NotFound("Theme not found");
    }
  }

  if (targetName !== existing.name || targetThemeId !== existing.theme_id) {
    const [duplicate] = await db
      .select({ id: sections.id })
      .from(sections)
      .where(
        and(
          eq(sections.name, targetName),
          eq(sections.theme_id, targetThemeId),
          ne(sections.id, id)
        )
      )
      .limit(1);

    if (duplicate) {
      throw new ConflictError("Section name already exists for this theme");
    }
  }

  const updateData: Partial<typeof sections.$inferInsert> = {};
  if (name !== undefined) {
    updateData.name = targetName;
  }
  if (theme_id !== undefined) {
    updateData.theme_id = targetThemeId;
  }
  if (status !== undefined) {
    updateData.status = status;
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(sections).set(updateData).where(eq(sections.id, id));
  }

  return SuccessResponse(res, { message: "Section updated successfully" }, 200);
}

// 6. Delete Section
export async function deleteSection(req: Request, res: Response) {
  const { id } = req.params;

  const [existing] = await db
    .select({ id: sections.id })
    .from(sections)
    .where(eq(sections.id, id))
    .limit(1);

  if (!existing) {
    throw new NotFound("Section not found");
  }

  await db.delete(sections).where(eq(sections.id, id));

  return SuccessResponse(res, { message: "Section deleted successfully" }, 200);
}

// 7. Bulk Delete Sections
export async function bulkDeleteSections(req: Request, res: Response) {
  const { ids } = req.body as { ids: string[] };

  const existing = await db.select().from(sections).where(inArray(sections.id, ids));
  if (existing.length === 0) {
    return SuccessResponse(res, { message: "No matching sections found", deletedCount: 0 }, 200);
  }

  await db.delete(sections).where(inArray(sections.id, ids));

  return SuccessResponse(
    res,
    {
      message: `${existing.length} section(s) deleted successfully`,
      deletedCount: existing.length,
    },
    200
  );
}
