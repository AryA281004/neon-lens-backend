import mongoose from "mongoose";

const postSchema = new mongoose.Schema({
  // 👤 Creator
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },

  // 📸 Media
  image: {
    type: String,
    required: true, // Cloud URL (Cloudinary, AWS S3, etc.)
  },

  caption: {
    type: String,
    maxlength: 2000,
    trim: true,
  },

  // 🏷️ Tags & Category
  category: {
    type: String,
    enum: ["landscape", "portrait", "wildlife", "street", "macro", "architecture", "other"],
    default: "other",
  },

  tags: [
    {
      type: String,
      lowercase: true,
      trim: true,
    },
  ],

  // ❤️ Engagement
  likes: [
    {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
      createdAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],

  savedBy: [
    {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
      createdAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],

  comments: [
    {
      commenterId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
      text: {
        type: String,
        required: true,
        trim: true,
      },
      createdAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],

  shares: [
    {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
      recipients: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      createdAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],

  views: [
    {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
      createdAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],

  // 📍 Location
  location: {
    type: String,
    trim: true,
  },

  // ⏰ Timestamps
  createdAt: {
    type: Date,
    default: Date.now,
  },

  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// 📊 Index for faster queries
postSchema.index({ author: 1, createdAt: -1 });
postSchema.index({ category: 1 });
postSchema.index({ tags: 1 });
postSchema.index({ "likes.userId": 1 });
postSchema.index({ "savedBy.userId": 1 });
postSchema.index({ "shares.userId": 1 });
postSchema.index({ "views.userId": 1 });

const postModel = mongoose.model("Post", postSchema);

export default postModel;
