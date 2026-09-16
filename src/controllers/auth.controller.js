import crypto from "crypto";
import jwt from "jsonwebtoken";
import userModel from "../models/user.model.js";
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from "../utils/jwt.js";
import { hashPassword , comparePassword } from "../utils/bcrypt.js";
import redisClient from "../config/redis.js";
import { sendOtpEmail } from "../config/email.js";

// 🌟 User Registration
export const registerUser = async (req, res) => {
  try {
    let {
      firstName,
      lastName,
      username,
      email,
      mobilenumber,
      password,
      role,
    } = req.body;

    // 🧼 Normalize input
    firstName = firstName?.trim();
    lastName = lastName?.trim();
    username = username?.trim();
    email = email?.toLowerCase().trim();
    mobilenumber = mobilenumber?.trim();

    // 🧪 Basic validation
    if (
      !firstName ||
      !lastName ||
      !username ||
      !email ||
      !mobilenumber ||
      !password ||
      !role
    ) {
      return res.status(400).json({
        message: "All fields are required",
      });
    }

    // 🔍 Check if user already exists
    const existingUser = await userModel.findOne({
      $or: [{ email }, { username }],
    });

    if (existingUser) {
      const fields = {
        email: "Email already registered",
        username: "Username already taken",
      };

      for (const key in fields) {
        if (existingUser[key] === req.body[key]) {
          return res.status(400).json({
            field: key,
            message: fields[key],
          });
        }
      }
    }

    // 🔐 Hash password
    const hashedPassword = await hashPassword(password);

    // 👤 Create user
    const newUser = await userModel.create({
      firstName,
      lastName,
      username,
      email,
      mobilenumber,
      password: hashedPassword,
      role,
    });

    // 🎯 Payload
    const payload = {
      id: newUser._id,
      role: newUser.role,
    };

    // 🔑 Generate tokens
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);
    
    // 🧠 Store refresh token in Redis (30 days)
    await redisClient.set(
      `refresh:${newUser._id}`,
      refreshToken,
      {
        EX: 30 * 24 * 60 * 60, // 30 days
      }
    );

    // 🔐 Send ONLY access token as httpOnly cookie (1 year)
    res.cookie('accessToken', accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 1 year
    });

    // Send success with user data
    res.status(201).json({
      message: "User registered successfully",
      user: {
        id: newUser._id,
        username: newUser.username,
        email: newUser.email,
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        role: newUser.role,
      }
    });

  } catch (error) {
    console.error("❌ Registration error:", error);
    res.status(500).json({
      message: "Server error during registration",
    });
  }
};

// 🌟 Login User
export const loginUser = async (req, res) => {
  try {
    let { identifier, password } = req.body;

    console.log("🔐 Login attempt - Received:", { identifier, passwordLength: password?.length });

    if (!identifier || !password) {
      console.log("❌ Missing fields");
      return res.status(400).json({
        message: "Identifier and password are required",
      });
    }

    // 🧼 Normalize
    identifier = identifier.trim().toLowerCase();
    console.log("🧼 Normalized identifier:", identifier);

    // 🔍 Find user by email OR username OR mobile
    const user = await userModel
      .findOne({
        $or: [
          { email: identifier },
          { username: identifier },
          { mobilenumber: identifier },
        ],
      })
      .select("+password");

    console.log("👤 User found:", user ? `${user.username} (${user.email})` : "NOT FOUND");

    if (!user) {
      console.log("❌ No user found with identifier:", identifier);
      return res.status(401).json({
        message: "Invalid credentials",
      });
    }

    // 🔐 Compare password
    const isMatch = await comparePassword(password, user.password);

    console.log("🔑 Password match result:", isMatch);

    if (!isMatch) {
      console.log("❌ Password does not match for user:", user.email);
      return res.status(401).json({
        message: "Invalid credentials",
      });
    }

    // 🎯 Payload
    const payload = {
      id: user._id,
      role: user.role,
    };

    // 🔑 Generate tokens
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    // 🧠 Store refresh token in Redis (30 days)
    await redisClient.set(`refresh:${user._id}`, refreshToken, {
      EX: 30 * 24 * 60 * 60, // 30 days
    });

    // 🔐 Send ONLY access token as httpOnly cookie (7 days)
    res.cookie('accessToken', accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    // Send success with user data
    res.json({
      message: "Login successful",
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      }
    });

  } catch (error) {
    console.error("❌ Login error:", error);
    res.status(500).json({
      message: "Server error during login",
    });
  }
};

// 🌟 User Logout
export const logoutUser = async (req, res) => {
  try {
    // Try to get user ID from token if available
    const userId = req.user?.id;

    // Remove from Redis if user ID is available
    if (userId) {
      await redisClient.del(`refresh:${userId}`);
    }

    // Clear access token cookie (must match the original cookie settings)
    res.clearCookie('accessToken', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    });

    res.json({
      message: "Logout successful",
    });

  } catch (error) {
    console.error("❌ Logout error:", error);
    res.status(500).json({
      message: "Server error during logout",
    });
  }
};

// 🌟 Refresh Access Token
export const refreshAccessToken = async (req, res) => {
  try {
    // Get access token from cookie to extract userId
    const accessToken = req.cookies.accessToken;

    if (!accessToken) {
      return res.status(401).json({
        message: "Access token required",
      });
    }

    // 🔓 Decode access token (without verification) to get userId, even if expired
    const decoded = jwt.decode(accessToken);
    const userId = decoded.id;
    const role = decoded.role;

    // 🧠 Get refresh token from Redis
    const refreshToken = await redisClient.get(`refresh:${userId}`);

    if (!refreshToken) {
      return res.status(401).json({
        message: "Invalid refresh token",
      });
    }

    // 🔍 Verify refresh token validity
    try {
      verifyRefreshToken(refreshToken);
    } catch (error) {
      return res.status(401).json({
        message: "Refresh token expired or invalid",
      });
    }

    // 🎯 Generate new access token
    const newAccessToken = generateAccessToken({
      id: userId,
      role: role,
    });

    // 🔐 Send new access token as httpOnly cookie (7 days)
    res.cookie('accessToken', newAccessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    res.json({
      message: "Token refreshed",
      success: true
    });

  } catch (error) {
    console.error("❌ Refresh error:", error.message);

    return res.status(401).json({
      message: error.message || "Invalid refresh token",
    });
  }
};

// 🌟 Issue a switch token for the current logged-in account
export const issueSwitchToken = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        message: "Unauthorized",
      });
    }

    const switchToken = crypto.randomBytes(32).toString("hex");

    await redisClient.set(
      `switch:${switchToken}`,
      userId.toString(),
      {
        EX: 30 * 24 * 60 * 60, // 30 days
      }
    );

    res.json({
      message: "Switch token issued",
      switchToken,
    });
  } catch (error) {
    console.error("❌ Issue switch token error:", error);
    res.status(500).json({
      message: "Failed to issue switch token",
    });
  }
};

// 🌟 Switch account using a valid switch token
export const switchAccount = async (req, res) => {
  try {
    const { switchToken } = req.body;

    const userId = await redisClient.get(`switch:${switchToken}`);

    if (!userId) {
      return res.status(401).json({
        message: "Invalid or expired switch token",
      });
    }

    const user = await userModel.findById(userId);

    if (!user) {
      return res.status(404).json({
        message: "Account not found",
      });
    }

    const payload = {
      id: user._id,
      role: user.role,
    };

    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    await redisClient.set(`refresh:${user._id}`, refreshToken, {
      EX: 30 * 24 * 60 * 60,
    });

    res.cookie('accessToken', accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      message: "Switched account successfully",
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("❌ Switch account error:", error);
    res.status(500).json({
      message: "Failed to switch account",
    });
  }
};

// 🌟 OTP for Gmail Confirmation
export const otpForGmailConfirmation = async (req, res) => {
  try {
    const { email } = req.body;
    // 🧪 Basic validation
    if (!email) {
      return res.status(400).json({
        message: "Email is required",
      });
    }

    // 🔍 Check if email already exists
    const existingUser = await userModel.findOne({ email });

    if (existingUser) {
      return res.status(400).json({
        message: "Email already registered",
      });
    }

    // 🔐 Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // 🧠 Store OTP in Redis with 5 min expiry
    await redisClient.set(`otp:${email}`, otp, {
      EX: 5 * 60,
    });

    // 📧 Send OTP via email 
    try {
      await sendOtpEmail(email, otp);
    } catch (emailError) {
      // OTP should not remain valid if mail was not sent
      await redisClient.del(`otp:${email}`);

      console.error("❌ OTP email send failed:", emailError.message || emailError);
      return res.status(500).json({
        message: "Failed to send OTP email. Please try again.",
      });
    }

    res.json({
      message: "OTP sent to email",
    });
  } catch (error) {
    console.error("❌ OTP error:", error);
    res.status(500).json({
      message: "Server error during OTP generation",
    });
  }
};

// 🌟 Verify OTP for Gmail Confirmation
export const verifyOtpForGmailConfirmation = async (req, res) => {
  try {
    const { email, otp } = req.body;
    // 🧪 Basic validation
    if (!email || !otp) {
      return res.status(400).json({
        message: "Email and OTP are required",
      });
    }
    // 🔍 Get OTP from Redis
    const storedOtp = await redisClient.get(`otp:${email}`);
    if (!storedOtp || storedOtp !== otp) {
      return res.status(400).json({
        message: "Invalid or expired OTP",
      });
    }
    // 🧠 OTP is valid, delete from Redis
    await redisClient.del(`otp:${email}`);

    res.json({
      message: "OTP verified successfully",
    });
  } catch (error) {
    console.error("❌ OTP verification error:", error);
    res.status(500).json({
      message: "Server error during OTP verification",
    });
  }
};

// 🌟 Check Username Availability
export const checkUsernameAvailability = async (req, res) => {
  try {
    const { username } = req.body;
    if (!username) {
      return res.status(400).json({
        message: "Username is required",
      });
    }

    const existingUser = await userModel.findOne({ username: username.trim() });

    if (existingUser) {
      return res.status(400).json({
        message: "Username already taken",
      });
    }

    res.json({
      message: "Username is available",
    });
  } catch (error) {
    console.error("❌ Username check error:", error);
    res.status(500).json({
      message: "Server error during username availability check",
    });
  }
};


