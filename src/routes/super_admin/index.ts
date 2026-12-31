import { Router } from "express";
import { authenticated } from "../../middlewares/authenticated";
import authRouter from "./auth";
import adminsRouter from "./admins";
import paymentMethodsRouter from "./paymentMethods";
import usersRouter from "./users";
import packagesRouter from "./packages";
import userOrdersRouter from "./userOrders";
import walletOrdersRouter from "./walletOrders";
import paymobRouter from "./paymob";
import ordersRouter from "./orders";
import settingsRouter from "./settings";
import themesRouter from "./themes";
import sectionsRouter from "./sections";
import sectionThemesRouter from "./sectionThemes";
import modulePackagesRouter from "./modulePackages";
import moduleExtrasRouter from "./moduleExtras";
import userModuleOrdersRouter from "./userModuleOrders";
import affiliatesRouter from "./affiliates";
import affiliateDomainsRouter from "./affiliateDomains";
import affiliatePayoutsRouter from "./affiliatePayouts";
import payoutMethodsRouter from "./payoutMethods";

const router = Router();

// Public Super Admin Auth Route (Login via `admins` table)
router.use("/auth", authRouter);

// Protected Super Admin Routes (Must be logged in at `admins` table)
router.use(authenticated);
router.use("/admins", adminsRouter);
router.use("/payment_methods", paymentMethodsRouter);
router.use("/users", usersRouter);
router.use("/packages", packagesRouter);
router.use("/orders", ordersRouter);
router.use("/user_orders", userOrdersRouter);
router.use("/wallet_orders", walletOrdersRouter);
router.use("/paymob", paymobRouter);
router.use("/settings", settingsRouter);
router.use("/themes", themesRouter);
router.use("/sections", sectionsRouter);
router.use("/section_themes", sectionThemesRouter);
router.use("/module-packages", modulePackagesRouter);
router.use("/module-extras", moduleExtrasRouter);
router.use("/user-module-orders", userModuleOrdersRouter);
router.use("/affiliates", affiliatesRouter);
router.use("/affiliate-domains", affiliateDomainsRouter);
router.use("/affiliate-payouts", affiliatePayoutsRouter);
router.use("/payout-methods", payoutMethodsRouter);

export default router;
