import mongoose from "mongoose";

import streamifier from "streamifier";
import cloudinary from "../config/cloudinary.js";
import postModel from "../models/post.model.js";
import followModel from "../models/follow.model.js";
import conversationModel from "../models/conversation.model.js";
import messageModel from "../models/message.model.js";
import userModel from "../models/user.model.js";
import { isMutualFollow } from "../utils/permission.js";
import { getConversationRoom, getPostRoomName, getSocketServer, emitNotificationToUser } from "../socket.js";

const toObjectId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) return null;
  return new mongoose.Types.ObjectId(id);
};

const normalizeId = (id) => id?.toString();

// 📤 CREATE POST

export const createPost = async (req, res) => {
  try {
    const file = req.file;
    let { caption, category, tags, location } = req.body;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        message: "User not authenticated",
      });
    }

    if (!file) {
      return res.status(400).json({
        message: "Image is required",
      });
    }

    // Parse tags if it's a JSON string
    if (typeof tags === 'string') {
      try {
        tags = JSON.parse(tags);
      } catch (e) {
        tags = [];
      }
    }

    // ☁️ Upload to Cloudinary
    const uploadStream = cloudinary.uploader.upload_stream(
      { folder: "neon-lens/posts" },
      async (error, result) => {
        if (error) {
          console.error("❌ Cloudinary Error:", error);
          return res.status(500).json({ message: "Upload failed" });
        }

        try {
          // 💾 Save to DB
          const newPost = await postModel.create({
            author: userId,
            image: result.secure_url,
            caption: caption?.trim() || "",
            category: category || "other",
            tags: tags ? tags.map(tag => tag.trim().toLowerCase()) : [],
            location: location?.trim() || "",
          });

          const populatedPost = await newPost.populate("author", "username profilePic email");

          res.status(201).json({
            message: "Post created successfully",
            post: populatedPost,
          });
        } catch (dbError) {
          console.error("❌ Database error:", dbError);
          res.status(500).json({ message: "Failed to save post" });
        }
      }
    );

    // 🔁 Convert buffer to stream
    streamifier.createReadStream(file.buffer).pipe(uploadStream);

  } catch (error) {
    console.error("❌ Create post error:", error);
    res.status(500).json({
      message: "Server error creating post",
    });
  }
};

// 📖 GET ALL POSTS (Feed - all posts)
export const getAllPosts = async (req, res) => {
  try {
    const { page = 1, limit = 10, category, tag } = req.query;

    const skip = (Math.max(1, page) - 1) * limit;

    const query = {};
    if (category && category !== "all") {
      query.category = category;
    }
    if (tag) {
      query.tags = tag.toLowerCase();
    }

    const posts = await postModel.find(query)
      .populate("author", "username profilePic email")
      .populate("likes", "username profilePic")
      .populate("comments.commenterId", "username profilePic")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await postModel.countDocuments(query);

    res.json({
      message: "Posts retrieved successfully",
      posts,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        totalPosts: total,
      },
    });

  } catch (error) {
    console.error("❌ Get posts error:", error);
    res.status(500).json({
      message: "Server error fetching posts",
    });
  }
};

// � Trending tags and categories
export const getTrendingTopics = async (req, res) => {
  try {
    const tagResults = await postModel.aggregate([
      { $unwind: "$tags" },
      { $group: { _id: "$tags", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 },
      { $project: { _id: 0, tag: "$_id", count: 1 } },
    ]);

    const categoryResults = await postModel.aggregate([
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 6 },
      { $project: { _id: 0, category: "$_id", count: 1 } },
    ]);

    return res.json({
      message: "Trending topics fetched successfully",
      trending: {
        tags: tagResults,
        categories: categoryResults,
      },
    });
  } catch (error) {
    console.error("❌ Get trending topics error:", error);
    res.status(500).json({
      message: "Server error fetching trending topics",
    });
  }
};

// �👤 GET USER POSTS
export const getUserPosts = async (req, res) => {
  try {
    const { userId } = req.params;
    const { page = 1, limit = 10 } = req.query;

    const skip = (Math.max(1, page) - 1) * limit;

    const posts = await postModel.find({ author: userId })
      .populate("author", "username profilePic email")
      .populate("likes", "username profilePic")
      .populate("comments.commenterId", "username profilePic")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await postModel.countDocuments({ author: userId });

    res.json({
      message: "User posts retrieved",
      posts,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        totalPosts: total,
      },
    });

  } catch (error) {
    console.error("❌ Get user posts error:", error);
    res.status(500).json({
      message: "Server error fetching user posts",
    });
  }
};

// 🔖 GET SAVED POSTS
export const getSavedPosts = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        message: "User not authenticated",
      });
    }

    const { page = 1, limit = 12, category, q } = req.query;
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 12, 1), 50);
    const skip = (safePage - 1) * safeLimit;

    const query = {
      "savedBy.userId": userId,
    };

    if (category && category !== "all") {
      query.category = category;
    }

    if (q && typeof q === "string") {
      const trimmedQuery = q.trim();
      if (trimmedQuery) {
        query.$or = [
          { caption: { $regex: trimmedQuery, $options: "i" } },
          { tags: { $in: [trimmedQuery.toLowerCase()] } },
          { location: { $regex: trimmedQuery, $options: "i" } },
        ];
      }
    }

    const basePosts = await postModel
      .find(query)
      .select("_id savedBy createdAt")
      .lean();

    const sortedIds = basePosts
      .map((post) => {
        const savedEntry = Array.isArray(post.savedBy)
          ? post.savedBy.find(
              (entry) => normalizeId(entry?.userId) === normalizeId(userId)
            )
          : null;

        const savedAt = savedEntry?.createdAt || post.createdAt || new Date(0);

        return {
          id: normalizeId(post._id),
          savedAt: new Date(savedAt).getTime(),
        };
      })
      .sort((a, b) => b.savedAt - a.savedAt);

    const totalPosts = sortedIds.length;
    const totalPages = totalPosts === 0 ? 0 : Math.ceil(totalPosts / safeLimit);
    const pageIds = sortedIds
      .slice(skip, skip + safeLimit)
      .map((item) => item.id);

    if (pageIds.length === 0) {
      return res.json({
        message: "Saved posts retrieved",
        posts: [],
        pagination: {
          current: safePage,
          total: totalPages,
          totalPosts,
          hasNextPage: false,
        },
      });
    }

    const posts = await postModel
      .find({ _id: { $in: pageIds } })
      .populate("author", "username profilePic email")
      .populate("likes", "username profilePic")
      .populate("comments.commenterId", "username profilePic");

    const postMap = new Map(
      posts.map((post) => [normalizeId(post._id), post])
    );

    const orderedPosts = pageIds
      .map((id) => postMap.get(id))
      .filter(Boolean);

    res.json({
      message: "Saved posts retrieved",
      posts: orderedPosts,
      pagination: {
        current: safePage,
        total: totalPages,
        totalPosts,
        hasNextPage: safePage < totalPages,
      },
    });
  } catch (error) {
    console.error("Saved posts error:", error);
    res.status(500).json({
      message: "Server error fetching saved posts",
    });
  }
};

// 🔍 GET SINGLE POST
export const getPostById = async (req, res) => {
  try {
    const { postId } = req.params;

    const post = await postModel.findById(postId)
      .populate("author", "username profilePic email")
      .populate("likes", "username profilePic")
      .populate("comments.commenterId", "username profilePic");

    if (!post) {
      return res.status(404).json({
        message: "Post not found",
      });
    }

    res.json({
      message: "Post retrieved successfully",
      post,
    });

  } catch (error) {
    console.error("❌ Get post error:", error);
    res.status(500).json({
      message: "Server error fetching post",
    });
  }
};

// RECORD VIEW
export const recordPostView = async (req, res) => {
  try {
    const { postId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        message: "User not authenticated",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(postId)) {
      return res.status(400).json({ message: "Invalid post ID" });
    }

    const updatedPost = await postModel
      .findByIdAndUpdate(
        postId,
        {
          $push: {
            views: {
              userId,
              createdAt: new Date(),
            },
          },
        },
        { new: true }
      )
      .select("views");

    if (!updatedPost) {
      return res.status(404).json({ message: "Post not found" });
    }

    return res.json({
      message: "View recorded",
      views: Array.isArray(updatedPost.views) ? updatedPost.views.length : 0,
    });
  } catch (error) {
    console.error("View record error:", error);
    return res.status(500).json({ message: "Server error recording view" });
  }
};

// ✏️ UPDATE POST
export const updatePost = async (req, res) => {
  try {
    const { postId } = req.params;
    const { caption, category, tags, location } = req.body;
    const file = req.file;
    const userId = req.user?.id;

    const post = await postModel.findById(postId);

    if (!post) {
      return res.status(404).json({
        message: "Post not found",
      });
    }

    // Check ownership
    if (post.author.toString() !== userId) {
      return res.status(403).json({
        message: "You can only edit your own posts",
      });
    }

    // Update text fields
    if (caption !== undefined) post.caption = caption.trim();
    if (category) post.category = category;
    if (tags) post.tags = tags.map(tag => tag.trim().toLowerCase());
    if (location !== undefined) post.location = location.trim();

    // Handle image update if new file provided
    if (file) {
      // Delete old image from Cloudinary
      if (post.image) {
        try {
          const publicId = post.image.split("/").pop().split(".")[0];
          const folder = "neon-lens/posts";
          await cloudinary.uploader.destroy(`${folder}/${publicId}`);
        } catch (error) {
          console.error("⚠️ Failed to delete old image:", error);
        }
      }

      // Upload new image
      return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          { folder: "neon-lens/posts" },
          async (error, result) => {
            if (error) {
              console.error("❌ Cloudinary Error:", error);
              return res.status(500).json({ message: "Upload failed" });
            }

            try {
              // Update image URL
              post.image = result.secure_url;
              post.updatedAt = Date.now();
              await post.save();

              const updatedPost = await post.populate("author", "username profilePic email");

              res.json({
                message: "Post updated successfully",
                post: updatedPost,
              });
              resolve();
            } catch (error) {
              console.error("❌ Database error:", error);
              reject(error);
            }
          }
        );

        streamifier.createReadStream(file.buffer).pipe(uploadStream);
      });
    }

    // No image update, just save text changes
    post.updatedAt = Date.now();
    await post.save();

    const updatedPost = await post.populate("author", "username profilePic email");

    res.json({
      message: "Post updated successfully",
      post: updatedPost,
    });

  } catch (error) {
    console.error("❌ Update post error:", error);
    res.status(500).json({
      message: "Server error updating post",
    });
  }
};

// 🗑️ DELETE POST
export const deletePost = async (req, res) => {
  try {
    const { postId } = req.params;
    const userId = req.user?.id;

    const post = await postModel.findById(postId);

    if (!post) {
      return res.status(404).json({
        message: "Post not found",
      });
    }

    // Check ownership
    if (post.author.toString() !== userId) {
      return res.status(403).json({
        message: "You can only delete your own posts",
      });
    }

    // Delete image from Cloudinary if exists
    if (post.image) {
      try {
        const publicId = post.image.split("/").pop().split(".")[0];
        const folder = "neon-lens/posts";
        await cloudinary.uploader.destroy(`${folder}/${publicId}`);
      } catch (error) {
        console.error("⚠️ Failed to delete image:", error);
        // Continue with post deletion
      }
    }

    await postModel.findByIdAndDelete(postId);

    res.json({
      message: "Post deleted successfully",
    });

  } catch (error) {
    console.error("❌ Delete post error:", error);
    res.status(500).json({
      message: "Server error deleting post",
    });
  }
};

// ❤️ LIKE POST


export const likePost = async (req, res) => {
  try {
    const { postId } = req.params;
    const userId = req.user?.id;

    if (!mongoose.Types.ObjectId.isValid(postId)) {
      return res.status(400).json({ message: "Invalid post ID" });
    }

    const post = await postModel.findById(postId).select("likes author image caption");

    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    const alreadyLiked = post.likes.some(
      (like) => normalizeId(like.userId) === normalizeId(userId)
    );

    let updatedPost;

    if (alreadyLiked) {
      // 🔴 UNLIKE
      updatedPost = await postModel.findByIdAndUpdate(
        postId,
        {
          $pull: { likes: { userId: userId } },
        },
        {
          returnDocument: "after",
        }
      );
    } else {
      // 🟢 LIKE (prevent duplicates using $addToSet alternative logic)
      updatedPost = await postModel.findByIdAndUpdate(
        postId,
        {
          $push: {
            likes: {
              userId: userId,
              createdAt: new Date(),
            },
          },
        },
        {
          returnDocument: "after",
        }
      );

      if (post.author && String(post.author) !== String(userId)) {
        const actor = await userModel.findById(userId).select("username profilePic firstName lastName").lean();
        if (actor) {
          emitNotificationToUser(post.author, {
            type: "like",
            actor: {
              id: actor._id?.toString(),
              username: actor.username,
              firstName: actor.firstName,
              lastName: actor.lastName,
              profilePic: actor.profilePic,
            },
            target: {
              type: "post",
              id: postId,
              image: post.image || "",
              caption: post.caption || "",
            },
            createdAt: new Date(),
            message: `${actor.username || actor.firstName || "Someone"} liked your post`,
          });
        }
      }
    }

    return res.json({
      message: alreadyLiked ? "Post unliked" : "Post liked",
      liked: !alreadyLiked,
      likes: updatedPost.likes.length,
    });

  } catch (error) {
    console.error("❌ Like error:", error);
    res.status(500).json({ message: "Server error" });
  }
};


// 🔖 SAVE / UNSAVE POST
export const toggleSavePost = async (req, res) => {
  try {
    const { postId } = req.params;
    const userId = req.user?.id;

    const post = await postModel.findById(postId).select("savedBy");

    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    const alreadySaved = post.savedBy.some(
      (entry) => entry.userId.toString() === userId
    );

    let updatedPost;

    if (alreadySaved) {
      updatedPost = await postModel.findByIdAndUpdate(
        postId,
        { $pull: { savedBy: { userId } } },
        { returnDocument: "after" }
      );
    } else {
      updatedPost = await postModel.findByIdAndUpdate(
        postId,
        {
          $push: {
            savedBy: {
              userId,
              createdAt: new Date(),
            },
          },
        },
        { returnDocument: "after" }
      );
    }

    res.json({
      message: alreadySaved ? "Post unsaved" : "Post saved",
      saved: !alreadySaved,
      saves: updatedPost.savedBy.length,
    });

  } catch (error) {
    console.error("❌ Save error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// � SHARE POST
export const sharePost = async (req, res) => {
  try {
    const { postId } = req.params;
    const { recipientIds } = req.body;
    const userId = req.user?.id;

    if (!Array.isArray(recipientIds) || recipientIds.length === 0) {
      return res.status(400).json({ message: "Select at least one recipient" });
    }

    if (!mongoose.Types.ObjectId.isValid(postId)) {
      return res.status(400).json({ message: "Invalid post ID" });
    }

    const sanitizedRecipientIds = [...new Set(recipientIds.filter((id) => mongoose.Types.ObjectId.isValid(id)))];

    if (sanitizedRecipientIds.length === 0) {
      return res.status(400).json({ message: "No valid recipients provided" });
    }

    const allowedConnections = await followModel.find({
      $or: [
        { follower: userId, following: { $in: sanitizedRecipientIds } },
        { follower: { $in: sanitizedRecipientIds }, following: userId },
      ],
    }).lean();

    const allowedRecipientSet = new Set();
    allowedConnections.forEach((connection) => {
      if (String(connection.follower) === String(userId)) {
        allowedRecipientSet.add(String(connection.following));
      }
      if (String(connection.following) === String(userId)) {
        allowedRecipientSet.add(String(connection.follower));
      }
    });

    const validRecipientIds = sanitizedRecipientIds.filter((id) => allowedRecipientSet.has(id));

    if (validRecipientIds.length === 0) {
      return res.status(400).json({ message: "Recipients must be your follower or following user" });
    }

    const post = await postModel.findById(postId).select("shares");
    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    const existingShare = post.shares.find(
      (share) => normalizeId(share.userId) === normalizeId(userId)
    );

    if (existingShare) {
      const existingRecipients = Array.isArray(existingShare.recipients)
        ? existingShare.recipients.map(normalizeId)
        : [];

      const mergedRecipients = Array.from(new Set([...existingRecipients, ...validRecipientIds]));
      existingShare.recipients = mergedRecipients.map((id) => toObjectId(id));
      existingShare.createdAt = new Date();
    } else {
      post.shares.push({
        userId,
        recipients: validRecipientIds.map((id) => toObjectId(id)),
        createdAt: new Date(),
      });
    }

    await post.save();

    // 🔥 deliver into chats (DM)
    // This creates/gets a conversation with each recipient and inserts a "post" message.
    // If the recipient already has a pending request initiated by them, we skip (same rule as sendMessage).
    const io = getSocketServer();
    const senderId = String(userId);

    for (const recipientId of validRecipientIds) {
      const targetId = String(recipientId);
      if (!targetId || targetId === senderId) continue;

      const participants = [senderId, targetId].sort();

      let convo = await conversationModel.findOne({
        participants: { $all: participants, $size: 2 },
      });

      if (!convo) {
        const isMutual = await isMutualFollow(senderId, targetId);

        try {
          convo = await conversationModel.create({
            participants,
            status: isMutual ? "active" : "pending",
            initiatedBy: senderId,
            unreadCount: {
              [senderId]: 0,
              [targetId]: 0,
            },
          });
        } catch (createError) {
          // possible race condition due to unique index
          if (createError?.code === 11000) {
            convo = await conversationModel.findOne({
              participants: { $all: participants, $size: 2 },
            });
          } else {
            throw createError;
          }
        }
      }

      if (!convo) continue;

      // 🔥 enforce request-system rule (match sendMessage/socket behavior)
      if (convo.status === "pending" && String(convo.initiatedBy) !== senderId) {
        continue;
      }

      const message = await messageModel.create({
        conversation: convo._id,
        sender: senderId,
        type: "post",
        sharedPost: postId,
        text: "Shared a post",
        deliveredTo: [senderId],
        seenBy: [senderId],
      });

      // 🔥 update conversation metadata + unread count
      const updatedUnread = new Map(convo.unreadCount);

      convo.participants.forEach((p) => {
        const pid = p.toString();
        if (pid !== senderId) {
          updatedUnread.set(pid, (updatedUnread.get(pid) || 0) + 1);
        }
      });

      convo.unreadCount = updatedUnread;
      convo.lastMessage = message.text;
      convo.lastMessageSender = senderId;
      convo.lastMessageAt = new Date();
      await convo.save();

      // 🔥 real-time emit (only for clients currently in that conversation room)
      if (io) {
        const populatedMessage = await message.populate([
          { path: "sender", select: "username profilePic" },
          {
            path: "sharedPost",
            select: "image caption author",
            populate: { path: "author", select: "username profilePic" },
          },
        ]);

        io.to(getConversationRoom(convo._id)).emit("message:receive", populatedMessage);
      }
    }

    res.json({
      message: "Post shared successfully",
      shares: Array.isArray(post.shares) ? post.shares.length : 0,
    });
  } catch (error) {
    console.error("❌ Share post error:", error);
    res.status(500).json({ message: "Server error sharing post" });
  }
};

// �💬 ADD COMMENT
export const addComment = async (req, res) => {
  try {
    const { postId } = req.params;
    const { text } = req.body;
    const userId = req.user?.id;

    if (!text || !text.trim()) {
      return res.status(400).json({
        message: "Comment text required",
      });
    }

    const post = await postModel.findById(postId);

    if (!post) {
      return res.status(404).json({
        message: "Post not found",
      });
    }

    const comment = {
      commenterId: userId,
      text: text.trim(),
      createdAt: Date.now(),
    };

    post.comments.push(comment);
    await post.save();

    const updatedPost = await post.populate("comments.commenterId", "username profilePic");
    const createdComment = updatedPost.comments[updatedPost.comments.length - 1];

    const io = getSocketServer();
    if (io) {
      io.to(getPostRoomName(postId)).emit("comment:created", {
        postId,
        comment: createdComment,
      });
    }

    if (post.author && String(post.author) !== String(userId)) {
      emitNotificationToUser(post.author, {
        type: "comment",
        actor: {
          id: createdComment.commenterId?._id?.toString(),
          username: createdComment.commenterId?.username,
          firstName: createdComment.commenterId?.firstName,
          lastName: createdComment.commenterId?.lastName,
          profilePic: createdComment.commenterId?.profilePic,
        },
        target: {
          type: "post",
          id: postId,
          image: post.image || "",
          caption: post.caption || "",
        },
        createdAt: createdComment.createdAt || new Date(),
        metadata: {
          text: createdComment.text || "",
        },
        message: `${createdComment.commenterId?.username || "Someone"} commented on your post`,
      });
    }

    res.json({
      message: "Comment added successfully",
      comment: createdComment,
    });

  } catch (error) {
    console.error("❌ Add comment error:", error);
    res.status(500).json({
      message: "Server error adding comment",
    });
  }
};

// 🗑️ DELETE COMMENT
export const deleteComment = async (req, res) => {
  try {
    const { postId, commentId } = req.params;
    const userId = req.user?.id;

    const post = await postModel.findById(postId);

    if (!post) {
      return res.status(404).json({
        message: "Post not found",
      });
    }

    const comment = post.comments.id(commentId);

    if (!comment) {
      return res.status(404).json({
        message: "Comment not found",
      });
    }

    // Check ownership
    if (comment.commenterId.toString() !== userId) {
      return res.status(403).json({
        message: "You can only delete your own comments",
      });
    }

    post.comments.id(commentId).deleteOne();
    await post.save();

    res.json({
      message: "Comment deleted successfully",
    });

  } catch (error) {
    console.error("❌ Delete comment error:", error);
    res.status(500).json({
      message: "Server error deleting comment",
    });
  }
};

// 🔍 SEARCH POSTS
export const searchPosts = async (req, res) => {
  try {
    const { q, category } = req.query;
    const { page = 1, limit = 10 } = req.query;

    if (!q) {
      return res.status(400).json({
        message: "Search query required",
      });
    }

    const skip = (Math.max(1, page) - 1) * limit;

    let query = {
      $or: [
        { caption: { $regex: q, $options: "i" } },
        { tags: { $in: [q.toLowerCase()] } },
        { location: { $regex: q, $options: "i" } },
      ],
    };

    if (category && category !== "all") {
      query.category = category;
    }

    const posts = await postModel.find(query)
      .populate("author", "username profilePic email")
      .populate("likes", "username profilePic")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await postModel.countDocuments(query);

    res.json({
      message: "Search results",
      posts,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        totalPosts: total,
      },
    });

  } catch (error) {
    console.error("❌ Search error:", error);
    res.status(500).json({
      message: "Server error searching posts",
    });
  }
};
