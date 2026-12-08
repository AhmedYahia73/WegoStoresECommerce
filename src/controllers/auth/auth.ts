import { Request, Response } from "express";
import { db } from "../../models/db";
import { admins } from "../../models/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcrypt";
import { generateAdminToken } from "../../utils/auth";
import { UnauthorizedError } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import {
  registerPendingTenantUser,
  verifyTenantEmailAndProvision,
  signupTenantWithGoogle,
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