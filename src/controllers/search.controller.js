import { searchUsersService } from "../service/search.service.js";

export const searchUsers = async (req, res) => {
  try {
    const result = await searchUsersService(req.query);

    res.json({
      message:
        result.meta.mode === "search"
          ? "User search results"
          : "Trending users",
      ...result,
    });

  } catch (error) {
    console.error("❌ Search error:", error);
    res.status(500).json({
      message: "Server error during search",
    });
  }
};