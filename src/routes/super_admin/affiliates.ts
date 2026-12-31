import { Router } from "express";
import {
  approveAffiliate,
  getAffiliateById,
  getAffiliateNationalId,
  listAffiliates,
  listPendingAffiliates,
  rejectAffiliate,
  updateAffiliate,
} from "../../controllers/super_admin/affiliates";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import {
  idParamSchema,
  listAffiliatesSchema,
  rejectSchema,
  updateAffiliateSchema,
} from "../../validators/super_admin/affiliates";

const router = Router();

router.get("/", checkOnlyAdmin(), validate(listAffiliatesSchema), catchAsync(listAffiliates));
router.get("/pending", checkOnlyAdmin(), catchAsync(listPendingAffiliates));
router.get("/:id", checkOnlyAdmin(), validate(idParamSchema), catchAsync(getAffiliateById));
router.get("/:id/national-id", checkOnlyAdmin(), validate(idParamSchema), catchAsync(getAffiliateNationalId));
router.post("/:id/approve", checkOnlyAdmin(), validate(idParamSchema), catchAsync(approveAffiliate));
router.post("/:id/reject", checkOnlyAdmin(), validate(rejectSchema), catchAsync(rejectAffiliate));
router.put("/:id", checkOnlyAdmin(), validate(updateAffiliateSchema), catchAsync(updateAffiliate));

export default router;
