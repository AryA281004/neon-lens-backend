import dotenv from "@dotenvx/dotenvx";
dotenv.config();
import express from "express";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import cors from "cors";

import mongoose from "mongoose";
import redisClient from "./config/redis.js";

//Routes Imports
import authRoutes from "./routes/auth.route.js";
import postRoutes from "./routes/post.route.js";
import searchRoutes from "./routes/search.route.js";
import userRoutes from "./routes/user.route.js";
import followRoutes from "./routes/follow.route.js";
import dashboardRoutes from "./routes/dashboard.route.js";
import conversationRoutes from "./routes/conversation.route.js";
import messageRoutes from "./routes/message.route.js";
import editRoutes from "./routes/edit.route.js";
import contactRoutes from "./routes/contact.route.js";
import activityRoutes from "./routes/activity.route.js";
import notificationRoutes from "./routes/notification.route.js";
import projectRoutes from "./routes/project.route.js";
import { metricsMiddleware } from "./middleware/metrics.middleware.js";
import { register } from "./config/metrics.js";


const app = express();


// 📦 Middlewares
app.use(express.json());
app.use(cookieParser()); // 🔒 Parse cookies for httpOnly refresh token
app.use(morgan("dev"));
app.use(cors({
  origin: process.env.FRONTEND_URL, // Adjust this to your frontend URL
  credentials: true, // Allow cookies to be sent
}));

// 🔍 Debug middleware - log response bodies for 4xx/5xx errors
app.use((req, res, next) => {
  const originalJson = res.json;
  res.json = function(data) {
    if (res.statusCode >= 400) {
      console.log(`📌 ${res.statusCode} Response for ${req.method} ${req.path}:`, JSON.stringify(data));
    }
    return originalJson.call(this, data);
  };
  next();
});

app.use(metricsMiddleware);

// 🧪 Health check
app.get("/", (req, res) => {
  res.send("Neon Lens API running....");
});

const HEALTH_CHECK_TIMEOUT_MS = 2000;

const checkDependency = async (check) => {
  const startTime = Date.now();
  let timeout;

  try {
    await Promise.race([
      check(),
      new Promise((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("Health check timed out")),
          HEALTH_CHECK_TIMEOUT_MS
        );
      }),
    ]);

    return {
      status: "up",
      latencyMs: Date.now() - startTime,
    };
  } catch {
    return {
      status: "down",
      latencyMs: Date.now() - startTime,
    };
  } finally {
    clearTimeout(timeout);
  }
};

// Dependency-aware health check
app.get("/health", async (req, res) => {
  const [mongodb, redis] = await Promise.all([
    checkDependency(async () => {
      if (
        mongoose.connection.readyState !== 1 ||
        !mongoose.connection.db
      ) {
        throw new Error("MongoDB is not connected");
      }

      await mongoose.connection.db.admin().ping();
    }),

    checkDependency(async () => {
      if (!redisClient.isReady) {
        throw new Error("Redis is not ready");
      }

      const response = await redisClient.ping();

      if (response !== "PONG") {
        throw new Error("Redis ping failed");
      }
    }),
  ]);

  const healthy =
    mongodb.status === "up" &&
    redis.status === "up";

  return res.status(healthy ? 200 : 503).json({
    status: healthy ? "healthy" : "unhealthy",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    checks: {
      mongodb,
      redis,
    },
  });
});

app.get("/metrics", async (req, res) => {
  try {
    res.set("Content-Type", register.contentType);
    res.end(await register.metrics());
  } catch (error) {
    console.error("❌ Metrics collection failed:", error.message);
    res.status(500).end();
  }
});

// 🔗 Routes
app.use("/api/auth", authRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/users", userRoutes);
app.use("/api/follow", followRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/settings", editRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/activity", activityRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/projects", projectRoutes);




// ❌ Not found handler (optional but good)
app.use((req, res) => {
  res.status(404).json({ message: "Route not found..." });
});

// ⚠️ Error handler (MUST BE LAST)
app.use((err, req, res, next) => {
  console.error("❌ Error:", err.message);
  res.status(err.status || 500).json({
    message: err.message || "Internal server error..",
  });
});


export default app;
