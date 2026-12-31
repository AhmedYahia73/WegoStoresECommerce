import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { db } from "../models/db";
import {
  affiliatePayouts,
  affiliateProfits,
  affiliates,
  orders,
  settings,
  userOrders,
  users,
} from "../models/schema";
import { cairoMonthRange, getCairoMonth } from "../utils/cairoMonth";

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = typeof db | DbTransaction;

async function getProfitSettings(executor: DbExecutor = db) {
  const [row] = await executor.select().from(settings).limit(1);
  return {
    minOrders: row?.minOrdersPerWebsitePerMonth ?? 10,
    minClients: row?.minClientsPerMonth ?? 1,
    percentage: Number(row?.profitPercentage ?? 0),
  };
}

/**
 * Counts, for each affiliate, the clients who joined in `month` and reached the order target
 * in the same month. Uses UNIX_TIMESTAMP so the result does not depend on the MySQL time zone.
 */
async function countQualifiedClients(
  affiliateIds: string[],
  month: string,
  minOrders: number
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (affiliateIds.length === 0) return result;
  const { start, end } = cairoMonthRange(month);

  const clients = await db
    .select({
      affiliate_id: users.affiliate_id,
      orders: sql<number>`count(${orders.id})`,
    })
    .from(users)
    .leftJoin(
      orders,
      and(
        eq(orders.user_id, users.id),
        sql`UNIX_TIMESTAMP(${orders.createdAt}) >= ${start}`,
        sql`UNIX_TIMESTAMP(${orders.createdAt}) < ${end}`
      )
    )
    .where(
      and(
        inArray(users.affiliate_id, affiliateIds),
        sql`UNIX_TIMESTAMP(${users.affiliate_joined_at}) >= ${start}`,
        sql`UNIX_TIMESTAMP(${users.affiliate_joined_at}) < ${end}`
      )
    )
    .groupBy(users.id, users.affiliate_id);

  for (const client of clients) {
    if (client.affiliate_id && Number(client.orders) >= minOrders) {
      result.set(client.affiliate_id, (result.get(client.affiliate_id) ?? 0) + 1);
    }
  }
  return result;
}

/** Affiliates that met the monthly target. */
export async function getActiveAffiliateIds(
  affiliateIds: string[],
  month: string = getCairoMonth()
): Promise<Set<string>> {
  const { minOrders, minClients } = await getProfitSettings();
  const qualified = await countQualifiedClients(affiliateIds, month, minOrders);
  return new Set(affiliateIds.filter((id) => (qualified.get(id) ?? 0) >= minClients));
}

/** Wallet of the affiliate. It is computed from the profit and payout rows, never stored. */
export async function getAffiliateWallet(affiliateId: string, executor: DbExecutor = db) {
  const [credited] = await executor
    .select({ total: sql<string>`coalesce(sum(${affiliateProfits.profit}), 0)` })
    .from(affiliateProfits)
    .where(
      and(eq(affiliateProfits.affiliate_id, affiliateId), eq(affiliateProfits.status, "credited"))
    );
  const payouts = await executor
    .select({
      status: affiliatePayouts.status,
      total: sql<string>`coalesce(sum(${affiliatePayouts.amount}), 0)`,
    })
    .from(affiliatePayouts)
    .where(eq(affiliatePayouts.affiliate_id, affiliateId))
    .groupBy(affiliatePayouts.status);

  const cents = (value: unknown) => Math.round(Number(value ?? 0) * 100);
  const totalOf = (status: string) => cents(payouts.find((p) => p.status === status)?.total);
  const balance = cents(credited?.total) - totalOf("accepted");
  const pendingPayout = totalOf("pending");
  return {
    balance: balance / 100,
    pendingPayout: pendingPayout / 100,
    available: (balance - pendingPayout) / 100,
  };
}

/** profit = platform price * percentage + markup. Calculated in cents. */
export function calculateProfit(platformPrice: number, paidPrice: number, percentage: number) {
  const platform = Math.round(platformPrice * 100);
  const paid = Math.round(paidPrice * 100);
  // A hand-made order below the platform price earns the percentage of what was paid, no markup
  const percentageProfit = Math.round((Math.min(platform, paid) * percentage) / 100);
  const markupProfit = Math.max(paid - platform, 0);
  return {
    percentageProfit: percentageProfit / 100,
    markupProfit: markupProfit / 100,
    profit: (percentageProfit + markupProfit) / 100,
  };
}

/**
 * Records the affiliate profit of an order. Must run in the transaction that approves the order.
 * Returns the affiliate id when a profit was recorded.
 */
export async function recordOrderProfit(
  tx: DbTransaction,
  order: typeof userOrders.$inferSelect
): Promise<string | null> {
  const [client] = await tx
    .select({
      name: users.name,
      affiliate_id: users.affiliate_id,
      affiliate_status: affiliates.status,
    })
    .from(users)
    .leftJoin(affiliates, eq(users.affiliate_id, affiliates.id))
    .where(eq(users.id, order.user_id))
    .limit(1);
  if (!client?.affiliate_id || client.affiliate_status !== "active") return null;

  const [existing] = await tx
    .select({ id: affiliateProfits.id })
    .from(affiliateProfits)
    .where(eq(affiliateProfits.user_order_id, order.id))
    .limit(1);
  if (existing) return null;

  const { percentage } = await getProfitSettings(tx);
  const paidPrice = Number(order.price);
  const platformPrice = Number(order.platform_price ?? order.price);
  const result = calculateProfit(platformPrice, paidPrice, percentage);
  if (result.profit <= 0) return null;

  await tx.insert(affiliateProfits).values({
    affiliate_id: client.affiliate_id,
    user_id: order.user_id,
    client_name: client.name,
    user_order_id: order.id,
    order_type: order.package_id ? "package" : "extras",
    platform_price: platformPrice.toFixed(2),
    affiliate_price: paidPrice.toFixed(2),
    profit_percentage: percentage.toFixed(2),
    percentage_profit: result.percentageProfit.toFixed(2),
    markup_profit: result.markupProfit.toFixed(2),
    profit: result.profit.toFixed(2),
    month: getCairoMonth(),
    status: "pending",
  });
  return client.affiliate_id;
}

/**
 * Credits the pending profit of every month that reached its target, then expires what is left
 * of the months that ended. The month is checked before it expires, because the last orders of a
 * month can arrive after the previous run.
 */
export async function settleAffiliateProfits(affiliateId?: string): Promise<void> {
  const pending = await db
    .select({ affiliate_id: affiliateProfits.affiliate_id, month: affiliateProfits.month })
    .from(affiliateProfits)
    .where(
      and(
        eq(affiliateProfits.status, "pending"),
        affiliateId ? eq(affiliateProfits.affiliate_id, affiliateId) : undefined
      )
    )
    .groupBy(affiliateProfits.affiliate_id, affiliateProfits.month);
  if (pending.length === 0) return;

  const currentMonth = getCairoMonth();
  for (const month of new Set(pending.map((p) => p.month))) {
    const ids = pending.filter((p) => p.month === month).map((p) => p.affiliate_id);
    const active = Array.from(await getActiveAffiliateIds(ids, month));
    if (active.length > 0) {
      await db
        .update(affiliateProfits)
        .set({ status: "credited", credited_at: sql`CURRENT_TIMESTAMP` })
        .where(
          and(
            eq(affiliateProfits.status, "pending"),
            eq(affiliateProfits.month, month),
            inArray(affiliateProfits.affiliate_id, active)
          )
        );
    }
    const failed = ids.filter((id) => !active.includes(id));
    if (month < currentMonth && failed.length > 0) {
      await db
        .update(affiliateProfits)
        .set({ status: "expired" })
        .where(
          and(
            eq(affiliateProfits.status, "pending"),
            eq(affiliateProfits.month, month),
            lt(affiliateProfits.month, currentMonth),
            inArray(affiliateProfits.affiliate_id, failed)
          )
        );
    }
  }
}
