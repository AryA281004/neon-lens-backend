import { verifyAccessToken } from "../utils/jwt.js";

export const authMiddleware = (req, res, next) => {
  try {
    // 🔐 Get access token from httpOnly cookie
    const accessToken = req.cookies.accessToken;

    if (!accessToken) {
      return res.status(401).json({
        message: "No token provided",
      });
    }

    // ✅ Verify token
    const decoded = verifyAccessToken(accessToken);

    // ✅ Attach user to request
    req.user = {
      id: decoded.id,
      role: decoded.role,
    };

    next();

  } catch (error) {
    return res.status(401).json({
      message: error.message || "Unauthorized",
    });
  }
};