import { and, eq, inArray } from "drizzle-orm";
import { db } from "../models/db";
import { affiliates } from "../models/schema";
import { BadRequest, ConflictError, ForbiddenError } from "../Errors";
import { stripApiPrefix } from "../utils/subdomain";

function getParentDomain(): string {
  return (process.env.PLESK_PARENT_DOMAIN || process.env.PARENT_DOMAIN || "wegostores.com")
    .trim()
    .toLowerCase();
}

/** Accepts `nile.wegostores.com`, `https://nile.wegostores.com/signup`, or a host with a port. */
function normalizeHost(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split(/[/?#]/)[0]
    .split(":")[0]
    .replace(/\.$/, "");
}

/**
 * Finds the affiliate that owns the signup page's host.
 * No domain means a direct client. A wrong domain is refused, so a client is never
 * registered without its affiliate by mistake.
 */
export async function resolveSignupAffiliateId(affiliateDomain?: string | null): Promise<string | null> {
  if (!affiliateDomain) return null;

  const host = normalizeHost(affiliateDomain);
  const withoutWww = host.replace(/^www\./, "");
  const suffix = `.${getParentDomain()}`;
  const label = withoutWww.endsWith(suffix) ? withoutWww.slice(0, -suffix.length) : null;

  const [affiliate] = await db
    .select({ id: affiliates.id, status: affiliates.status })
    .from(affiliates)
    .where(
      and(
        eq(affiliates.approval_status, "approved"),
        eq(affiliates.domain_status, "active"),
        label
          ? and(eq(affiliates.domain_type, "subdomain"), eq(affiliates.subdomain, label))
          : and(
              eq(affiliates.domain_type, "custom"),
              inArray(affiliates.custom_domain, [withoutWww, `www.${withoutWww}`])
            )
      )
    )
    .limit(1);

  if (!affiliate) throw new BadRequest("Affiliate domain not found or not active");
  if (affiliate.status !== "active") throw new ForbiddenError("Signup is not available");
  return affiliate.id;
}

/** Name shown in the emails of a store linked to an affiliate. Undefined means the platform. */
export async function getAffiliateBrandName(
  affiliateId?: string | null
): Promise<string | undefined> {
  if (!affiliateId) return undefined;
  const [affiliate] = await db
    .select({ brand_name: affiliates.brand_name, name: affiliates.name })
    .from(affiliates)
    .where(eq(affiliates.id, affiliateId))
    .limit(1);
  return affiliate ? affiliate.brand_name || affiliate.name : undefined;
}

/** Affiliates and stores share `*.wegostores.com`, so a name can be used only once. */
export async function getAffiliateSubdomains(subdomains: string[]): Promise<Set<string>> {
  const names = Array.from(new Set(subdomains.map(stripApiPrefix).filter(Boolean)));
  if (names.length === 0) return new Set();
  const rows = await db
    .select({ subdomain: affiliates.subdomain })
    .from(affiliates)
    .where(inArray(affiliates.subdomain, names));
  return new Set(rows.map((r) => String(r.subdomain).toLowerCase()));
}

export async function assertNotAffiliateSubdomain(subdomain: string): Promise<void> {
  if ((await getAffiliateSubdomains([subdomain])).size > 0) {
    throw new ConflictError("Subdomain already exists");
  }
}
