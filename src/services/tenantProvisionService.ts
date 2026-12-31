import crypto from "crypto";
import bcrypt from "bcrypt";
import axios from "axios";
import jwt from "jsonwebtoken";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "../models/db";
import { packages, users } from "../models/schema";
import { BadRequest, ConflictError, NotFound, UnauthorizedError } from "../Errors";
import { calculateSubscriptionEndDate } from "../utils/subscription";
import { formatApiSubdomain, isReservedSubdomain, stripApiPrefix } from "../utils/subdomain";
import { sendVerificationCodeEmail } from "../utils/sendEmails";
import {
  assertNotAffiliateSubdomain,
  getAffiliateBrandName,
  resolveSignupAffiliateId,
} from "./affiliateDomainService";
import {
  createTenantSchema,
  deleteTenantSchema,
  seedTenantOwnerAdmin,
  CreatedTenantAdmin,
} from "./tenantSchemaService";

export interface ProvisionTenantInput {
  name: string;
  email: string;
  subdomain: string;
  phone: string;
  sales_name?: string | null;
  password: string;
  package_id?: string | null;
  wallet?: string | number;
  /** Affiliate whose page the client signed up from. */
  affiliate_id?: string | null;
}

export interface ProvisionTenantOptions {
  /** When true (public signup), auto-assigns package with sort = 1, orders = 0, wallet = 0. */
  useDefaultStarterPackage?: boolean;
}

export interface ProvisionTenantResult {
  subdomain: string;
  admin: CreatedTenantAdmin;
  user: {
    id: string;
    name: string;
    email: string;
    subdomain: string;
    phone: string;
    sales_name: string | null;
    package_id: string | null;
    orders_from: number;
    orders_to: number | null;
    orders: number;
    wallet: string;
    start_date: string | null;
    end_date: string | null;
  };
}

/**
 * Creates a tenant user in the central `users` table, creates their `api-<name>` MySQL schema,
 * and seeds the owner account in `<schema>.admin` with atomic rollback on failure.
 */
export async function provisionTenantUser(
  input: ProvisionTenantInput,
  options: ProvisionTenantOptions = {}
): Promise<ProvisionTenantResult> {
  const { name, email, subdomain, phone, sales_name, password, package_id, wallet } = input;
  const normalizedSalesName = sales_name?.trim() || null;
  const apiSubdomain = formatApiSubdomain(subdomain);
  const baseSubdomain = stripApiPrefix(apiSubdomain);
  await assertNotAffiliateSubdomain(apiSubdomain);

  const existingEmail = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existingEmail[0]) {
    throw new ConflictError("Email already exists");
  }

  const existingSubdomain = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.subdomain, [apiSubdomain, baseSubdomain]))
    .limit(1);
  if (existingSubdomain[0]) {
    throw new ConflictError("Subdomain already exists");
  }

  const existingPhone = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.phone, phone))
    .limit(1);
  if (existingPhone[0]) {
    throw new ConflictError("Phone already exists");
  }

  let resolvedPackageId: string | null = null;
  let calculatedStartDate: string | null = null;
  let calculatedEndDate: string | null = null;
  let calculatedOrdersFrom = 0;
  let calculatedOrdersTo: number | null = 0;

  if (options.useDefaultStarterPackage) {
    const [starterPkg] = await db
      .select()
      .from(packages)
      .where(eq(packages.sort, 1))
      .limit(1);

    if (!starterPkg) {
      throw new NotFound("Default starter package (sort = 1) not found");
    }

    const now = new Date();
    resolvedPackageId = starterPkg.id;
    calculatedStartDate = now.toISOString().split("T")[0];
    calculatedEndDate = calculateSubscriptionEndDate(now);
    calculatedOrdersFrom = starterPkg.orders_from;
    calculatedOrdersTo = starterPkg.orders_to;
  } else if (package_id) {
    const [pkg] = await db
      .select()
      .from(packages)
      .where(eq(packages.id, package_id))
      .limit(1);

    if (!pkg) {
      throw new NotFound("Selected package not found");
    }

    const now = new Date();
    resolvedPackageId = pkg.id;
    calculatedStartDate = now.toISOString().split("T")[0];
    calculatedEndDate = calculateSubscriptionEndDate(now);
    calculatedOrdersFrom = pkg.orders_from;
    calculatedOrdersTo = pkg.orders_to;
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const userId = crypto.randomUUID();
  const resolvedWallet = options.useDefaultStarterPackage
    ? "0.00"
    : String(wallet ?? 0);

  await db.insert(users).values({
    id: userId,
    name,
    email,
    subdomain: apiSubdomain,
    phone,
    sales_name: normalizedSalesName,
    password: hashedPassword,
    package_id: resolvedPackageId,
    orders_from: calculatedOrdersFrom,
    orders_to: calculatedOrdersTo,
    orders: 0,
    wallet: resolvedWallet,
    start_date: calculatedStartDate,
    end_date: calculatedEndDate,
    ...(input.affiliate_id
      ? {
          affiliate_id: input.affiliate_id,
          affiliate_source: "signup" as const,
          affiliate_joined_at: sql`CURRENT_TIMESTAMP`,
        }
      : {}),
  });

  try {
    await createTenantSchema(apiSubdomain);
    const createdAdmin = await seedTenantOwnerAdmin(apiSubdomain, {
      name,
      email,
      phone,
      hashedPassword,
    });

    return {
      subdomain: apiSubdomain,
      admin: createdAdmin,
      user: {
        id: userId,
        name,
        email,
        subdomain: apiSubdomain,
        phone,
        sales_name: normalizedSalesName,
        package_id: resolvedPackageId,
        orders_from: calculatedOrdersFrom,
        orders_to: calculatedOrdersTo,
        orders: 0,
        wallet: resolvedWallet,
        start_date: calculatedStartDate,
        end_date: calculatedEndDate,
      },
    };
  } catch (schemaError) {
    try {
      await db.delete(users).where(eq(users.id, userId));
    } catch (cleanupUserErr) {
      console.error(`Rollback: Failed to delete user "${apiSubdomain}":`, cleanupUserErr);
    }
    try {
      await deleteTenantSchema(apiSubdomain);
    } catch (cleanupSchemaErr) {
      console.error(`Rollback: Failed to drop schema "${apiSubdomain}":`, cleanupSchemaErr);
    }
    throw schemaError;
  }
}

/** Public signup only. A super admin may still create a store with any free name. */
function assertNotReservedSubdomain(subdomain: string): void {
  if (isReservedSubdomain(subdomain)) throw new BadRequest("Subdomain is reserved");
}

export interface PendingSignupResult {
  email: string;
  subdomain: string;
  isUpdate: boolean;
}

/**
 * Registers or updates an unverified tenant signup:
 * - Does NOT create the tenant MySQL schema or activate the subdomain yet
 * - Generates a 6-digit verification code stored in `users.code`
 * - If the email already exists and is still unverified (`code !== null`), updates user fields and refreshes `code`
 * - Sends the verification code email
 */
export async function registerPendingTenantUser(
  input: Omit<ProvisionTenantInput, "package_id" | "wallet" | "affiliate_id"> & {
    affiliateDomain?: string | null;
  }
): Promise<PendingSignupResult> {
  const { name, subdomain, phone, password } = input;
  assertNotReservedSubdomain(subdomain);
  const normalizedEmail = input.email.trim().toLowerCase();
  const apiSubdomain = formatApiSubdomain(subdomain);
  const baseSubdomain = stripApiPrefix(apiSubdomain);
  const affiliateId = await resolveSignupAffiliateId(input.affiliateDomain);
  // The last signup decides. The client starts to count when the account is verified.
  const affiliateLink = {
    affiliate_id: affiliateId,
    affiliate_source: affiliateId ? ("signup" as const) : null,
  };
  await assertNotAffiliateSubdomain(apiSubdomain);

  const [existingByEmail] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existingByEmail && existingByEmail.code === null) {
    throw new ConflictError("Email already exists");
  }

  const subdomainCondition = existingByEmail
    ? and(
        inArray(users.subdomain, [apiSubdomain, baseSubdomain]),
        ne(users.id, existingByEmail.id)
      )
    : inArray(users.subdomain, [apiSubdomain, baseSubdomain]);

  const [existingSubdomain] = await db
    .select({ id: users.id })
    .from(users)
    .where(subdomainCondition)
    .limit(1);
  if (existingSubdomain) {
    throw new ConflictError("Subdomain already exists");
  }

  const phoneCondition = existingByEmail
    ? and(eq(users.phone, phone), ne(users.id, existingByEmail.id))
    : eq(users.phone, phone);

  const [existingPhone] = await db
    .select({ id: users.id })
    .from(users)
    .where(phoneCondition)
    .limit(1);
  if (existingPhone) {
    throw new ConflictError("Phone already exists");
  }

  const [starterPkg] = await db
    .select()
    .from(packages)
    .where(eq(packages.sort, 1))
    .limit(1);

  if (!starterPkg) {
    throw new NotFound("Default starter package (sort = 1) not found");
  }

  const verificationCode = String(crypto.randomInt(100000, 1000000));
  const brandName = await getAffiliateBrandName(affiliateId);
  const hashedPassword = await bcrypt.hash(password, 10);

  if (existingByEmail) {
    await db
      .update(users)
      .set({
        name,
        subdomain: apiSubdomain,
        phone,
        password: hashedPassword,
        code: verificationCode,
        package_id: starterPkg.id,
        orders_from: starterPkg.orders_from,
        orders_to: starterPkg.orders_to,
        orders: 0,
        wallet: "0.00",
        ...affiliateLink,
      })
      .where(eq(users.id, existingByEmail.id));

    await sendVerificationCodeEmail({
      to: normalizedEmail,
      userName: name,
      subdomain: apiSubdomain,
      code: verificationCode,
      brandName,
    });

    return {
      email: normalizedEmail,
      subdomain: apiSubdomain,
      isUpdate: true,
    };
  }

  const userId = crypto.randomUUID();
  await db.insert(users).values({
    id: userId,
    name,
    email: normalizedEmail,
    subdomain: apiSubdomain,
    phone,
    sales_name: input.sales_name?.trim() || null,
    password: hashedPassword,
    code: verificationCode,
    package_id: starterPkg.id,
    orders_from: starterPkg.orders_from,
    orders_to: starterPkg.orders_to,
    orders: 0,
    wallet: "0.00",
    start_date: null,
    end_date: null,
    ...affiliateLink,
  });

  try {
    await sendVerificationCodeEmail({
      to: normalizedEmail,
      userName: name,
      subdomain: apiSubdomain,
      code: verificationCode,
      brandName,
    });
  } catch (emailErr) {
    try {
      await db.delete(users).where(eq(users.id, userId));
    } catch (cleanupErr) {
      console.error(`Rollback: Failed to delete pending user "${normalizedEmail}":`, cleanupErr);
    }
    throw emailErr;
  }

  return {
    email: normalizedEmail,
    subdomain: apiSubdomain,
    isUpdate: false,
  };
}

/**
 * Verifies a pending tenant's email code, clears `users.code` to `null`,
 * activates subscription dates, creates the tenant MySQL schema, and seeds `<schema>.admin`.
 */
export async function verifyTenantEmailAndProvision(input: {
  email: string;
  code: string;
}): Promise<ProvisionTenantResult> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const trimmedCode = input.code.trim();

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (!user) {
    throw new NotFound("User not found");
  }

  if (user.code === null) {
    throw new BadRequest("Account is already verified");
  }

  const expectedBuf = Buffer.from(user.code, "utf8");
  const providedBuf = Buffer.from(trimmedCode, "utf8");
  const isMatch =
    expectedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!isMatch) {
    throw new BadRequest("Invalid verification code");
  }

  let resolvedPackageId = user.package_id;
  let resolvedOrdersFrom = user.orders_from;
  let resolvedOrdersTo = user.orders_to;

  if (!resolvedPackageId) {
    const [starterPkg] = await db
      .select()
      .from(packages)
      .where(eq(packages.sort, 1))
      .limit(1);

    if (!starterPkg) {
      throw new NotFound("Default starter package (sort = 1) not found");
    }

    resolvedPackageId = starterPkg.id;
    resolvedOrdersFrom = starterPkg.orders_from;
    resolvedOrdersTo = starterPkg.orders_to;
  }

  const now = new Date();
  const calculatedStartDate = now.toISOString().split("T")[0];
  const calculatedEndDate = calculateSubscriptionEndDate(now);

  await createTenantSchema(user.subdomain);

  try {
    const createdAdmin = await seedTenantOwnerAdmin(user.subdomain, {
      name: user.name,
      email: user.email,
      phone: user.phone,
      hashedPassword: user.password,
    });

    await db
      .update(users)
      .set({
        code: null,
        affiliate_joined_at: user.affiliate_id ? sql`CURRENT_TIMESTAMP` : null,
        package_id: resolvedPackageId,
        orders_from: resolvedOrdersFrom,
        orders_to: resolvedOrdersTo,
        start_date: calculatedStartDate,
        end_date: calculatedEndDate,
      })
      .where(eq(users.id, user.id));

    return {
      subdomain: user.subdomain,
      admin: createdAdmin,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        subdomain: user.subdomain,
        phone: user.phone,
        sales_name: user.sales_name ?? null,
        package_id: resolvedPackageId,
        orders_from: resolvedOrdersFrom,
        orders_to: resolvedOrdersTo,
        orders: user.orders,
        wallet: user.wallet,
        start_date: calculatedStartDate,
        end_date: calculatedEndDate,
      },
    };
  } catch (schemaError) {
    try {
      await deleteTenantSchema(user.subdomain);
    } catch (cleanupSchemaErr) {
      console.error(`Rollback: Failed to drop schema "${user.subdomain}":`, cleanupSchemaErr);
    }
    throw schemaError;
  }
}

export interface GoogleTokenPayload {
  email: string;
  name: string;
}

/**
 * Verifies a Google OAuth2 / Identity Services `id_token` using Google's tokeninfo endpoint.
 */
export async function verifyGoogleIdToken(idToken: string): Promise<GoogleTokenPayload> {
  try {
    const response = await axios.get("https://oauth2.googleapis.com/tokeninfo", {
      params: { id_token: idToken },
      timeout: 10000,
    });

    const data = response.data;
    const isEmailVerified =
      data?.email_verified === true || data?.email_verified === "true";

    if (!data?.email || !isEmailVerified) {
      throw new UnauthorizedError("Google account email is not verified");
    }

    const expectedClientId = process.env.GOOGLE_CLIENT_ID?.trim();
    if (expectedClientId && data.aud !== expectedClientId) {
      throw new UnauthorizedError("Google token client ID mismatch");
    }

    return {
      email: String(data.email).trim().toLowerCase(),
      name: typeof data.name === "string" ? data.name.trim() : "",
    };
  } catch (err: any) {
    if (err instanceof UnauthorizedError) {
      throw err;
    }
    throw new UnauthorizedError("Invalid or expired Google token");
  }
}

/**
 * Shared helper for OAuth providers (Google / Apple) where email is already verified by the provider.
 * - Immediately creates the central `users` record (`code = null`), creates the tenant MySQL schema,
 *   and seeds `<schema>.admin`
 * - If an unverified pending user (`code !== null`) exists for that email, updates and activates it directly
 */
async function provisionOrActivateOAuthTenant(input: {
  email: string;
  name: string;
  subdomain: string;
  phone: string;
  affiliateDomain?: string | null;
}): Promise<ProvisionTenantResult> {
  assertNotReservedSubdomain(input.subdomain);
  const randomPassword = crypto.randomBytes(32).toString("hex");
  const affiliateId = await resolveSignupAffiliateId(input.affiliateDomain);

  const [existingByEmail] = await db
    .select()
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  if (existingByEmail && existingByEmail.code === null) {
    throw new ConflictError("Email already exists");
  }

  if (existingByEmail && existingByEmail.code !== null) {
    const apiSubdomain = formatApiSubdomain(input.subdomain);
    const baseSubdomain = stripApiPrefix(apiSubdomain);
    await assertNotAffiliateSubdomain(apiSubdomain);

    const [existingSubdomain] = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          inArray(users.subdomain, [apiSubdomain, baseSubdomain]),
          ne(users.id, existingByEmail.id)
        )
      )
      .limit(1);
    if (existingSubdomain) {
      throw new ConflictError("Subdomain already exists");
    }

    const [existingPhone] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.phone, input.phone), ne(users.id, existingByEmail.id)))
      .limit(1);
    if (existingPhone) {
      throw new ConflictError("Phone already exists");
    }

    const [starterPkg] = await db
      .select()
      .from(packages)
      .where(eq(packages.sort, 1))
      .limit(1);
    if (!starterPkg) {
      throw new NotFound("Default starter package (sort = 1) not found");
    }

    const now = new Date();
    const calculatedStartDate = now.toISOString().split("T")[0];
    const calculatedEndDate = calculateSubscriptionEndDate(now);
    const hashedPassword = await bcrypt.hash(randomPassword, 10);

    // Reserve the name first. If another signup took it, this fails before the rollback below
    // could drop the database of that store.
    await db
      .update(users)
      .set({ subdomain: apiSubdomain, phone: input.phone })
      .where(eq(users.id, existingByEmail.id));

    await createTenantSchema(apiSubdomain);
    try {
      const createdAdmin = await seedTenantOwnerAdmin(apiSubdomain, {
        name: input.name,
        email: input.email,
        phone: input.phone,
        hashedPassword,
      });

      await db
        .update(users)
        .set({
          name: input.name,
          subdomain: apiSubdomain,
          phone: input.phone,
          password: hashedPassword,
          code: null,
          package_id: starterPkg.id,
          orders_from: starterPkg.orders_from,
          orders_to: starterPkg.orders_to,
          orders: 0,
          wallet: "0.00",
          start_date: calculatedStartDate,
          end_date: calculatedEndDate,
          affiliate_id: affiliateId,
          affiliate_source: affiliateId ? "signup" : null,
          affiliate_joined_at: affiliateId ? sql`CURRENT_TIMESTAMP` : null,
        })
        .where(eq(users.id, existingByEmail.id));

      return {
        subdomain: apiSubdomain,
        admin: createdAdmin,
        user: {
          id: existingByEmail.id,
          name: input.name,
          email: input.email,
          subdomain: apiSubdomain,
          phone: input.phone,
          sales_name: existingByEmail.sales_name ?? null,
          package_id: starterPkg.id,
          orders_from: starterPkg.orders_from,
          orders_to: starterPkg.orders_to,
          orders: 0,
          wallet: "0.00",
          start_date: calculatedStartDate,
          end_date: calculatedEndDate,
        },
      };
    } catch (schemaError) {
      try {
        await deleteTenantSchema(apiSubdomain);
      } catch (cleanupSchemaErr) {
        console.error(`Rollback: Failed to drop schema "${apiSubdomain}":`, cleanupSchemaErr);
      }
      throw schemaError;
    }
  }

  return provisionTenantUser(
    {
      name: input.name,
      email: input.email,
      subdomain: input.subdomain,
      phone: input.phone,
      password: randomPassword,
      affiliate_id: affiliateId,
    },
    { useDefaultStarterPackage: true }
  );
}

/**
 * Public Tenant Signup with Google:
 * - Verifies Google `id_token` (email is already verified by Google)
 * - Immediately creates the central `users` record (`code = null`),
 *   creates the tenant MySQL schema, and seeds `<schema>.admin`
 */
export async function signupTenantWithGoogle(input: {
  id_token: string;
  subdomain: string;
  phone: string;
  name?: string;
  affiliateDomain?: string | null;
}): Promise<ProvisionTenantResult> {
  const googleUser = await verifyGoogleIdToken(input.id_token);
  const resolvedName =
    input.name?.trim() || googleUser.name || googleUser.email.split("@")[0];

  return provisionOrActivateOAuthTenant({
    email: googleUser.email,
    name: resolvedName,
    subdomain: input.subdomain,
    phone: input.phone,
    affiliateDomain: input.affiliateDomain,
  });
}

export interface AppleTokenPayload {
  email: string;
}

/**
 * Verifies an Apple Sign-In `id_token` against Apple's public JWKS keys (`https://appleid.apple.com/auth/keys`).
 */
export async function verifyAppleIdToken(idToken: string): Promise<AppleTokenPayload> {
  try {
    const decoded = jwt.decode(idToken, { complete: true });
    const kid = decoded?.header?.kid;
    if (!kid) {
      throw new UnauthorizedError("Invalid Apple token header");
    }

    const { data } = await axios.get("https://appleid.apple.com/auth/keys", {
      timeout: 10000,
    });
    const jwk = Array.isArray(data?.keys)
      ? data.keys.find((key: any) => key.kid === kid)
      : null;

    if (!jwk) {
      throw new UnauthorizedError("Apple signing key not found");
    }

    const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
    const expectedClientId = process.env.APPLE_CLIENT_ID?.trim();

    const verified = jwt.verify(idToken, publicKey, {
      algorithms: ["RS256"],
      issuer: "https://appleid.apple.com",
      ...(expectedClientId ? { audience: expectedClientId } : {}),
    }) as jwt.JwtPayload;

    const isEmailVerified =
      verified?.email_verified === true || verified?.email_verified === "true";

    if (!verified?.email || !isEmailVerified) {
      throw new UnauthorizedError("Apple account email is not verified");
    }

    return {
      email: String(verified.email).trim().toLowerCase(),
    };
  } catch (err: any) {
    if (err instanceof UnauthorizedError) {
      throw err;
    }
    throw new UnauthorizedError("Invalid or expired Apple token");
  }
}

/**
 * Public Tenant Signup with Apple:
 * - Verifies Apple `id_token` (email is already verified by Apple)
 * - Immediately creates the central `users` record (`code = null`),
 *   creates the tenant MySQL schema, and seeds `<schema>.admin`
 */
export async function signupTenantWithApple(input: {
  id_token: string;
  subdomain: string;
  phone: string;
  name?: string;
  affiliateDomain?: string | null;
}): Promise<ProvisionTenantResult> {
  const appleUser = await verifyAppleIdToken(input.id_token);
  const resolvedName = input.name?.trim() || appleUser.email.split("@")[0];

  return provisionOrActivateOAuthTenant({
    email: appleUser.email,
    name: resolvedName,
    subdomain: input.subdomain,
    phone: input.phone,
    affiliateDomain: input.affiliateDomain,
  });
}
