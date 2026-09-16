import mongoose from "mongoose";
import userModel from "../models/user.model.js";
import { fetchActivityFeed, clampInt, parseTypes } from "./activity.controller.js";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_RESPONSE_LIMIT = 50;

const applyPagination = (events, page, limit) => {
  const total = events.length;
  const start = (page - 1) * limit;
  const pagedEvents = events.slice(start, start + limit);
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  return {
    items: pagedEvents,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: start + limit < total,
    },
  };
};

export const getMyNotifications = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const page = clampInt(req.query?.page, DEFAULT_PAGE, 1, 100000);
    const limit = clampInt(req.query?.limit, DEFAULT_LIMIT, 1, MAX_RESPONSE_LIMIT);
    const typesFilter = parseTypes(req.query?.types);

    const [user, events] = await Promise.all([
      userModel.findById(userId).select("lastNotificationsReadAt").lean(),
      fetchActivityFeed(userId),
    ]);

    const readAt = user?.lastNotificationsReadAt ? new Date(user.lastNotificationsReadAt).getTime() : 0;
    const filteredEvents = typesFilter.size ? events.filter((event) => typesFilter.has(event.type)) : events;

    filteredEvents.sort((a, b) => {
      const aTime = new Date(a?.createdAt || 0).getTime();
      const bTime = new Date(b?.createdAt || 0).getTime();
      return bTime - aTime;
    });

    const items = filteredEvents.map((event) => ({
      ...event,
      isNew: new Date(event.createdAt).getTime() > readAt,
    }));

    const unreadCount = items.reduce(
      (count, item) => count + (item.isNew ? 1 : 0),
      0,
    );

    const { items: pagedItems, pagination } = applyPagination(items, page, limit);

    return res.json({
      message: "Notifications feed",
      notifications: pagedItems,
      unreadCount,
      lastNotificationsReadAt: user?.lastNotificationsReadAt || null,
      pagination,
    });
  } catch (error) {
    console.error("Notifications feed error:", error);
    return res.status(500).json({ message: "Server error fetching notifications" });
  }
};

export const markAllNotificationsRead = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    await userModel.findByIdAndUpdate(userId, {
      lastNotificationsReadAt: new Date(),
    });

    return res.json({ message: "Notifications marked as read" });
  } catch (error) {
    console.error("Mark notifications read error:", error);
    return res.status(500).json({ message: "Server error marking notifications read" });
  }
};
