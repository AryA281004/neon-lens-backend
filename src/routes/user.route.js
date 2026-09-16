import express from "express";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { updateMyUserSchema } from "../validators/user.validator.js";
import {
	getMyUserDetails,
	updateMyUserDetails,
	getUserDetailsById,
	getUserDetailsByUsername,
	getUserPostsCount,
} from "../controllers/user.controller.js";

const route = express.Router();

// 👤 My profile details (auth required)
route.get("/me", authMiddleware, getMyUserDetails);
route.put("/me", authMiddleware, validateRequest(updateMyUserSchema), updateMyUserDetails);

// 📊 User posts count (for profile stats)
route.get("/:userId/posts/count", authMiddleware , getUserPostsCount);

// 🔎 Public user details by username (excluding followers/following count)
route.get("/username/:username", authMiddleware , getUserDetailsByUsername);

// 🔎 Public user details by id (excluding followers/following count)
route.get("/:userId", authMiddleware , getUserDetailsById);



export default route;
