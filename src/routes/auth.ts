import { Router } from "express";
import {
  signup,
  verifyEmail,
  signupWithGoogle,
  signupWithApple,
  checkSubdomain,
} from "../controllers/auth/auth";
import { catchAsync } from "../utils/catchAsync";
import { validate } from "../middlewares/validation";
import {
  tenantSignupSchema,
  verifyEmailSchema,
  googleSignupSchema,
  appleSignupSchema,
  checkSubdomainSchema,
} from "../validators/auth";

const router = Router();

// Public Tenant Signup (No auth required)
router.post("/signup", validate(tenantSignupSchema), catchAsync(signup));

// Public Tenant Email Verification (Activates subdomain & creates schema)
router.post("/verify", validate(verifyEmailSchema), catchAsync(verifyEmail));

// Public Tenant Signup with Google (Immediately activates subdomain & creates schema)
router.post("/signup/google", validate(googleSignupSchema), catchAsync(signupWithGoogle));

// Public Tenant Signup with Apple (Immediately activates subdomain & creates schema)
router.post("/signup/apple", validate(appleSignupSchema), catchAsync(signupWithApple));

// Public Subdomain Availability Check
router.post("/check-subdomain", validate(checkSubdomainSchema), catchAsync(checkSubdomain));

export default router;
