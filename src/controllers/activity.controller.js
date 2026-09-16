import mongoose from "mongoose";
import followModel from "../models/follow.model.js";
import postModel from "../models/post.model.js";

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const MAX_RESPONSE_LIMIT = 50;
export const FOLLOW_FETCH_LIMIT = 200;
export const MAX_POSTS = 60;
export const MAX_EVENTS_PER_POST = 30;
export const ACTOR_PROJECTION = "username firstName lastName profilePic";

export const clampInt = (value, fallback, min, max) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  const rounded = Math.floor(num);
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
};

export const normalizeId = (value) => (value ? value.toString() : "");

const sanitizeActor = (user) => {
  if (!user) return null;
  const doc = user.toObject ? user.toObject() : user;
  const id = normalizeId(doc._id);
  if (!id) return null;

  return {
    id,
    _id: doc._id,
    username: doc.username,
    firstName: doc.firstName,
    lastName: doc.lastName,
    profilePic: doc.profilePic,
  };
};

const buildPostSummary = (post) => ({
  id: normalizeId(post?._id),
  image: post?.image || "",
  caption: post?.caption || "",
});

const buildEventId = (...parts) => parts.filter(Boolean).join(":");

export const parseTypes = (value) => {
  if (typeof value !== "string") return new Set();
  return new Set(
    value
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  );
};

export const fetchActivityFeed = async (userId) => {
  const [follows, posts] = await Promise.all([
    followModel
      .find({ following: userId })
      .sort({ createdAt: -1 })
      .limit(FOLLOW_FETCH_LIMIT)
      .populate("follower", ACTOR_PROJECTION)
      .lean(),
    postModel
      .find({ author: userId })
      .select("image caption likes comments savedBy shares createdAt")
      .sort({ createdAt: -1 })
      .limit(MAX_POSTS)
      .populate("likes.userId", ACTOR_PROJECTION)
      .populate("comments.commenterId", ACTOR_PROJECTION)
      .populate("savedBy.userId", ACTOR_PROJECTION)
      .populate("shares.userId", ACTOR_PROJECTION)
      .lean(),
  ]);

  const events = [];

  for (const follow of follows || []) {
    const actor = sanitizeActor(follow?.follower);
    const actorId = normalizeId(actor?.id || actor?._id);

    if (!actor || !actorId || actorId === userId) continue;

    events.push({
      id: buildEventId("follow", follow?._id, actorId),
      type: "follow",
      actor,
      createdAt: follow?.createdAt,
      target: {
        type: "profile",
        id: userId,
      },
    });
  }

  for (const post of posts || []) {
    const postSummary = buildPostSummary(post);
    const postId = postSummary.id;
    const baseTarget = {
      type: "post",
      id: postId,
      image: postSummary.image,
      caption: postSummary.caption,
    };

    const likes = Array.isArray(post?.likes)
      ? post.likes.slice(-MAX_EVENTS_PER_POST)
      : [];
    for (const like of likes) {
      const actor = sanitizeActor(like?.userId);
      const actorId = normalizeId(actor?.id || actor?._id);
      if (!actor || !actorId || actorId === userId) continue;
      if (!like?.createdAt) continue;

      events.push({
        id: buildEventId("like", postId, actorId, new Date(like.createdAt).getTime()),
        type: "like",
        actor,
        createdAt: like.createdAt,
        target: baseTarget,
      });
    }

    const comments = Array.isArray(post?.comments)
      ? post.comments.slice(-MAX_EVENTS_PER_POST)
      : [];
    for (const comment of comments) {
      const actor = sanitizeActor(comment?.commenterId);
      const actorId = normalizeId(actor?.id || actor?._id);
      if (!actor || !actorId || actorId === userId) continue;
      if (!comment?.createdAt) continue;

      events.push({
        id: buildEventId("comment", postId, actorId, new Date(comment.createdAt).getTime()),
        type: "comment",
        actor,
        createdAt: comment.createdAt,
        target: baseTarget,
        metadata: {
          text: comment?.text || "",
        },
      });
    }

    const saves = Array.isArray(post?.savedBy)
      ? post.savedBy.slice(-MAX_EVENTS_PER_POST)
      : [];
    for (const save of saves) {
      const actor = sanitizeActor(save?.userId);
      const actorId = normalizeId(actor?.id || actor?._id);
      if (!actor || !actorId || actorId === userId) continue;
      if (!save?.createdAt) continue;

      events.push({
        id: buildEventId("save", postId, actorId, new Date(save.createdAt).getTime()),
        type: "save",
        actor,
        createdAt: save.createdAt,
        target: baseTarget,
      });
    }

    const shares = Array.isArray(post?.shares)
      ? post.shares.slice(-MAX_EVENTS_PER_POST)
      : [];
    for (const share of shares) {
      const actor = sanitizeActor(share?.userId);
      const actorId = normalizeId(actor?.id || actor?._id);
      if (!actor || !actorId || actorId === userId) continue;
      if (!share?.createdAt) continue;

      events.push({
        id: buildEventId("share", postId, actorId, new Date(share.createdAt).getTime()),
        type: "share",
        actor,
        createdAt: share.createdAt,
        target: baseTarget,
      });
    }
  }

  return events;
};

export const getMyActivity = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const page = clampInt(req.query?.page, DEFAULT_PAGE, 1, 100000);
    const limit = clampInt(req.query?.limit, DEFAULT_LIMIT, 1, MAX_RESPONSE_LIMIT);
    const typesFilter = parseTypes(req.query?.types);

    const events = await fetchActivityFeed(userId);

    const filteredEvents = typesFilter.size
      ? events.filter((event) => typesFilter.has(event.type))
      : events;

    filteredEvents.sort((a, b) => {
      const aTime = new Date(a?.createdAt || 0).getTime();
      const bTime = new Date(b?.createdAt || 0).getTime();
      return bTime - aTime;
    });

    const total = filteredEvents.length;
    const start = (page - 1) * limit;
    const pagedEvents = filteredEvents.slice(start, start + limit);
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const hasNextPage = start + limit < total;

    return res.json({
      message: "Activity feed",
      activities: pagedEvents,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage,
      },
    });
  } catch (error) {
    console.error("Activity feed error:", error);
    return res.status(500).json({ message: "Server error fetching activity" });
  }
};
