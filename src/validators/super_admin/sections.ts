import z from "zod";

export const createSectionSchema = z.object({
  body: z.object({
    name: z
      .string({ required_error: "Section name is required" })
      .trim()
      .min(1, "Section name is required"),
    theme_id: z
      .string({ required_error: "Theme ID is required" })
      .uuid("Invalid theme ID"),
    status: z.boolean().optional(),
  }),
});

export const updateSectionSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Section ID is required" }).uuid("Invalid section ID"),
  }),
  body: z.object({
    name: z.string().trim().min(1, "Section name cannot be empty").optional(),
    theme_id: z.string().uuid("Invalid theme ID").optional(),
    status: z.boolean().optional(),
  }),
});

export const sectionIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Section ID is required" }).uuid("Invalid section ID"),
  }),
});
