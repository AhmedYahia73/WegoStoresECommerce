import z from "zod";

const localizedObjSchema = z.record(z.string(), z.string().trim().min(1)).refine(
  (o) => Object.keys(o).length > 0,
  "At least one language translation is required"
);

export const createModuleExtraSchema = z.object({
  body: z
    .object({
      name: localizedObjSchema,
      description: z.record(z.string(), z.string()).optional().nullable(),
      is_once: z.boolean().default(false),
      price: z.coerce.number().min(0).optional().nullable(),
      monthly_price: z.coerce.number().min(0).optional().nullable(),
      yearly_price: z.coerce.number().min(0).optional().nullable(),
      pos: z.boolean().optional().default(false),
      status: z.boolean().optional().default(true),
      sort: z.coerce.number().int().min(0).optional().default(0),
    })
    .superRefine((d, ctx) => {
      if (d.is_once) {
        if (d.price === undefined || d.price === null) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["price"],
            message: "price is required when is_once is true",
          });
        }
      } else {
        if (d.monthly_price === undefined || d.monthly_price === null) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["monthly_price"],
            message: "monthly_price is required when is_once is false",
          });
        }
        if (d.yearly_price === undefined || d.yearly_price === null) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["yearly_price"],
            message: "yearly_price is required when is_once is false",
          });
        }
      }
    }),
});

export const updateModuleExtraSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    name: localizedObjSchema.optional(),
    description: z.record(z.string(), z.string()).optional().nullable(),
    is_once: z.boolean().optional(),
    price: z.coerce.number().min(0).optional().nullable(),
    monthly_price: z.coerce.number().min(0).optional().nullable(),
    yearly_price: z.coerce.number().min(0).optional().nullable(),
    pos: z.boolean().optional(),
    status: z.boolean().optional(),
    sort: z.coerce.number().int().min(0).optional(),
  }),
});

export const toggleModuleExtraStatusSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({ status: z.boolean().optional() }).optional(),
});
