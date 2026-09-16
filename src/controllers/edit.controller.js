import userModel from "../models/user.model.js";

// 📝 Edit user profile
export const editfirstName = async (req, res) => {
    try {
        const userId = req.user.id;
        const { firstName } = req.body;

        const updatedUser = await userModel.findByIdAndUpdate(
            userId,
            { firstName },
            { new: true, runValidators: true }
        ).select("-password");
        res.json(updatedUser);
    }
    catch (error) {
        res.status(500).json({
            message: "Failed to update first name",
            error: error.message,
        });
    }
}

export const editlastName = async (req, res) => {
    try {
        const userId = req.user.id;
        const { lastName } = req.body;

        const updatedUser = await userModel.findByIdAndUpdate(
            userId,
            { lastName },
            { new: true, runValidators: true }
        ).select("-password");
        res.json(updatedUser);
    }
    catch (error) {
        res.status(500).json({
            message: "Failed to update last name",
            error: error.message,
        });
    }
}

export const editUserName = async (req, res) => {
    try {
        const userId = req.user.id;
        const { username } = req.body;

        const normalizedUsername = String(username || "")
            .trim()
            .replace(/^@+/, "")
            .toLowerCase();

        if (!normalizedUsername) {
            return res.status(400).json({ message: "Username is required" });
        }

        const updatedUser = await userModel.findByIdAndUpdate(
            userId,
            { username: normalizedUsername },
            { new: true, runValidators: true }
        ).select("-password");
        res.json(updatedUser);
    }
    catch (error) {
        res.status(500).json({
            message: "Failed to update username",
            error: error.message,
        });
    }

}

export const editBio = async (req, res) => {
    try {
        const userId = req.user.id;
        const { bio } = req.body;

        const updatedUser = await userModel.findByIdAndUpdate(
            userId,
            { bio },
            { new: true, runValidators: true }
        ).select("-password");
        res.json(updatedUser);
    }
    catch (error) {
        res.status(500).json({
            message: "Failed to update bio",
            error: error.message,
        });
    }
}

export const editEquipment = async (req, res) => {
    try {
        const userId = req.user.id;
        const { equipment } = req.body;

        if (!equipment || typeof equipment !== 'object' || Array.isArray(equipment)) {
            return res.status(400).json({ message: 'Invalid equipment payload' });
        }

        const updatedUser = await userModel.findByIdAndUpdate(
            userId,
            { equipment },
            { new: true, runValidators: true }
        ).select("-password");

        res.json(updatedUser);
    } catch (error) {
        res.status(500).json({
            message: "Failed to update equipment",
            error: error.message,
        });
    }
}

export const editProfilePic = async (userId, profilePic) => {
    const updatedUser = await userModel.findByIdAndUpdate(
        userId,
        { profilePic },
        { new: true, runValidators: true }
    ).select("-password");

    return updatedUser;
}



