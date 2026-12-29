import z from "zod";

const localizedObjSchema = z.record(z.string(), z.string().trim().min(1)).refine(
  (o) => Object.keys(o).length > 0,
  "At least one language translation is required"
);

const featuresSchema = z
  .object({
    pos_core: z.boolean().optional(),
    branches: z.boolean().optional(),
    pos_pricing: z.boolean().optional(),
    financial_accounts: z.boolean().optional(),
    expenses_revenues: z.boolean().optional(),
    installments_receivables: z.boolean().optional(),
    pos_reports_ledger: z.boolean().optional(),
    suppliers: z.boolean().optional(),
    warehouses_units: z.boolean().optional(),
    purchases: z.boolean().optional(),
    payables: z.boolean().optional(),
    transfers_stocking: z.boolean().optional(),
    currencies: z.boolean().optional(),
  })
  .optional();

export const createModulePackageSchema = z.object({
  body: z
    .object({
      name: localizedObjSchema,
      description: z.record(z.string(), z.string()).optional().nullable(),
      price: z.coerce.number().min(0),
      service_fees: z.coerce.number().min(0).optional().default(0),
      duration_months: z.coerce.number().int().min(1).max(60).default(1),
      pos: z.boolean().default(false),
      supplier: z.boolean().default(false),
      features: featuresSchema,
      status: z.boolean().optional().default(true),
      sort: z.coerce.number().int().min(0).optional().default(0),
    })
    .refine(
      (d) =>
        d.pos ||
        d.supplier ||
        (d.features && Object.values(d.features).some((v) => v === true)),
      "At least one module (pos, supplier, or a feature flag) must be enabled"
    ),
});

export const updateModulePackageSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    name: localizedObjSchema.optional(),
    description: z.record(z.string(), z.string()).optional().nullable(),
    price: z.coerce.number().min(0).optional(),
    service_fees: z.coerce.number().min(0).optional(),
    duration_months: z.coerce.number().int().min(1).max(60).optional(),
    pos: z.boolean().optional(),
    supplier: z.boolean().optional(),
    features: featuresSchema,
    status: z.boolean().optional(),
    sort: z.coerce.number().int().min(0).optional(),
  }),
});

export const toggleModulePackageStatusSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({ status: z.boolean().optional() }).optional(),
});
