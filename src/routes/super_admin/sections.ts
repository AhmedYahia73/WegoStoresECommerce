import { Router } from "express";
import {
  getAllSections,
  getSectionsLists,
  getSectionById,
  createSection,
  updateSection,
  deleteSection,
  bulkDeleteSections,
} from "../../controllers/super_admin/sections";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import {
  createSectionSchema,
  updateSectionSchema,
  sectionIdParamSchema,
} from "../../validators/super_admin/sections";
import { bulkDeleteSchema } from "../../validators/super_admin/common";

const router = Router();

router.delete("/bulk", checkOnlyAdmin(), validate(bulkDeleteSchema), catchAsync(bulkDeleteSections));

router.get("/lists", checkOnlyAdmin(), catchAsync(getSectionsLists));
router.get("/", checkOnlyAdmin(), catchAsync(getAllSections));
router.get("/:id", checkOnlyAdmin(), validate(sectionIdParamSchema), catchAsync(getSectionById));
router.post("/", checkOnlyAdmin(), validate(createSectionSchema), catchAsync(createSection));
router.put("/:id", checkOnlyAdmin(), validate(updateSectionSchema), catchAsync(updateSection));
router.delete("/:id", checkOnlyAdmin(), validate(sectionIdParamSchema), catchAsync(deleteSection));

export default router;
