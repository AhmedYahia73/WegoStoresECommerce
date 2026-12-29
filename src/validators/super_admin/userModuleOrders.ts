import z from "zod";

export const createUserModuleOrderSchema = z.object({
  body: z.object({
    user_id: z.string().uuid(),
    module_package_id: z.string().uuid(),
    price: z.coerce.number().min(0).optional(),
    duration_months: z.coerce.number().int().min(1).max(60).optional(),
    payment_method_id: z.string().uuid().optional().nullable(),
    payment_method: z.string().trim().min(1).optional(),
    receipt: z.string().trim().optional().nullable(),
  }),
});

export const updateUserModuleOrderStatusSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z
    .object({
      status: z.enum(["approve", "reject"]),
      reject_reason: z.string().trim().optional().nullable(),
    })
    .superRefine((data, ctx) => {
      if (data.status === "reject" && (!data.reject_reason || !data.reject_reason.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["reject_reason"],
          message: "reject_reason is required when rejecting an order",
        });
      }
    }),
});
