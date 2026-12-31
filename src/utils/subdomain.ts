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
