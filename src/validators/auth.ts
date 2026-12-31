import z from "zod";
import { subdomainSchema } from "./super_admin/users";

/** Host of the affiliate page the client signs up from. */
const affiliateDomainSchema = z.string().trim().max(255).optional().nullable();

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email("Invalid email"),
    password: z.string().min(6, "Password must be at leas 6 characters long"),
  }),
});

export const tenantSignupSchema = z.object({
  body: z.object({
    name: z
      .string({ required_error: "Name is required" })
      .min(1, "Name is required"),
    email: z
      .string({ required_error: "Email is required" })
      .email("Invalid email"),
    subdomain: subdomainSchema,
    phone: z
      .string({ required_error: "Phone is required" })
      .min(1, "Phone is required"),
    password: z
      .string({ required_error: "Password is required" })
      .min(6, "Password must be at least 6 characters long"),
    affiliateDomain: affiliateDomainSchema,
  }),
});

export const verifyEmailSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: "Email is required" })
      .email("Invalid email"),
    code: z
      .string({ required_error: "Code is required" })
      .trim()
      .min(4, "Code is required")
      .max(20, "Invalid code"),
  }),
});

export const googleSignupSchema = z.object({
  body: z.object({
    id_token: z
      .string({ required_error: "Google id_token is required" })
      .min(1, "Google id_token is required"),
    subdomain: subdomainSchema,
    phone: z
      .string({ required_error: "Phone is required" })
      .min(1, "Phone is required"),
    name: z.string().trim().min(1, "Name cannot be empty").optional(),
    affiliateDomain: affiliateDomainSchema,
  }),
});

export const appleSignupSchema = z.object({
  body: z.object({
    id_token: z
      .string({ required_error: "Apple id_token is required" })
      .min(1, "Apple id_token is required"),
    subdomain: subdomainSchema,
    phone: z
      .string({ required_error: "Phone is required" })
      .min(1, "Phone is required"),
    name: z.string().trim().min(1, "Name cannot be empty").optional(),
    affiliateDomain: affiliateDomainSchema,
  }),
});

export const checkSubdomainSchema = z.object({
  body: z.object({
    subdomain: z
      .string({ required_error: "Subdomain is required" })
      .trim()
      .min(1, "Subdomain is required"),
  }),
});