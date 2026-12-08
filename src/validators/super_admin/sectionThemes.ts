import z from "zod";

export const createSectionThemeSchema = z.object({
  body: z.object({
    name: z
      .string({ required_error: "Section theme name is required" })
      .trim()
      .min(1, "Section theme name is required"),
    section_id: z
      .string({ required_error: "Section ID is required" })
      .uuid("Invalid section ID"),
    status: z.boolean().optional(),
  }),
});

export const updateSectionThemeSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Section theme ID is required" }).uuid("Invalid section theme ID"),
  }),
  body: z.object({
    name: z.string().trim().min(1, "Section theme name cannot be empty").optional(),
    section_id: z.string().uuid("Invalid section ID").optional(),
    status: z.boolean().optional(),
  }),
});

export const sectionThemeIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Section theme ID is required" }).uuid("Invalid section theme ID"),
  }),
});

export const sectionIdQuerySchema = z.object({
  query: z.object({
    section_id: z
      .string({ required_error: "Section ID is required" })
      .uuid("Invalid section ID"),
    page: z.string().optional(),
    limit: z.string().optional(),
  }),
});
