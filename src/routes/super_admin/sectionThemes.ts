import { Router } from "express";
import {
  getAllSectionThemes,
  getSectionThemesBySection,
  getSectionThemesLists,
  getSectionThemeById,
  createSectionTheme,
  updateSectionTheme,
  deleteSectionTheme,
  bulkDeleteSectionThemes,
} from "../../controllers/super_admin/sectionThemes";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import {
  createSectionThemeSchema,
  updateSectionThemeSchema,
  sectionThemeIdParamSchema,
  sectionIdQuerySchema,
} from "../../validators/super_admin/sectionThemes";
import { bulkDeleteSchema } from "../../validators/super_admin/common";

const router = Router();

router.delete("/bulk", checkOnlyAdmin(), validate(bulkDeleteSchema), catchAsync(bulkDeleteSectionThemes));

router.get("/lists", checkOnlyAdmin(), catchAsync(getSectionThemesLists));
router.get("/by-section", checkOnlyAdmin(), validate(sectionIdQuerySchema), catchAsync(getSectionThemesBySection));
router.get("/", checkOnlyAdmin(), catchAsync(getAllSectionThemes));
router.get("/:id", checkOnlyAdmin(), validate(sectionThemeIdParamSchema), catchAsync(getSectionThemeById));
router.post("/", checkOnlyAdmin(), validate(createSectionThemeSchema), catchAsync(createSectionTheme));
router.put("/:id", checkOnlyAdmin(), validate(updateSectionThemeSchema), catchAsync(updateSectionTheme));
router.delete("/:id", checkOnlyAdmin(), validate(sectionThemeIdParamSchema), catchAsync(deleteSectionTheme));

export default router;
