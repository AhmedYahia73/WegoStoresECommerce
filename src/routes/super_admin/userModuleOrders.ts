import { Router } from "express";
import {
  createUserModuleOrder,
  deleteUserModuleOrder,
  getAllUserModuleOrders,
  getUserModuleOrderById,
  getUserModuleOrderCounts,
  getUserModuleOrdersLists,
  updateUserModuleOrderStatus,
} from "../../controllers/super_admin/userModuleOrders";
import { catchAsync } from "../../utils/catchAsync";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import {
  createUserModuleOrderSchema,
  updateUserModuleOrderStatusSchema,
} from "../../validators/super_admin/userModuleOrders";

const router = Router();

router.get("/lists", checkOnlyAdmin(), catchAsync(getUserModuleOrdersLists));
router.get("/counts", checkOnlyAdmin(), catchAsync(getUserModuleOrderCounts));
router.get("/", checkOnlyAdmin(), catchAsync(getAllUserModuleOrders));
router.get("/:id", checkOnlyAdmin(), catchAsync(getUserModuleOrderById));
router.post(
  "/",
  checkOnlyAdmin(),
  validate(createUserModuleOrderSchema),
  catchAsync(createUserModuleOrder)
);
router.patch(
  "/:id/status",
  checkOnlyAdmin(),
  validate(updateUserModuleOrderStatusSchema),
  catchAsync(updateUserModuleOrderStatus)
);
router.delete("/:id", checkOnlyAdmin(), catchAsync(deleteUserModuleOrder));

export default router;
