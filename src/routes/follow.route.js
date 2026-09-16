import express from "express";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { followUser, unfollowUser, getFollowers, getFollowing , getFollowersCount , getFollowingCount , checkIfFollowing} from "../controllers/follow.controller.js";

const route = express.Router();

// 🔗 Follow a user (auth required)
route.post("/follow/:userId", authMiddleware, followUser);

// 🔗 Unfollow a user (auth required)
route.post("/unfollow/:userId", authMiddleware, unfollowUser);

// 👥 Get followers of a user
route.get("/followers/:userId", authMiddleware, getFollowers);

// 👥 Get following of a user
route.get("/following/:userId", authMiddleware, getFollowing);

// 👥 Get followers count of a user
route.get("/followers/:userId/count", authMiddleware, getFollowersCount);

// 👥 Get following count of a user
route.get("/following/:userId/count", authMiddleware, getFollowingCount);

// 🔍 Check if current user is following another user
route.get("/check-following/:userId", authMiddleware, checkIfFollowing);

export default route;