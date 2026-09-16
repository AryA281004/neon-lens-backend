import express from "express";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { getMyActivity } from "../controllers/activity.controller.js";

const route = express.Router();

// Activity feed (auth required)
route.get("/", authMiddleware, getMyActivity);

export default route;
