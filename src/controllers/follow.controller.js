import followModel from "../models/follow.model.js";
import userModel from "../models/user.model.js";
import mongoose from "mongoose";
import { emitNotificationToUser } from "../socket.js";

const FOLLOW_USER_PROJECTION = "username firstName lastName profilePic";

// ✅ Helper
const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);



// ➕ Follow a user
export const followUser = async (req, res) => {
  try {
    const currentUserId = req.user.id;
    const { userId: targetUserId } = req.params;

    if (!isValidObjectId(targetUserId)) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    if (currentUserId === targetUserId) {
      return res.status(400).json({ message: "You cannot follow yourself" });
    }

    const targetUser = await userModel.findById(targetUserId);
    if (!targetUser) {
      return res.status(404).json({ message: "User not found" });
    }

    const alreadyFollowing = await followModel.findOne({
      follower: currentUserId,
      following: targetUserId,
    });

    if (alreadyFollowing) {
      return res.status(400).json({ message: "Already following user" });
    }

    await followModel.create({
      follower: currentUserId,
      following: targetUserId,
    });

    await userModel.findByIdAndUpdate(targetUserId, {
      $inc: { followersCount: 1 },
    });

    await userModel.findByIdAndUpdate(currentUserId, {
      $inc: { followingCount: 1 },
    });

    const actor = await userModel.findById(currentUserId).select("username profilePic firstName lastName").lean();
    if (actor && String(targetUserId) !== String(currentUserId)) {
      emitNotificationToUser(targetUserId, {
        type: "follow",
        actor: {
          id: actor._id?.toString(),
          username: actor.username,
          firstName: actor.firstName,
          lastName: actor.lastName,
          profilePic: actor.profilePic,
        },
        target: {
          type: "profile",
          id: targetUserId,
        },
        createdAt: new Date(),
        message: `${actor.username || actor.firstName || "Someone"} started following you`,
      });
    }

    res.json({
      message: "Followed successfully",
      isFollowing: true,
    });

  } catch (error) {
    console.error("❌ Follow error:", error);
    res.status(500).json({ message: "Server error" });
  }
};



// ➖ Unfollow a user
export const unfollowUser = async (req, res) => {
  try {
    const currentUserId = req.user.id;
    const { userId: targetUserId } = req.params;

    if (!isValidObjectId(targetUserId)) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const existing = await followModel.findOneAndDelete({
      follower: currentUserId,
      following: targetUserId,
    });

    if (!existing) {
      return res.status(400).json({ message: "Not following user" });
    }

    await userModel.findByIdAndUpdate(targetUserId, {
      $inc: { followersCount: -1 },
    });

    await userModel.findByIdAndUpdate(currentUserId, {
      $inc: { followingCount: -1 },
    });

    res.json({
      message: "Unfollowed successfully",
      isFollowing: false,
    });

  } catch (error) {
    console.error("❌ Unfollow error:", error);
    res.status(500).json({ message: "Server error" });
  }
};



// 👥 Get followers of a user
export const getFollowers = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!isValidObjectId(userId)) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const followers = await followModel
      .find({ following: userId })
      .sort({ createdAt: -1 })
      .populate("follower", FOLLOW_USER_PROJECTION)
      .lean();

    const result = followers
      .map((f) => f.follower)
      .filter(Boolean);

    res.json({ followers: result });

  } catch (error) {
    console.error("❌ Get followers error:", error);
    res.status(500).json({ message: "Server error" });
  }
};



// 👤 Get users that a user is following
export const getFollowing = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!isValidObjectId(userId)) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const following = await followModel
      .find({ follower: userId })
      .sort({ createdAt: -1 })
      .populate("following", FOLLOW_USER_PROJECTION)
      .lean();

    const result = following
      .map((f) => f.following)
      .filter(Boolean);

    res.json({ following: result });

  } catch (error) {
    console.error("❌ Get following error:", error);
    res.status(500).json({ message: "Server error" });
  }
};



// 🔢 Get follower count
export const getFollowersCount = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!isValidObjectId(userId)) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const user = await userModel.findById(userId).select("followersCount");

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({
      followersCount: user.followersCount || 0,
    });

  } catch (error) {
    console.error("❌ Followers count error:", error);
    res.status(500).json({ message: "Server error" });
  }
};



// 🔢 Get following count
export const getFollowingCount = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!isValidObjectId(userId)) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const user = await userModel.findById(userId).select("followingCount");

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({
      followingCount: user.followingCount || 0,
    });

  } catch (error) {
    console.error("❌ Following count error:", error);
    res.status(500).json({ message: "Server error" });
  }
};



// 🔍 Check if current user is following another user
export const checkIfFollowing = async (req, res) => {
  try {
    const currentUserId = req.user.id;
    const { userId: targetUserId } = req.params;

    if (!isValidObjectId(targetUserId)) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const exists = await followModel.findOne({
      follower: currentUserId,
      following: targetUserId,
    });

    res.json({
      isFollowing: !!exists,
    });

  } catch (error) {
    console.error("❌ Check follow error:", error);
    res.status(500).json({ message: "Server error" });
  }
};