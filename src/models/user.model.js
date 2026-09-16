import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
     
    // 🧾 Basic Info
    firstName: {
      type: String,
      required: true,
      trim: true,
    },

    lastName: {
      type: String,
      required: true,
      trim: true,
    },

    username: {
  type: String,
  required: true,
  unique: true,
  lowercase: true,
  trim: true,
  match: [/^[a-z0-9_]+$/, "Username can contain letters, numbers, underscores"]
},

    email: {
  type: String,
  required: true,
  unique: true,
  lowercase: true,
  trim: true,
  match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, "Invalid email"]
},

mobilenumber: {
  type: String,
  required: true,
  
    match: [/^\d{10}$/, "Mobile number must be 10 digits"]
},

password: {
  type: String,
  required: true,
  select: false
},

    // 👤 Role
    role: {
      type: String,
      enum: ["photographer", "studio"],
      default: "photographer",
    },

    // 🖼️ Profile
    profilePic: {
      type: String,
      default: "",
    },

    bio: {
      type: String,
      maxlength: 500,
    },

followersCount: {
  type: Number,
  default: 0,
},

followingCount: {
  type: Number,
  default: 0,
},

    // ❤️ Engagement Stats (aggregated)
    totalLikes: {
      type: Number,
      default: 0,
    },

    totalShares: {
      type: Number,
      default: 0,
    },

    totalComments: {
        type: Number,
        default: 0,
    },

    totalViews: {
        type: Number,
        default: 0,
    },

    totalBookmarks: {
        type: Number,
        default: 0,
    },

    // 🌟 Neon Lens Score
    nlScore: {
      type: Number,
      default: 0,
    },

    lastNotificationsReadAt: {
      type: Date,
      default: null,
    },

    // � Equipment kit saved per user
    equipment: {
      type: Object,
      default: {},
    },

    // �📸 Content Stats
    postsCount: {
      type: Number,
      default: 0,
    },

    // 🔐 Account Status
    isVerified: {
      type: Boolean,
      default: false,
    }
  },
  {
    timestamps: true,
  }
);

userSchema.index({
  username: "text",
  firstName: "text",
  lastName: "text",
});
userSchema.virtual("fullName").get(function () {
  return `${this.firstName} ${this.lastName}`;
});
userSchema.virtual("fullName").get(function () {
  return `${this.firstName} ${this.lastName}`;
});

const userModel = mongoose.model("User", userSchema);

export default userModel;
