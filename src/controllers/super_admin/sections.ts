import { Request, Response } from "express";
import { and, eq, inArray, ne, sql, SQL } from "drizzle-orm";
import { randomUUID } from "crypto";
import { db } from "../../models/db";
import { sections, themes, themeSections } from "../../models/schema";
import { ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";

interface ThemeSummary {
  id: string;
  name: string;
}

async function fetchThemesMapForSections(sectionIds: string[]): Promise<Map<string, ThemeSummary[]>> {
  const map = new Map<string, ThemeSummary[]>();
  if (sectionIds.length === 0) return map;

  const links = await db
    .select({
      section_id: themeSections.section_id,
      theme_id: themes.id,
      theme_name: themes.name,
    })
    .from(themeSections)
    .innerJoin(themes, eq(themeSections.theme_id, themes.id))
    .where(inArray(themeSections.section_id, sectionIds));

  for (const link of links) {
    const existing = map.get(link.section_id) ?? [];
    existing.push({ id: link.theme_id, name: link.theme_name });
    map.set(link.section_id, existing);
  }

  return map;
}

async function validateThemesExist(themeIds: string[]): Promise<void> {
  const foundThemes = await db
    .select({ id: themes.id })
    .from(themes)
    .where(inArray(themes.id, themeIds));

  if (foundThemes.length !== themeIds.length) {
    throw new NotFound("One or more themes not found");
  }
}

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
    conditions.push(
      inArray(
        sections.id,
        db
          .select({ section_id: themeSections.section_id })
          .from(themeSections)
          .where(eq(themeSections.theme_id, themeIdFilter))
      )
    );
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

  const sectionRows = await db
    .select({
      id: sections.id,
      name: sections.name,
      status: sections.status,
      createdAt: sections.createdAt,
      updatedAt: sections.updatedAt,
    })
    .from(sections)
    .where(whereClause)
    .limit(limit)
    .offset(offset);

  const themesMap = await fetchThemesMapForSections(sectionRows.map((s) => s.id));

  const list = sectionRows.map((row) => {
    const linkedThemes = themesMap.get(row.id) ?? [];
    return {
      ...row,
      theme_ids: linkedThemes.map((t) => t.id),
      themes: linkedThemes,
    };
  });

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
      status: sections.status,
      createdAt: sections.createdAt,
      updatedAt: sections.updatedAt,
    })
    .from(sections)
    .where(eq(sections.id, id))
    .limit(1);

  if (!row) {
    throw new NotFound("Section not found");
  }

  const themesMap = await fetchThemesMapForSections([row.id]);
  const linkedThemes = themesMap.get(row.id) ?? [];

  return SuccessResponse(
    res,
    {
      section: {
        ...row,
        theme_ids: linkedThemes.map((t) => t.id),
        themes: linkedThemes,
      },
    },
    200
  );
}

// 4. Create Section
export async function createSection(req: Request, res: Response) {
  const { name, theme_ids, status } = req.body as {
    name: string;
    theme_ids: string[];
    status?: boolean;
  };
  const trimmedName = name.trim();
  const uniqueThemeIds = [...new Set(theme_ids)];

  await validateThemesExist(uniqueThemeIds);

  const [existing] = await db
    .select({ id: sections.id })
    .from(sections)
    .where(eq(sections.name, trimmedName))
    .limit(1);

  if (existing) {
    throw new ConflictError("Section name already exists");
  }

  const sectionId = randomUUID();

  await db.transaction(async (tx) => {
    await tx.insert(sections).values({
      id: sectionId,
      name: trimmedName,
      status: status !== undefined ? status : true,
    });

    await tx.insert(themeSections).values(
      uniqueThemeIds.map((themeId) => ({
        section_id: sectionId,
        theme_id: themeId,
      }))
    );
  });

  return SuccessResponse(res, { message: "Section created successfully" }, 201);
}

// 5. Update Section
export async function updateSection(req: Request, res: Response) {
  const { id } = req.params;
  const { name, theme_ids, status } = req.body as {
    name?: string;
    theme_ids?: string[];
    status?: boolean;
  };

  const [existing] = await db
    .select()
    .from(sections)
    .where(eq(sections.id, id))
    .limit(1);

  if (!existing) {
    throw new NotFound("Section not found");
  }

  const targetName = name !== undefined ? name.trim() : existing.name;

  if (name !== undefined && targetName !== existing.name) {
    const [duplicate] = await db
      .select({ id: sections.id })
      .from(sections)
      .where(and(eq(sections.name, targetName), ne(sections.id, id)))
      .limit(1);

    if (duplicate) {
      throw new ConflictError("Section name already exists");
    }
  }

  const uniqueThemeIds = theme_ids !== undefined ? [...new Set(theme_ids)] : undefined;
  if (uniqueThemeIds) {
    await validateThemesExist(uniqueThemeIds);
  }

  const updateData: Partial<typeof sections.$inferInsert> = {};
  if (name !== undefined) {
    updateData.name = targetName;
  }
  if (status !== undefined) {
    updateData.status = status;
  }

  await db.transaction(async (tx) => {
    if (Object.keys(updateData).length > 0) {
      await tx.update(sections).set(updateData).where(eq(sections.id, id));
    }

    if (uniqueThemeIds) {
      await tx.delete(themeSections).where(eq(themeSections.section_id, id));
      await tx.insert(themeSections).values(
        uniqueThemeIds.map((themeId) => ({
          section_id: id,
          theme_id: themeId,
        }))
      );
    }
  });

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
