import { Request, Response } from "express";
import fs from "fs/promises";
import path from "path";
import { and, desc, eq, inArray, like, or, sql, SQL } from "drizzle-orm";
import { db } from "../../models/db";
import { affiliatePayouts, affiliates, orders, users } from "../../models/schema";
import { ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getListParams } from "../../utils/pagination";
import { parseJsonIfNeeded } from "../../utils/localization";
import { sendAffiliateDecisionEmail } from "../../utils/sendEmails";
import { getActiveAffiliateIds, getAffiliateWallet } from "../../services/affiliateProfitService";

type AffiliateRow = typeof affiliates.$inferSelect;

function formatDomain(row: AffiliateRow) {
  const parentDomain = process.env.PLESK_PARENT_DOMAIN || process.env.PARENT_DOMAIN || "wegostores.com";
  const host = row.domain_type === "custom" ? row.custom_domain : `${row.subdomain}.${parentDomain}`;
  return {
    id: row.domain_type ? row.id : null,
    domainType: row.domain_type,
    subdomain: row.domain_type === "subdomain" ? row.subdomain : null,
    customDomain: row.domain_type === "custom" ? row.custom_domain : null,
    host: row.domain_status === "active" ? host : null,
    status: row.domain_status,
    ssl: Boolean(row.domain_ssl),
    createdAt: row.domain_created_at,
  };
}

/** Adds the order count, the paid total, and the monthly state to a page of affiliates. */
async function withStats(rows: AffiliateRow[]) {
  const ids = rows.map((r) => r.id);
  if (ids.length === 0) return [];

  const [orderRows, payoutRows, activeIds] = await Promise.all([
    db
      .select({ affiliate_id: users.affiliate_id, total: sql<number>`count(*)` })
      .from(orders)
      .innerJoin(users, eq(orders.user_id, users.id))
      .where(inArray(users.affiliate_id, ids))
      .groupBy(users.affiliate_id),
    db
      .select({
        affiliate_id: affiliatePayouts.affiliate_id,
        total: sql<string>`sum(${affiliatePayouts.amount})`,
      })
      .from(affiliatePayouts)
      .where(and(inArray(affiliatePayouts.affiliate_id, ids), eq(affiliatePayouts.status, "accepted")))
      .groupBy(affiliatePayouts.affiliate_id),
    getActiveAffiliateIds(ids),
  ]);
  const ordersBy = new Map(orderRows.map((r) => [r.affiliate_id, Number(r.total)]));
  const payoutBy = new Map(payoutRows.map((r) => [r.affiliate_id, Number(r.total)]));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    emailVerified: Boolean(row.email_verified),
    approvalStatus: row.approval_status,
    status: row.status,
    ordersCount: ordersBy.get(row.id) ?? 0,
    totalPayout: payoutBy.get(row.id) ?? 0,
    is_active: activeIds.has(row.id),
    createdAt: row.createdAt,
  }));
}

async function findAffiliate(id: string): Promise<AffiliateRow> {
  const [row] = await db.select().from(affiliates).where(eq(affiliates.id, id)).limit(1);
  if (!row) throw new NotFound("Affiliate not found");
  return row;
}

async function sendAffiliatePage(req: Request, res: Response, conditions: (SQL | undefined)[]) {
  const { page, limit, offset, search } = getListParams(req);
  if (search) {
    conditions.push(
      or(
        like(affiliates.name, `%${search}%`),
        like(affiliates.email, `%${search}%`),
        like(affiliates.phone, `%${search}%`)
      )
    );
  }
  const where = and(...conditions);
  const [[count], rows] = await Promise.all([
    db.select({ total: sql<number>`count(*)` }).from(affiliates).where(where),
    db
      .select()
      .from(affiliates)
      .where(where)
      .orderBy(desc(affiliates.createdAt))
      .limit(limit)
      .offset(offset),
  ]);
  return SuccessResponse(
    res,
    { items: await withStats(rows), page, limit, total: Number(count?.total || 0) },
    200
  );
}

export async function listAffiliates(req: Request, res: Response) {
  const { emailVerified, approvalStatus, status } = req.query as Record<string, string | undefined>;
  return sendAffiliatePage(req, res, [
    emailVerified ? eq(affiliates.email_verified, emailVerified === "true") : undefined,
    approvalStatus ? eq(affiliates.approval_status, approvalStatus as AffiliateRow["approval_status"]) : undefined,
    status ? eq(affiliates.status, status as AffiliateRow["status"]) : undefined,
  ]);
}

/** Affiliates whose email is verified and whose papers wait for review. */
export async function listPendingAffiliates(req: Request, res: Response) {
  return sendAffiliatePage(req, res, [
    eq(affiliates.email_verified, true),
    eq(affiliates.approval_status, "pending"),
  ]);
}

export async function getAffiliateById(req: Request, res: Response) {
  const row = await findAffiliate(req.params.id);
  const [[summary], wallet, [stores]] = await Promise.all([
    withStats([row]),
    getAffiliateWallet(row.id),
    db
      .select({ total: sql<number>`count(*)` })
      .from(users)
      .where(and(eq(users.affiliate_id, row.id), sql`${users.affiliate_joined_at} is not null`)),
  ]);

  return SuccessResponse(
    res,
    {
      ...summary,
      profitActive: summary.is_active,
      rejectReason: row.reject_reason,
      socialLinks: parseJsonIfNeeded(row.social_links),
      branding: {
        brandName: row.brand_name,
        logo: row.logo,
        primaryColor: row.primary_color,
        secondaryColor: row.secondary_color,
      },
      domain: formatDomain(row),
      wallet,
      storesCount: Number(stores?.total || 0),
    },
    200
  );
}

/**
 * Streams the private national id image. AffilateECommerce saves the file, so it is read from
 * AFFILIATE_PRIVATE_UPLOADS_DIR when both services share a disk, or from its internal endpoint.
 */
export async function getAffiliateNationalId(req: Request, res: Response) {
  const row = await findAffiliate(req.params.id);
  const fileName = path.basename(row.national_id_image);
  res.setHeader("Cache-Control", "private, no-store");

  const privateDir = process.env.AFFILIATE_PRIVATE_UPLOADS_DIR;
  if (privateDir) {
    const file = await fs.readFile(path.join(path.resolve(privateDir), fileName)).catch(() => null);
    if (file) {
      res.type(path.extname(fileName) || "application/octet-stream").send(file);
      return;
    }
  }

  const affiliateApiUrl = process.env.AFFILIATE_API_URL?.replace(/\/+$/, "");
  const internalSecret = process.env.INTERNAL_API_SECRET;
  if (affiliateApiUrl && internalSecret) {
    const response = await fetch(
      `${affiliateApiUrl}/api/internal/national-id/${encodeURIComponent(fileName)}`,
      { headers: { "x-internal-secret": internalSecret } }
    ).catch(() => null);
    if (response?.ok) {
      res
        .type(path.extname(fileName) || "application/octet-stream")
        .send(Buffer.from(await response.arrayBuffer()));
      return;
    }
  }
  throw new NotFound("National id image not found");
}

/** Saves the decision only if the account is still waiting, so two admins cannot both decide. */
async function decide(
  id: string,
  decision: { approval_status: "approved" | "rejected"; reject_reason: string | null }
) {
  const row = await findAffiliate(id);
  const needsVerifiedEmail = decision.approval_status === "approved";
  const [result] = await db
    .update(affiliates)
    .set(decision)
    .where(
      and(
        eq(affiliates.id, id),
        eq(affiliates.approval_status, "pending"),
        needsVerifiedEmail ? eq(affiliates.email_verified, true) : undefined
      )
    );
  if (!result.affectedRows) {
    throw new ConflictError(
      needsVerifiedEmail && !row.email_verified
        ? "Affiliate email is not verified"
        : "Affiliate is not pending"
    );
  }

  // The decision is saved. A mail failure must not turn it into an error.
  await sendAffiliateDecisionEmail({
    to: row.email,
    name: row.name,
    approved: decision.approval_status === "approved",
    reason: decision.reject_reason ?? undefined,
  }).catch((err) => console.error("[Affiliate] Decision email failed:", err?.message || err));
}

export async function approveAffiliate(req: Request, res: Response) {
  await decide(req.params.id, { approval_status: "approved", reject_reason: null });
  return SuccessResponse(
    res,
    { message: "Affiliate approved successfully", approvalStatus: "approved" },
    200
  );
}

export async function rejectAffiliate(req: Request, res: Response) {
  const reason = String(req.body.reason).trim();
  await decide(req.params.id, { approval_status: "rejected", reject_reason: reason });
  return SuccessResponse(
    res,
    { message: "Affiliate rejected successfully", approvalStatus: "rejected", rejectReason: reason },
    200
  );
}

export async function updateAffiliate(req: Request, res: Response) {
  const row = await findAffiliate(req.params.id);
  await db.update(affiliates).set({ status: req.body.status }).where(eq(affiliates.id, row.id));
  return SuccessResponse(
    res,
    { message: "Affiliate updated successfully", status: req.body.status },
    200
  );
}

export async function listAffiliateDomains(req: Request, res: Response) {
  const { page, limit, offset, search } = getListParams(req);
  const { status, domainType, affiliateId } = req.query as Record<string, string | undefined>;
  const where = and(
    sql`${affiliates.domain_type} is not null`,
    status ? eq(affiliates.domain_status, status as "pending_dns" | "active") : undefined,
    domainType ? eq(affiliates.domain_type, domainType as "subdomain" | "custom") : undefined,
    affiliateId ? eq(affiliates.id, affiliateId) : undefined,
    search
      ? or(
          like(affiliates.name, `%${search}%`),
          like(affiliates.subdomain, `%${search}%`),
          like(affiliates.custom_domain, `%${search}%`)
        )
      : undefined
  );
  const [[count], rows] = await Promise.all([
    db.select({ total: sql<number>`count(*)` }).from(affiliates).where(where),
    db
      .select()
      .from(affiliates)
      .where(where)
      .orderBy(desc(affiliates.domain_created_at))
      .limit(limit)
      .offset(offset),
  ]);
  return SuccessResponse(
    res,
    {
      items: rows.map((row) => ({
        ...formatDomain(row),
        affiliateId: row.id,
        affiliateName: row.name,
      })),
      page,
      limit,
      total: Number(count?.total || 0),
    },
    200
  );
}
