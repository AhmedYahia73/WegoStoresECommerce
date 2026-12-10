import z from "zod";

export const createSectionSchema = z.object({
  body: z.object({
    name: z
      .string({ required_error: "Section name is required" })
      .trim()
      .min(1, "Section name is required"),
    theme_ids: z
      .array(z.string().uuid("Invalid theme ID"), {
        required_error: "Theme IDs are required",
      })
      .min(1, "At least one theme ID is required"),
    status: z.boolean().optional(),
  }),
});

export const updateSectionSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Section ID is required" }).uuid("Invalid section ID"),
  }),
  body: z.object({
    name: z.string().trim().min(1, "Section name cannot be empty").optional(),
    theme_ids: z
      .array(z.string().uuid("Invalid theme ID"))
      .min(1, "At least one theme ID is required")
      .optional(),
    status: z.boolean().optional(),
  }),
});

export const sectionIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Section ID is required" }).uuid("Invalid section ID"),
  }),
});
