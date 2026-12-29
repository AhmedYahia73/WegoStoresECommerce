import { Router } from "express";
import {
  createModuleExtra,
  deleteModuleExtra,
  getAllModuleExtras,
  getModuleExtraById,
  getModuleExtrasSelection,
  toggleModuleExtraStatus,
  updateModuleExtra,
} from "../../controllers/super_admin/moduleExtras";
import { catchAsync } from "../../utils/catchAsync";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import {
  createModuleExtraSchema,
  toggleModuleExtraStatusSchema,
  updateModuleExtraSchema,
} from "../../validators/super_admin/moduleExtras";

const router = Router();

router.get("/select", checkOnlyAdmin(), catchAsync(getModuleExtrasSelection));
router.get("/", checkOnlyAdmin(), catchAsync(getAllModuleExtras));
router.get("/:id", checkOnlyAdmin(), catchAsync(getModuleExtraById));
router.post(
  "/",
  checkOnlyAdmin(),
  validate(createModuleExtraSchema),
  catchAsync(createModuleExtra)
);
router.put(
  "/:id",
  checkOnlyAdmin(),
  validate(updateModuleExtraSchema),
  catchAsync(updateModuleExtra)
);
router.patch(
  "/:id/status",
  checkOnlyAdmin(),
  validate(toggleModuleExtraStatusSchema),
  catchAsync(toggleModuleExtraStatus)
);
router.delete("/:id", checkOnlyAdmin(), catchAsync(deleteModuleExtra));

export default router;
