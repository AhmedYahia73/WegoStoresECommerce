import { Router } from "express";
import {
  createModulePackage,
  deleteModulePackage,
  getAllModulePackages,
  getModulePackageById,
  getModulePackagesSelection,
  toggleModulePackageStatus,
  updateModulePackage,
} from "../../controllers/super_admin/modulePackages";
import { catchAsync } from "../../utils/catchAsync";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import {
  createModulePackageSchema,
  toggleModulePackageStatusSchema,
  updateModulePackageSchema,
} from "../../validators/super_admin/modulePackages";

const router = Router();

router.get("/select", checkOnlyAdmin(), catchAsync(getModulePackagesSelection));
router.get("/", checkOnlyAdmin(), catchAsync(getAllModulePackages));
router.get("/:id", checkOnlyAdmin(), catchAsync(getModulePackageById));
router.post(
  "/",
  checkOnlyAdmin(),
  validate(createModulePackageSchema),
  catchAsync(createModulePackage)
);
router.put(
  "/:id",
  checkOnlyAdmin(),
  validate(updateModulePackageSchema),
  catchAsync(updateModulePackage)
);
router.patch(
  "/:id/status",
  checkOnlyAdmin(),
  validate(toggleModulePackageStatusSchema),
  catchAsync(toggleModulePackageStatus)
);
router.delete("/:id", checkOnlyAdmin(), catchAsync(deleteModulePackage));

export default router;
