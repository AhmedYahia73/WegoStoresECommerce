import z from "zod";

const optionalNumber = (schema: z.ZodNumber) =>
  z.preprocess(
    (val) => (typeof val === "string" && val.trim() !== "" ? Number(val) : val),
    schema.min(0, "Must be 0 or greater").optional()
  );

export const upsertSettingsSchema = z.object({
  body: z.object({
    perimission_days: z.preprocess(
      (val) => (typeof val === "string" && val.trim() !== "" ? Number(val) : val),
      z
        .number({
          required_error: "perimission_days is required",
          invalid_type_error: "perimission_days must be a number",
        })
        .int("perimission_days must be an integer")
        .min(0, "perimission_days must be 0 or greater")
    ),
    minOrdersPerWebsitePerMonth: optionalNumber(z.number().int("Must be a whole number")),
    minClientsPerMonth: optionalNumber(z.number().int("Must be a whole number")),
    profitPercentage: optionalNumber(z.number().max(100, "profitPercentage must be at most 100")),
  }),
});
