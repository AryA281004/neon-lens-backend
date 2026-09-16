import app from "./src/app.js";
import connectDB from "./src/config/db.js";
import { connectRedis } from "./src/config/redis.js";
import dns from "dns";
import { createServer } from "node:http";
import { initSocketServer } from "./src/socket.js";

dns.setServers(["1.1.1.1", "8.8.8.8"]);

const PORT = process.env.PORT || 3000;

const startServer = async () => {
  try {
    // ✅ Connect DB first
    await connectDB();

  

    // ✅ Connect Redis
    await connectRedis();

    // ✅ Start HTTP + Socket server
    const httpServer = createServer(app);
    initSocketServer(httpServer);

    httpServer.listen(PORT, () => {
      console.log(`✅ Server running on port ${PORT}`);
    });
    
  } catch (error) {
    console.error("❌ Server startup failed:", error.message);
    process.exit(1); // stop app if critical failure
  }
};

startServer();