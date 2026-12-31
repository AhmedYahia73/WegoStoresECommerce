import { Router } from "express";
import {
  createPayoutMethod,
  deletePayoutMethod,
  listPayoutMethods,
  updatePayoutMethod,
} from "../../controllers/super_admin/affiliatePayouts";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import {
  createPayoutMethodSchema,
  idParamSchema,
  updatePayoutMethodSchema,
} from "../../validators/super_admin/affiliates";

const router = Router();

router.get("/", checkOnlyAdmin(), catchAsync(listPayoutMethods));
router.post("/", checkOnlyAdmin(), validate(createPayoutMethodSchema), catchAsync(createPayoutMethod));
router.put("/:id", checkOnlyAdmin(), validate(updatePayoutMethodSchema), catchAsync(updatePayoutMethod));
router.delete("/:id", checkOnlyAdmin(), validate(idParamSchema), catchAsync(deletePayoutMethod));

export default router;
