import { Router } from "express";
import {
  acceptAffiliatePayout,
  listAffiliatePayouts,
  rejectAffiliatePayout,
} from "../../controllers/super_admin/affiliatePayouts";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import {
  idParamSchema,
  listPayoutsSchema,
  rejectSchema,
} from "../../validators/super_admin/affiliates";

const router = Router();

router.get("/", checkOnlyAdmin(), validate(listPayoutsSchema), catchAsync(listAffiliatePayouts));
router.post("/:id/accept", checkOnlyAdmin(), validate(idParamSchema), catchAsync(acceptAffiliatePayout));
router.post("/:id/reject", checkOnlyAdmin(), validate(rejectSchema), catchAsync(rejectAffiliatePayout));

export default router;
