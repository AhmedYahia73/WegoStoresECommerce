import { Request, Response } from "express";
import { db } from "../../models/db";
import { admins, users } from "../../models/schema";
import { eq, inArray } from "drizzle-orm";
import bcrypt from "bcrypt";
import { generateAdminToken } from "../../utils/auth";
import { UnauthorizedError } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { formatApiSubdomain } from "../../utils/subdomain";
import {
  registerPendingTenantUser,
  verifyTenantEmailAndProvision,
  signupTenantWithGoogle,
  signupTenantWithApple,
} from "../../services/tenantProvisionService";

export async function login(req: Request, res: Response) {
  const { email, password } = req.body;

  const admin = await db
    .select()
    .from(admins)
    .where(eq(admins.email, email))
    .limit(1);

  if (!admin[0]) {
    throw new UnauthorizedError("Invalid email or password");
  }

  const match = await bcrypt.compare(password, admin[0].password);
  if (!match) {
    throw new UnauthorizedError("Invalid email or password");
  }

  const token = generateAdminToken({
    id: admin[0].id,
    name: admin[0].name,
    email: admin[0].email,
  });

  return SuccessResponse(
    res,
    {
      message: "Login successful",
      token,
      admin: {
        id: admin[0].id,
        name: admin[0].name,
        email: admin[0].email,
      },
    },
    200
  );
}

export async function hash_password(req: Request, res: Response) {
  const { password } = req.body;

  return SuccessResponse(
    res,
    {
      password: await bcrypt.hash(password, 10),
    },
    200
  );
}

/**
 * Public Tenant Signup (Step 1):
 * - Creates or updates a pending `users` record with a 6-digit verification `code`
 * - Does NOT create the tenant MySQL schema or activate the subdomain yet
 * - Sends the verification code to the tenant's email
 */
export async function signup(req: Request, res: Response) {
  const { name, email, subdomain, phone, password } = req.body;

  const result = await registerPendingTenantUser({
    name,
    email,
    subdomain,
    phone,
    password,
  });

  return SuccessResponse(
    res,
    {
      message: "Verification code sent to your email",
      email: result.email,
      subdomain: result.subdomain,
    },
    result.isUpdate ? 200 : 201
  );
}

/**
 * Public Tenant Email Verification (Step 2):
 * - Verifies `email` and `code` against central `users`
 * - Clears `code` to `null`
 * - Creates the tenant MySQL schema, seeds `<schema>.admin`, and activates the subdomain
 * - Returns a JWT token compatible with TenantECommerce `/api/sub_admin/*` endpoints
 */
export async function verifyEmail(req: Request, res: Response) {
  const { email, code } = req.body;

  const { subdomain: apiSubdomain, admin, user } =
    await verifyTenantEmailAndProvision({ email, code });

  const token = generateAdminToken({
    id: admin.id,
    name: admin.name,
    email: admin.email,
    phone: admin.phone,
  });

  return SuccessResponse(
    res,
    {
      message: "Email verified and tenant activated successfully",
      token,
      subdomain: apiSubdomain,
      admin,
      user,
    },
    200
  );
}

/**
 * Public Tenant Signup with Google:
 * - Verifies Google `id_token`
 * - Immediately creates the central `users` record, tenant MySQL schema, and `<schema>.admin`
 * - Returns a JWT token compatible with TenantECommerce `/api/sub_admin/*` endpoints
 */
export async function signupWithGoogle(req: Request, res: Response) {
  const { id_token, subdomain, phone, name } = req.body;

  const { subdomain: apiSubdomain, admin, user } =
    await signupTenantWithGoogle({ id_token, subdomain, phone, name });

  const token = generateAdminToken({
    id: admin.id,
    name: admin.name,
    email: admin.email,
    phone: admin.phone,
  });

  return SuccessResponse(
    res,
    {
      message: "Tenant registered with Google successfully",
      token,
      subdomain: apiSubdomain,
      admin,
      user,
    },
    201
  );
}

/**
 * Public Tenant Signup with Apple:
 * - Verifies Apple `id_token`
 * - Immediately creates the central `users` record, tenant MySQL schema, and `<schema>.admin`
 * - Returns a JWT token compatible with TenantECommerce `/api/sub_admin/*` endpoints
 */
export async function signupWithApple(req: Request, res: Response) {
  const { id_token, subdomain, phone, name } = req.body;

  const { subdomain: apiSubdomain, admin, user } =
    await signupTenantWithApple({ id_token, subdomain, phone, name });

  const token = generateAdminToken({
    id: admin.id,
    name: admin.name,
    email: admin.email,
    phone: admin.phone,
  });

  return SuccessResponse(
    res,
    {
      message: "Tenant registered with Apple successfully",
      token,
      subdomain: apiSubdomain,
      admin,
      user,
    },
    201
  );
}

// كلمات محجوزة شائعة لا يُنصح بالسماح بها كـ subdomain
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
]);

/**
 * تنظيف النص ليصبح صالحاً كـ subdomain
 * - حروف صغيرة (a-z) وأرقام (0-9) وشرطة (-) فقط
 * - إزالة المسافات والرموز والعلامات الخاصة
 * - منع البدء أو الانتهاء بشرطة أو تكرار الشرطات
 */
export function sanitizeSubdomain(
  rawInput: unknown,
  { minLength = 3, maxLength = 63 }: { minLength?: number; maxLength?: number } = {}
): string {
  if (!rawInput || typeof rawInput !== "string") {
    return "";
  }

  let cleaned = rawInput
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-") // استبدال أي رموز أو مسافات أو حروف غير إنجليزية بـ -
    .replace(/-{2,}/g, "-")      // دمج الشرطات المتكررة في شرطة واحدة
    .replace(/^-+|-+$/g, "");    // إزالة الشرطات من البداية والنهاية

  if (cleaned.length > maxLength) {
    cleaned = cleaned.slice(0, maxLength).replace(/-+$/g, "");
  }

  if (cleaned.length < minLength) {
    return "";
  }

  return cleaned;
}

/**
 * توليد قائمة أسماء مقترحة نظيفة بناءً على الاسم الأساسي
 */
function buildCandidateSubdomains(baseSubdomain: string, maxLength = 63): string[] {
  const randomDigits = () => Math.floor(10 + Math.random() * 89); // رقمين عشوائيين

  const rawCandidates = [
    `${baseSubdomain}-store`,
    `${baseSubdomain}-shop`,
    `${baseSubdomain}-app`,
    `${baseSubdomain}1`,
    `${baseSubdomain}2`,
    `${baseSubdomain}-${randomDigits()}`,
    `${baseSubdomain}-${randomDigits()}`,
    `my-${baseSubdomain}`,
    `get-${baseSubdomain}`,
  ];

  const uniqueCleaned = new Set<string>();

  for (const candidate of rawCandidates) {
    const clean = sanitizeSubdomain(candidate, { minLength: 3, maxLength });
    if (clean && clean !== baseSubdomain && !RESERVED_SUBDOMAINS.has(clean)) {
      uniqueCleaned.add(clean);
    }
  }

  return Array.from(uniqueCleaned);
}

/**
 * التحقق من إمكانية إنشاء الـ subdomain واقتراح بديل لو كان محجوزاً
 */
export async function checkAndPrepareSubdomain(inputSubdomain: unknown) {
  const cleanSubdomain = sanitizeSubdomain(inputSubdomain);

  if (!cleanSubdomain) {
    return {
      can_make: false,
      subdomain: "",
      suggested_subdomain: null,
      reason: "INVALID_SUBDOMAIN",
    };
  }

  const getTakenSet = async (subdomains: string[]): Promise<Set<string>> => {
    if (subdomains.length === 0) return new Set();
    const lookupValues = Array.from(
      new Set(subdomains.flatMap((s) => [s, formatApiSubdomain(s)]))
    );
    const rows = await db
      .select({ subdomain: users.subdomain })
      .from(users)
      .where(inArray(users.subdomain, lookupValues));

    const taken = new Set<string>();
    for (const row of rows) {
      const val = row.subdomain.toLowerCase();
      taken.add(val);
      taken.add(val.startsWith("api-") ? val.slice(4) : val);
    }
    return taken;
  };

  if (RESERVED_SUBDOMAINS.has(cleanSubdomain)) {
    const candidates = buildCandidateSubdomains(cleanSubdomain);
    const takenSet = await getTakenSet(candidates);
    const suggestedSubdomain = candidates.find((c) => !takenSet.has(c)) || null;

    return {
      can_make: false,
      subdomain: cleanSubdomain,
      suggested_subdomain: suggestedSubdomain,
      reason: "RESERVED_SUBDOMAIN",
    };
  }

  // التحقق هل الـ subdomain موجود بالفعل في جدول users (بصيغة zara أو api-zara)
  const existingUser = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.subdomain, [cleanSubdomain, formatApiSubdomain(cleanSubdomain)]))
    .limit(1);

  if (existingUser.length === 0) {
    return {
      can_make: true,
      subdomain: cleanSubdomain,
      suggested_subdomain: null,
    };
  }

  // لو موجود: توليد اقتراحات نظيفة وفحص المتاح منها في قاعدة البيانات
  const candidates = buildCandidateSubdomains(cleanSubdomain);
  const takenCandidates = await getTakenSet(candidates);
  let suggestedSubdomain =
    candidates.find((candidate) => !takenCandidates.has(candidate)) || null;

  // fallback احتياطي لو كل الاقتراحات السابقة كانت محجوزة
  if (!suggestedSubdomain) {
    for (let i = 0; i < 5; i++) {
      const fallback = sanitizeSubdomain(
        `${cleanSubdomain}-${Date.now().toString().slice(-4)}${i}`
      );
      if (!fallback) continue;
      const check = await db
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.subdomain, [fallback, formatApiSubdomain(fallback)]))
        .limit(1);

      if (check.length === 0) {
        suggestedSubdomain = fallback;
        break;
      }
    }
  }

  return {
    can_make: false,
    subdomain: cleanSubdomain,
    suggested_subdomain: suggestedSubdomain,
  };
}

/**
 * Public Subdomain Availability Check:
 * - Sanitizes the input subdomain
 * - Checks if reserved or already taken in central `users`
 * - Suggests an available alternative if unavailable
 */
export async function checkSubdomain(req: Request, res: Response) {
  const { subdomain } = req.body;
  const result = await checkAndPrepareSubdomain(subdomain);
  return SuccessResponse(res, result, 200);
}
