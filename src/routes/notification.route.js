import express from "express";
import { authMiddleware } from "../middleware/auth.middleware.js";
import {
  getMyNotifications,
  markAllNotificationsRead,
} from "../controllers/notification.controller.js";

const route = express.Router();

route.get("/", authMiddleware, getMyNotifications);
route.patch("/mark-all-read", authMiddleware, markAllNotificationsRead);

export default route;
