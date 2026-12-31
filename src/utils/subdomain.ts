/**
 * Normalizes a tenant subdomain input into the backend `api-<name>` format.
 * Examples:
 * - "zara" -> "api-zara"
 * - "Zara " -> "api-zara"
 * - "api-zara" -> "api-zara"
 */
export function formatApiSubdomain(rawSubdomain: string): string {
  const cleaned = rawSubdomain.trim().toLowerCase();
  if (!cleaned) return "";
  return cleaned.startsWith("api-") ? cleaned : `api-${cleaned}`;
}

/**
 * Extracts the raw storefront name without the `api-` prefix.
 */
export function stripApiPrefix(subdomain: string): string {
  const cleaned = subdomain.trim().toLowerCase();
  return cleaned.startsWith("api-") ? cleaned.slice(4) : cleaned;
}

/**
 * Formats a tenant subdomain into its public storefront URL without the `api-` prefix.
 * Examples:
 * - "api-zara" -> "https://zara.wegostores.com"
 * - "zara" -> "https://zara.wegostores.com"
 */
export function formatSubdomainLink(subdomain: string): string {
  const base = stripApiPrefix(subdomain);
  if (!base) return "";
  const parentDomain = (
    process.env.PLESK_PARENT_DOMAIN ||
    process.env.PARENT_DOMAIN ||
    "wegostores.com"
  )
    .trim()
    .toLowerCase();
  return `https://${base}.${parentDomain}`;
}

/** Names used by the platform itself. Keep in sync with AffilateECommerce subdomainService. */
const RESERVED_SUBDOMAINS = new Set([
  "www",
  "api",
  "admin",
  "dashboard",
  "app",
  "mail",
  "smtp",
  "ftp",
  "cdn",
  "static",
  "assets",
  "support",
  "help",
  "blog",
  "shop",
  "store",
  "auth",
  "login",
  "register",
  "super",
  "superback",
  "affiliate",
  "affiliates",
  "ns1",
  "ns2",
  "affilate",
  "affilates",
  "superadmin",
  "readymade",
  "template",
  "webmail",
  "autodiscover",
  "autoconfig",
]);

/** Accepts the name with or without the `api-` prefix. */
export function isReservedSubdomain(subdomain: string): boolean {
  return RESERVED_SUBDOMAINS.has(stripApiPrefix(subdomain));
}
