import { Router } from "express";
import {
  getAllThemes,
  getThemesSelection,
  getThemeById,
  createTheme,
  updateTheme,
  deleteTheme,
  bulkDeleteThemes,
} from "../../controllers/super_admin/themes";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import {
  createThemeSchema,
  updateThemeSchema,
  themeIdParamSchema,
} from "../../validators/super_admin/themes";
import { bulkDeleteSchema } from "../../validators/super_admin/common";

const router = Router();

router.delete("/bulk", checkOnlyAdmin(), validate(bulkDeleteSchema), catchAsync(bulkDeleteThemes));

router.get("/", checkOnlyAdmin(), catchAsync(getAllThemes));
router.get("/select", checkOnlyAdmin(), catchAsync(getThemesSelection));
router.get("/:id", checkOnlyAdmin(), validate(themeIdParamSchema), catchAsync(getThemeById));
router.post("/", checkOnlyAdmin(), validate(createThemeSchema), catchAsync(createTheme));
router.put("/:id", checkOnlyAdmin(), validate(updateThemeSchema), catchAsync(updateTheme));
router.delete("/:id", checkOnlyAdmin(), validate(themeIdParamSchema), catchAsync(deleteTheme));

export default router;
