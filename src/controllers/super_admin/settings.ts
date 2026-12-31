import { Request, Response } from "express";
import { db } from "../../models/db";
import { settings } from "../../models/schema";
import { eq } from "drizzle-orm";
import { SuccessResponse } from "../../utils/response";

function formatSettings(row: typeof settings.$inferSelect) {
  return { ...row, profitPercentage: Number(row.profitPercentage) };
}

// 1. Fetch First Settings Record
export async function getSettings(_req: Request, res: Response) {
  const rows = await db.select().from(settings).limit(1);

  return SuccessResponse(
    res,
    {
      settings: rows[0] ? formatSettings(rows[0]) : null,
    },
    200
  );
}

// 2. Create Settings If Empty or Update If Found (Upsert)
export async function upsertSettings(req: Request, res: Response) {
  const { minOrdersPerWebsitePerMonth, minClientsPerMonth, profitPercentage } = req.body;
  // Drizzle skips undefined keys, so an omitted profit field keeps its value
  const values = {
    perimission_days: Number(req.body.perimission_days),
    minOrdersPerWebsitePerMonth,
    minClientsPerMonth,
    profitPercentage:
      profitPercentage === undefined ? undefined : Number(profitPercentage).toFixed(2),
  };
  const existing = await db.select().from(settings).limit(1);

  if (existing[0]) {
    await db
      .update(settings)
      .set(values)
      .where(eq(settings.id, existing[0].id));

    const [updated] = await db
      .select()
      .from(settings)
      .where(eq(settings.id, existing[0].id))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "Settings updated successfully",
        settings: formatSettings(updated),
      },
      200
    );
  }

  await db.insert(settings).values(values);

  const [created] = await db.select().from(settings).limit(1);

  return SuccessResponse(
    res,
    {
      message: "Settings created successfully",
      settings: formatSettings(created),
    },
    201
  );
}
