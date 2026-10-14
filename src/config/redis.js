import { createClient } from "redis";
import dotenv from "dotenv";

dotenv.config();

const client = createClient({
  username: process.env.REDIS_USERNAME || "default",
  password: process.env.REDIS_PASSWORD,
  socket: {
    host: process.env.REDIS_HOST_LINK || "127.0.0.1",
    port: process.env.REDIS_PORT || 17680 ,
    reconnectStrategy: (retries) => {
      if (retries > 5) {
        console.error("❌ Redis reconnect failed");
        return new Error("Retry attempts exhausted");
      }
      return Math.min(retries * 100, 3000);
    }
  }
});

// 🔌 Events
client.on("connect", () => {
  console.log("🔄 Connecting to Redis...");
});

client.on("ready", () => {
  console.log("✅ Redis Connected");
});

client.on("error", (err) => {
  console.error("❌ Redis Error:", err.message);
});

client.on("end", () => {
  console.log("🔌 Redis connection closed");
});

export const connectRedis = async () => {
  try {
    await client.connect();
  } catch (err) {
    console.error("❌ Redis connection failed (server continues):", err.message);
  }
};

export default client;