import z from "zod";

export const createThemeSchema = z.object({
  body: z.object({
    name: z.string({ required_error: "Theme name is required" }).trim().min(1, "Theme name is required"),
    status: z.boolean().optional(),
  }),
});

export const updateThemeSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Theme ID is required" }).uuid("Invalid theme ID"),
  }),
  body: z.object({
    name: z.string().trim().min(1, "Theme name cannot be empty").optional(),
    status: z.boolean().optional(),
  }),
});

export const themeIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Theme ID is required" }).uuid("Invalid theme ID"),
  }),
});
