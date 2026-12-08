import { Request, Response } from "express";
import { and, eq, inArray, ne, sql, SQL } from "drizzle-orm";
import { db } from "../../models/db";
import { sectionThemes, sections } from "../../models/schema";
import { ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";

// 1. Get All Section Themes (Paginated)
export async function getAllSectionThemes(req: Request, res: Response) {
  const { page, limit, offset } = getPaginationParams(req);
  const sectionIdFilter =
    typeof req.query.section_id === "string" && req.query.section_id.trim()
      ? req.query.section_id.trim()
      : undefined;
  const statusFilter =
    typeof req.query.status === "string"
      ? req.query.status === "true" || req.query.status === "1"
      : undefined;

  const conditions: SQL[] = [];
  if (sectionIdFilter) {
    conditions.push(eq(sectionThemes.section_id, sectionIdFilter));
  }
  if (statusFilter !== undefined) {
    conditions.push(eq(sectionThemes.status, statusFilter));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(sectionThemes)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select({
      id: sectionThemes.id,
      name: sectionThemes.name,
      section_id: sectionThemes.section_id,
      status: sectionThemes.status,
      createdAt: sectionThemes.createdAt,
      updatedAt: sectionThemes.updatedAt,
      section: {
        id: sections.id,
        name: sections.name,
      },
    })
    .from(sectionThemes)
    .leftJoin(sections, eq(sectionThemes.section_id, sections.id))
    .where(whereClause)
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      sectionThemes: list,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Get Section Themes by Section ID (Paginated)
export async function getSectionThemesBySection(req: Request, res: Response) {
  const { section_id } = req.query;
  const { page, limit, offset } = getPaginationParams(req);
  const statusFilter =
    typeof req.query.status === "string"
      ? req.query.status === "true" || req.query.status === "1"
      : undefined;

  if (!section_id || typeof section_id !== "string") {
    throw new Error("Section ID is required");
  }

  const [sectionRow] = await db
    .select({ id: sections.id })
    .from(sections)
    .where(eq(sections.id, section_id))
    .limit(1);

  if (!sectionRow) {
    throw new NotFound("Section not found");
  }

  const conditions: SQL[] = [eq(sectionThemes.section_id, section_id)];
  if (statusFilter !== undefined) {
    conditions.push(eq(sectionThemes.status, statusFilter));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(sectionThemes)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select({
      id: sectionThemes.id,
      name: sectionThemes.name,
      section_id: sectionThemes.section_id,
      status: sectionThemes.status,
      createdAt: sectionThemes.createdAt,
      updatedAt: sectionThemes.updatedAt,
      section: {
        id: sections.id,
        name: sections.name,
      },
    })
    .from(sectionThemes)
    .leftJoin(sections, eq(sectionThemes.section_id, sections.id))
    .where(whereClause)
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      sectionThemes: list,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 3. Get Relational Lists for Section Themes (Active Sections for Selection)
export async function getSectionThemesLists(_req: Request, res: Response) {
  const activeSections = await db
    .select({
      id: sections.id,
      name: sections.name,
    })
    .from(sections)
    .where(eq(sections.status, true));

  return SuccessResponse(res, { sections: activeSections }, 200);
}

// 4. Get Section Theme By ID
export async function getSectionThemeById(req: Request, res: Response) {
  const { id } = req.params;

  const [row] = await db
    .select({
      id: sectionThemes.id,
      name: sectionThemes.name,
      section_id: sectionThemes.section_id,
      status: sectionThemes.status,
      createdAt: sectionThemes.createdAt,
      updatedAt: sectionThemes.updatedAt,
      section: {
        id: sections.id,
        name: sections.name,
      },
    })
    .from(sectionThemes)
    .leftJoin(sections, eq(sectionThemes.section_id, sections.id))
    .where(eq(sectionThemes.id, id))
    .limit(1);

  if (!row) {
    throw new NotFound("Section theme not found");
  }

  return SuccessResponse(res, { sectionTheme: row }, 200);
}

// 5. Create Section Theme
export async function createSectionTheme(req: Request, res: Response) {
  const { name, section_id, status } = req.body;
  const trimmedName = name.trim();

  const [sectionRow] = await db
    .select({ id: sections.id })
    .from(sections)
    .where(eq(sections.id, section_id))
    .limit(1);

  if (!sectionRow) {
    throw new NotFound("Section not found");
  }

  const [existing] = await db
    .select({ id: sectionThemes.id })
    .from(sectionThemes)
    .where(and(eq(sectionThemes.name, trimmedName), eq(sectionThemes.section_id, section_id)))
    .limit(1);

  if (existing) {
    throw new ConflictError("Section theme name already exists for this section");
  }

  await db.insert(sectionThemes).values({
    name: trimmedName,
    section_id,
    status: status !== undefined ? status : true,
  });

  return SuccessResponse(res, { message: "Section theme created successfully" }, 201);
}

// 6. Update Section Theme
export async function updateSectionTheme(req: Request, res: Response) {
  const { id } = req.params;
  const { name, section_id, status } = req.body;

  const [existing] = await db
    .select()
    .from(sectionThemes)
    .where(eq(sectionThemes.id, id))
    .limit(1);

  if (!existing) {
    throw new NotFound("Section theme not found");
  }

  const targetSectionId = section_id !== undefined ? section_id : existing.section_id;
  const targetName = name !== undefined ? name.trim() : existing.name;

  if (section_id !== undefined) {
    const [sectionRow] = await db
      .select({ id: sections.id })
      .from(sections)
      .where(eq(sections.id, section_id))
      .limit(1);

    if (!sectionRow) {
      throw new NotFound("Section not found");
    }
  }

  if (targetName !== existing.name || targetSectionId !== existing.section_id) {
    const [duplicate] = await db
      .select({ id: sectionThemes.id })
      .from(sectionThemes)
      .where(
        and(
          eq(sectionThemes.name, targetName),
          eq(sectionThemes.section_id, targetSectionId),
          ne(sectionThemes.id, id)
        )
      )
      .limit(1);

    if (duplicate) {
      throw new ConflictError("Section theme name already exists for this section");
    }
  }

  const updateData: Partial<typeof sectionThemes.$inferInsert> = {};
  if (name !== undefined) {
    updateData.name = targetName;
  }
  if (section_id !== undefined) {
    updateData.section_id = targetSectionId;
  }
  if (status !== undefined) {
    updateData.status = status;
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(sectionThemes).set(updateData).where(eq(sectionThemes.id, id));
  }

  return SuccessResponse(res, { message: "Section theme updated successfully" }, 200);
}

// 7. Delete Section Theme
export async function deleteSectionTheme(req: Request, res: Response) {
  const { id } = req.params;

  const [existing] = await db
    .select({ id: sectionThemes.id })
    .from(sectionThemes)
    .where(eq(sectionThemes.id, id))
    .limit(1);

  if (!existing) {
    throw new NotFound("Section theme not found");
  }

  await db.delete(sectionThemes).where(eq(sectionThemes.id, id));

  return SuccessResponse(res, { message: "Section theme deleted successfully" }, 200);
}

// 8. Bulk Delete Section Themes
export async function bulkDeleteSectionThemes(req: Request, res: Response) {
  const { ids } = req.body as { ids: string[] };

  const existing = await db.select().from(sectionThemes).where(inArray(sectionThemes.id, ids));
  if (existing.length === 0) {
    return SuccessResponse(res, { message: "No matching section themes found", deletedCount: 0 }, 200);
  }

  await db.delete(sectionThemes).where(inArray(sectionThemes.id, ids));

  return SuccessResponse(
    res,
    {
      message: `${existing.length} section theme(s) deleted successfully`,
      deletedCount: existing.length,
    },
    200
  );
}
