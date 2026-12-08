import { Router } from "express";
import { signup, verifyEmail, signupWithGoogle } from "../controllers/auth/auth";
import { catchAsync } from "../utils/catchAsync";
import { validate } from "../middlewares/validation";
import {
  tenantSignupSchema,
  verifyEmailSchema,
  googleSignupSchema,
} from "../validators/auth";

const router = Router();

// Public Tenant Signup (No auth required)
router.post("/signup", validate(tenantSignupSchema), catchAsync(signup));

// Public Tenant Email Verification (Activates subdomain & creates schema)
router.post("/verify", validate(verifyEmailSchema), catchAsync(verifyEmail));

// Public Tenant Signup with Google (Immediately activates subdomain & creates schema)
router.post("/signup/google", validate(googleSignupSchema), catchAsync(signupWithGoogle));

export default router;
