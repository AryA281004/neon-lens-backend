import mongoose from "mongoose";
import userModel from "../models/user.model.js";
import postModel from "../models/post.model.js";

const USER_PRIVATE_EXCLUDE = "-password -followersCount -followingCount -__v";
const USER_PUBLIC_EXCLUDE = "-email -mobilenumber -password -followersCount -followingCount -__v";

const normalizeUsername = (value = "") =>
	String(value).trim().replace(/^@+/, "").toLowerCase();

const sanitizeUser = (doc) => {
	if (!doc) return null;

	const user = doc.toObject ? doc.toObject() : doc;
	user.id = String(user._id);
	delete user._id;

	return user;
};

// 👤 Get current logged-in user details (except followers/following count)
export const getMyUserDetails = async (req, res) => {
	try {
		const userId = req.user?.id;

		if (!userId) {
			return res.status(401).json({
				message: "Unauthorized",
			});
		}

		const user = await userModel.findById(userId).select(USER_PRIVATE_EXCLUDE);

		if (!user) {
			return res.status(404).json({
				message: "User not found",
			});
		}

		return res.json({
			message: "User details fetched successfully",
			user: sanitizeUser(user),
		});
	} catch (error) {
		console.error("❌ Get my user details error:", error);
		return res.status(500).json({
			message: "Server error fetching user details",
		});
	}
};

// ✏️ Update current logged-in user profile
export const updateMyUserDetails = async (req, res) => {
	try {
		const userId = req.user?.id;

		if (!userId) {
			return res.status(401).json({
				message: "Unauthorized",
			});
		}

		const {
			firstName,
			lastName,
			mobilenumber,
			bio,
			profilePic,
		} = req.body || {};

		const updateFields = {};

		if (typeof firstName === "string") {
			updateFields.firstName = firstName.trim();
		}

		if (typeof lastName === "string") {
			updateFields.lastName = lastName.trim();
		}

		if (typeof mobilenumber === "string") {
			updateFields.mobilenumber = mobilenumber.trim();
		}

		if (typeof bio === "string") {
			updateFields.bio = bio.trim();
		}

		if (typeof profilePic === "string") {
			updateFields.profilePic = profilePic.trim();
		}

		if (Object.keys(updateFields).length === 0) {
			return res.status(400).json({
				message: "No valid fields provided for update",
			});
		}

		const user = await userModel
			.findByIdAndUpdate(
				userId,
				{ $set: updateFields },
				{ new: true, runValidators: true },
			)
			.select(USER_PRIVATE_EXCLUDE);

		if (!user) {
			return res.status(404).json({
				message: "User not found",
			});
		}

		return res.json({
			message: "Profile updated successfully",
			user: sanitizeUser(user),
		});
	} catch (error) {
		console.error("❌ Update my user details error:", error);

		if (error?.code === 11000) {
			const duplicateField = Object.keys(error?.keyPattern || {})?.[0] || "field";
			return res.status(400).json({
				field: duplicateField,
				message: `${duplicateField} already in use`,
			});
		}

		return res.status(500).json({
			message: "Server error updating user details",
		});
	}
};

// 🔎 Get user details by ID (except followers/following count)
export const getUserDetailsById = async (req, res) => {
	try {
		const { userId } = req.params;

		if (!mongoose.Types.ObjectId.isValid(userId)) {
			return res.status(400).json({
				message: "Invalid user id",
			});
		}

		const user = await userModel.findById(userId).select(USER_PUBLIC_EXCLUDE);

		if (!user) {
			return res.status(404).json({
				message: "User not found",
			});
		}

		return res.json({
			message: "User details fetched successfully",
			user: sanitizeUser(user),
		});
	} catch (error) {
		console.error("❌ Get user by id error:", error);
		return res.status(500).json({
			message: "Server error fetching user details",
		});
	}
};

// 🔎 Get user details by username (except followers/following count)
export const getUserDetailsByUsername = async (req, res) => {
	try {
		const normalizedUsername = normalizeUsername(req.params?.username);

		if (!normalizedUsername) {
			return res.status(400).json({
				message: "Username is required",
			});
		}

		const user = await userModel
			.findOne({ username: normalizedUsername })
			.select(USER_PUBLIC_EXCLUDE);

		if (!user) {
			return res.status(404).json({
				message: "User not found",
			});
		}

		return res.json({
			message: "User details fetched successfully",
			user: sanitizeUser(user),
		});
	} catch (error) {
		console.error("❌ Get user by username error:", error);
		return res.status(500).json({
			message: "Server error fetching user details",
		});
	}
};

// Get user posts & post count (for profile page stats)
export const getUserPostsCount = async (req, res) => {
	try {
		const { userId } = req.params;

		if (!mongoose.Types.ObjectId.isValid(userId)) {
			return res.status(400).json({
				message: "Invalid user id",
			});
		}

		const postsCount = await postModel.countDocuments({ author: userId });

		return res.json({
			message: "User posts count fetched successfully",
			postsCount,
		});
	} catch (error) {
		console.error("❌ Get user posts count error:", error);
		return res.status(500).json({
			message: "Server error fetching user posts count",
		});
	}
};


