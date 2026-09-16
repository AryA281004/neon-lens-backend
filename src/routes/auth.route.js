import { registerUser , loginUser , logoutUser, refreshAccessToken , checkUsernameAvailability, otpForGmailConfirmation, verifyOtpForGmailConfirmation, issueSwitchToken, switchAccount } from "../controllers/auth.controller.js";
import { registerSchema , loginSchema, refreshTokenSchema, otpRequestSchema, switchAccountSchema } from "../validators/auth.validator.js";
import { validateRequest } from "../middleware/validateRequest.js";
import express from "express";
import { authMiddleware } from "../middleware/auth.middleware.js";

const route = express.Router();

// 🌟 User Registration
route.post("/register", validateRequest(registerSchema), registerUser);
route.post("/login", validateRequest(loginSchema), loginUser);
route.post("/register-otp", validateRequest(otpRequestSchema), otpForGmailConfirmation);
route.post("/verify-otp", verifyOtpForGmailConfirmation);
route.post("/check-username", checkUsernameAvailability);

route.post("/logout", logoutUser); // ✅ No auth needed - just clear cookies
route.post("/refresh-token", refreshAccessToken);
route.post("/issue-switch-token", authMiddleware, issueSwitchToken);
route.post("/switch-account", validateRequest(switchAccountSchema), switchAccount);

export default route;
