import { Router } from "express";
import { listAffiliateDomains } from "../../controllers/super_admin/affiliates";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import { listDomainsSchema } from "../../validators/super_admin/affiliates";

const router = Router();

// Read only: the super admin approves the affiliate account, not the domain
router.get("/", checkOnlyAdmin(), validate(listDomainsSchema), catchAsync(listAffiliateDomains));

export default router;
