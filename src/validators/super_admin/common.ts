import z from "zod";

const optionalBooleanSchema = z.preprocess((val) => {
  if (typeof val === "string") {
    const lower = val.trim().toLowerCase();
    if (lower === "true" || lower === "1") return true;
    if (lower === "false" || lower === "0") return false;
  }
  return val;
}, z.boolean().optional());

export const bulkDeleteSchema = z.object({
  body: z.object({
    ids: z
      .array(z.string().min(1, "ID cannot be empty"), {
        required_error: "Array of IDs is required",
      })
      .min(1, "At least one ID must be provided"),
    delete_children: optionalBooleanSchema,
    delete_childreen: optionalBooleanSchema,
  }),
  query: z
    .object({
      delete_children: optionalBooleanSchema,
      delete_childreen: optionalBooleanSchema,
    })
    .optional(),
});
