import { Request, Response } from "express";
import { and, desc, eq, like, or, sql } from "drizzle-orm";
import { db } from "../../models/db";
import { affiliatePayouts, affiliates, payoutMethods } from "../../models/schema";
import { ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getListParams } from "../../utils/pagination";
import { parseJsonIfNeeded } from "../../utils/localization";
import { getAffiliateWallet } from "../../services/affiliateProfitService";

function formatMethod(row: typeof payoutMethods.$inferSelect) {
  return { ...row, inputs: parseJsonIfNeeded(row.inputs) };
}

async function findMethod(id: string) {
  const [row] = await db.select().from(payoutMethods).where(eq(payoutMethods.id, id)).limit(1);
  if (!row) throw new NotFound("Payout method not found");
  return row;
}

export async function listPayoutMethods(req: Request, res: Response) {
  const { page, limit, offset, search } = getListParams(req);
  const where = search ? like(payoutMethods.name, `%${search}%`) : undefined;
  const [[count], rows] = await Promise.all([
    db.select({ total: sql<number>`count(*)` }).from(payoutMethods).where(where),
    db
      .select()
      .from(payoutMethods)
      .where(where)
      .orderBy(desc(payoutMethods.createdAt))
      .limit(limit)
      .offset(offset),
  ]);
  return SuccessResponse(
    res,
    { items: rows.map(formatMethod), page, limit, total: Number(count?.total || 0) },
    200
  );
}

export async function createPayoutMethod(req: Request, res: Response) {
  const { name, inputs, status } = req.body;
  await db.insert(payoutMethods).values({ name: name.trim(), inputs, status });
  return SuccessResponse(res, { message: "Payout method created successfully" }, 201);
}

export async function updatePayoutMethod(req: Request, res: Response) {
  const row = await findMethod(req.params.id);
  const { name, inputs, status } = req.body;
  if (name !== undefined || inputs !== undefined || status !== undefined) {
    await db
      .update(payoutMethods)
      .set({ name: name?.trim(), inputs, status })
      .where(eq(payoutMethods.id, row.id));
  }
  return SuccessResponse(res, { message: "Payout method updated successfully" }, 200);
}

export async function deletePayoutMethod(req: Request, res: Response) {
  const row = await findMethod(req.params.id);
  const [used] = await db
    .select({ id: affiliatePayouts.id })
    .from(affiliatePayouts)
    .where(eq(affiliatePayouts.payout_method_id, row.id))
    .limit(1);
  if (used) {
    throw new ConflictError("Payout method is used by payouts; set its status to inactive instead");
  }
  await db.delete(payoutMethods).where(eq(payoutMethods.id, row.id));
  return SuccessResponse(res, { message: "Payout method deleted successfully" }, 200);
}

export async function listAffiliatePayouts(req: Request, res: Response) {
  const { page, limit, offset, search } = getListParams(req);
  const { status, affiliateId } = req.query as Record<string, string | undefined>;
  const where = and(
    status ? eq(affiliatePayouts.status, status as "pending" | "accepted" | "rejected") : undefined,
    affiliateId ? eq(affiliatePayouts.affiliate_id, affiliateId) : undefined,
    search
      ? or(like(affiliates.name, `%${search}%`), like(affiliates.email, `%${search}%`))
      : undefined
  );
  const [[count], rows] = await Promise.all([
    db
      .select({ total: sql<number>`count(*)` })
      .from(affiliatePayouts)
      .innerJoin(affiliates, eq(affiliatePayouts.affiliate_id, affiliates.id))
      .where(where),
    db
      .select({
        payout: affiliatePayouts,
        affiliate_name: affiliates.name,
        method_name: payoutMethods.name,
      })
      .from(affiliatePayouts)
      .innerJoin(affiliates, eq(affiliatePayouts.affiliate_id, affiliates.id))
      .innerJoin(payoutMethods, eq(affiliatePayouts.payout_method_id, payoutMethods.id))
      .where(where)
      .orderBy(desc(affiliatePayouts.createdAt))
      .limit(limit)
      .offset(offset),
  ]);

  return SuccessResponse(
    res,
    {
      items: rows.map(({ payout, affiliate_name, method_name }) => ({
        id: payout.id,
        affiliateId: payout.affiliate_id,
        affiliateName: affiliate_name,
        amount: Number(payout.amount),
        status: payout.status,
        paymentMethod: { id: payout.payout_method_id, name: method_name },
        inputs: parseJsonIfNeeded(payout.inputs),
        rejectReason: payout.reject_reason,
        createdAt: payout.createdAt,
        decidedAt: payout.decided_at,
      })),
      page,
      limit,
      total: Number(count?.total || 0),
    },
    200
  );
}

/** Decides a pending payout. The affiliate row is locked, so its balance cannot be spent twice. */
async function decidePayout(id: string, status: "accepted" | "rejected", reason: string | null) {
  const [found] = await db
    .select({ affiliate_id: affiliatePayouts.affiliate_id })
    .from(affiliatePayouts)
    .where(eq(affiliatePayouts.id, id))
    .limit(1);
  if (!found) throw new NotFound("Payout not found");

  await db.transaction(async (tx) => {
    // Lock before any plain read: the transaction's snapshot starts at its first plain read, so
    // the balance below includes a payout that another admin accepted while this one waited
    await tx
      .select({ id: affiliates.id })
      .from(affiliates)
      .where(eq(affiliates.id, found.affiliate_id))
      .for("update");
    const [payout] = await tx
      .select()
      .from(affiliatePayouts)
      .where(eq(affiliatePayouts.id, id))
      .for("update");
    if (payout.status !== "pending") throw new ConflictError("Payout is not pending");

    if (status === "accepted") {
      const wallet = await getAffiliateWallet(found.affiliate_id, tx);
      if (wallet.balance < Number(payout.amount)) {
        throw new ConflictError("Affiliate balance is lower than the payout amount");
      }
    }

    await tx
      .update(affiliatePayouts)
      .set({ status, reject_reason: reason, decided_at: sql`CURRENT_TIMESTAMP` })
      .where(eq(affiliatePayouts.id, id));
  });
}

export async function acceptAffiliatePayout(req: Request, res: Response) {
  await decidePayout(req.params.id, "accepted", null);
  return SuccessResponse(res, { message: "Payout accepted successfully", status: "accepted" }, 200);
}

export async function rejectAffiliatePayout(req: Request, res: Response) {
  const reason = String(req.body.reason).trim();
  await decidePayout(req.params.id, "rejected", reason);
  return SuccessResponse(
    res,
    { message: "Payout rejected successfully", status: "rejected", rejectReason: reason },
    200
  );
}
