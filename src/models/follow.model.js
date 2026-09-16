import mongoose from "mongoose";

const followSchema = new mongoose.Schema(
  {
    follower: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    following: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

// 🚫 Prevent duplicate follows
followSchema.index({ follower: 1, following: 1 }, { unique: true });

// ⚡ Fast queries
followSchema.index({ following: 1, createdAt: -1 });
followSchema.index({ follower: 1, createdAt: -1 });

followSchema.pre("save", function () {
  if (this.follower.toString() === this.following.toString()) {
    throw new Error("User cannot follow themselves");
  }
});

followSchema.virtual("followerUser", {
  ref: "User",
  localField: "follower",
  foreignField: "_id",
  justOne: true,
});

followSchema.virtual("followingUser", {
  ref: "User",
  localField: "following",
  foreignField: "_id",
  justOne: true,
});

followSchema.set("toJSON", { virtuals: true });
followSchema.set("toObject", { virtuals: true });

const followModel = mongoose.model("Follow", followSchema);

export default followModel;