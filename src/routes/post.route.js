import express from "express";
import multer from "multer";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { createPostSchema, updatePostSchema, commentSchema, sharePostSchema } from "../validators/post.validator.js";
import {
  createPost,
  getAllPosts,
  getTrendingTopics,
  getUserPosts,
  getSavedPosts,
  getPostById,
  updatePost,
  deletePost,
  likePost,
  recordPostView,
  toggleSavePost,
  addComment,
  deleteComment,
  searchPosts,
  sharePost,
} from "../controllers/post.controller.js";

const route = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// 📸 Posts routes
route.post("/", authMiddleware, upload.single("image"), validateRequest(createPostSchema), createPost); // Create post with image upload
route.get("/", authMiddleware , getAllPosts); 
route.get("/user/:userId", authMiddleware, getUserPosts); // Get user's posts
route.get("/saved", authMiddleware, getSavedPosts); // Get saved posts
route.get("/search", authMiddleware, searchPosts); // Search posts
route.get("/trending", authMiddleware, getTrendingTopics); // Trending post topics
route.get("/:postId", authMiddleware, getPostById); // Get single post

route.put("/:postId", authMiddleware, validateRequest(updatePostSchema), updatePost); // Update post
route.delete("/:postId", authMiddleware, deletePost); // Delete post

// ❤️ Like/Unlike
route.post("/:postId/like", authMiddleware, likePost);

// Views
route.post("/:postId/view", authMiddleware, recordPostView);

// 🔖 Save/Unsave
route.post("/:postId/save", authMiddleware, toggleSavePost);

// 💬 Comments
route.post("/:postId/share", authMiddleware, validateRequest(sharePostSchema), sharePost); // Share post
route.post("/:postId/comment", authMiddleware, validateRequest(commentSchema), addComment); // Add comment
route.delete("/:postId/comment/:commentId", authMiddleware, deleteComment); // Delete comment

export default route;
