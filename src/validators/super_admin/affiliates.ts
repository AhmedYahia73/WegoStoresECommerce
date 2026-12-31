import z from "zod";

const idParams = z.object({ id: z.string().uuid("Invalid ID") });
const reasonBody = z.object({
  reason: z.string({ required_error: "reason is required" }).trim().min(1, "reason is required"),
});

const payoutInputs = z
  .array(
    z.object({
      key: z
        .string()
        .trim()
        .regex(/^[A-Za-z][A-Za-z0-9_]*$/, "key can only contain letters, numbers, and underscores"),
      label: z.string().trim().min(1, "label is required"),
      required: z.boolean(),
    })
  )
  .min(1, "At least one input is required")
  .refine((items) => new Set(items.map((i) => i.key)).size === items.length, "Input keys must be unique");

export const idParamSchema = z.object({ params: idParams });
export const rejectSchema = z.object({ params: idParams, body: reasonBody });

export const listAffiliatesSchema = z.object({
  query: z.object({
    emailVerified: z.enum(["true", "false"]).optional(),
    approvalStatus: z.enum(["pending", "approved", "rejected"]).optional(),
    status: z.enum(["active", "inactive"]).optional(),
  }),
});

export const updateAffiliateSchema = z.object({
  params: idParams,
  body: z.object({ status: z.enum(["active", "inactive"]) }),
});

export const listDomainsSchema = z.object({
  query: z.object({
    status: z.enum(["pending_dns", "active"]).optional(),
    domainType: z.enum(["subdomain", "custom"]).optional(),
    affiliateId: z.string().uuid().optional(),
  }),
});

export const listPayoutsSchema = z.object({
  query: z.object({
    status: z.enum(["pending", "accepted", "rejected"]).optional(),
    affiliateId: z.string().uuid().optional(),
  }),
});

export const createPayoutMethodSchema = z.object({
  body: z.object({
    name: z.string({ required_error: "name is required" }).trim().min(1, "name is required").max(255),
    inputs: payoutInputs,
    status: z.enum(["active", "inactive"]).optional(),
  }),
});

export const updatePayoutMethodSchema = z.object({
  params: idParams,
  body: z.object({
    name: z.string().trim().min(1, "name is required").max(255).optional(),
    inputs: payoutInputs.optional(),
    status: z.enum(["active", "inactive"]).optional(),
  }),
});
