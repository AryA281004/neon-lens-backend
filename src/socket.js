import { Server } from "socket.io";
import { verifyAccessToken } from "./utils/jwt.js";

import conversationModel from "./models/conversation.model.js";
import messageModel from "./models/message.model.js";

let ioInstance = null;

// 🔹 existing
export const getPostRoomName = (postId) => `post:${String(postId)}`;

// 🔹 NEW
export const getConversationRoom = (id) => `conversation:${String(id)}`;
export const getUserRoomName = (userId) => `user:${String(userId)}`;

export const emitNotificationToUser = (userId, payload) => {
  if (!ioInstance || !userId) return;
  ioInstance.to(getUserRoomName(userId)).emit("notification:new", payload);
};

// 🔥 allow multiple sockets per user (tabs/devices)
const onlineUsers = new Map(); // userId -> Set(socketIds)


// =========================
// 🟢 PRESENCE HELPERS
// =========================
const emitUserOnline = (userId) => {
  ioInstance.emit("user:online", { userId });
};

const emitUserOffline = (userId) => {
  ioInstance.emit("user:offline", { userId });
};


export const initSocketServer = (httpServer) => {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: "http://localhost:5173",
      credentials: true,
    },
  });

  // 🔐 AUTH
  ioInstance.use((socket, next) => {
    try {
      const cookies = socket.handshake.headers.cookie || "";

      const token = cookies
        .split(";")
        .map((c) => c.trim())
        .find((c) => c.startsWith("accessToken="))
        ?.split("=")[1];

      if (!token) return next(new Error("Unauthorized"));

      const decoded = verifyAccessToken(token);
      socket.userId = decoded.id;

      next();
    } catch (err) {
      next(new Error("Unauthorized"));
    }
  });

  ioInstance.on("connection", (socket) => {
    const userId = socket.userId;

    // 🔥 track multiple sockets
    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    onlineUsers.get(userId).add(socket.id);
    socket.join(getUserRoomName(userId));

    console.log("User connected:", userId);

    // =========================
    // 🟢 PRESENCE INIT
    // =========================
    socket.emit("presence:init", {
      onlineUsers: Array.from(onlineUsers.keys()),
    });

    // 🔥 notify others this user is online
    emitUserOnline(userId);


    // =========================
    // 🔵 POST ROOMS (existing)
    // =========================
    socket.on("join-post", (postId) => {
      if (!postId) return;
      socket.join(getPostRoomName(postId));
    });

    socket.on("leave-post", (postId) => {
      if (!postId) return;
      socket.leave(getPostRoomName(postId));
    });

    // =========================
    // 🔴 CONVERSATION ROOMS
    // =========================
    socket.on("join-conversation", (conversationId) => {
      if (!conversationId) return;
      socket.join(getConversationRoom(conversationId));
    });

    socket.on("leave-conversation", (conversationId) => {
      if (!conversationId) return;
      socket.leave(getConversationRoom(conversationId));
    });

    // =========================
    // 🔥 SEND MESSAGE
    // =========================
    socket.on("message:send", async ({ conversationId, text }) => {
      try {
        const sender = socket.userId;

        if (!text || !conversationId) return;

        const convo = await conversationModel.findById(conversationId);
        if (!convo) return;

        // 🔴 SECURITY: must be participant
        const isParticipant = convo.participants.some(
          (p) => p.toString() === sender
        );
        if (!isParticipant) return;

        // 🔥 REQUEST SYSTEM RULE
        if (convo.status === "pending") {
          if (sender !== convo.initiatedBy.toString()) {
            socket.emit("error", {
              message: "Wait for user to accept request",
            });
            return;
          }
        }

        // 🔥 CREATE MESSAGE
        const message = await messageModel.create({
          conversation: conversationId,
          sender,
          text,
          deliveredTo: [sender],
          seenBy: [sender],
        });

        // 🔥 UPDATE CONVERSATION
        const updatedUnread = new Map(convo.unreadCount);

        convo.participants.forEach((p) => {
          const pid = p.toString();
          if (pid !== sender) {
            updatedUnread.set(pid, (updatedUnread.get(pid) || 0) + 1);
          }
        });

        convo.unreadCount = updatedUnread;
        convo.lastMessage = text;
        convo.lastMessageSender = sender;
        convo.lastMessageAt = new Date();

        await convo.save();

        // 🔥 EMIT MESSAGE
        ioInstance
          .to(getConversationRoom(conversationId))
          .emit("message:receive", message);

      } catch (err) {
        console.error("Socket message error:", err);
      }
    });

    // =========================
    // 🔵 DELIVERY
    // =========================
    socket.on("message:delivered", async ({ messageId }) => {
      try {
        const userId = socket.userId;

        const msg = await messageModel.findByIdAndUpdate(
          messageId,
          { $addToSet: { deliveredTo: userId } },
          { new: true }
        );

        if (!msg) return;

        ioInstance
          .to(getConversationRoom(msg.conversation))
          .emit("message:delivered-update", {
            messageId,
            userId,
          });

      } catch (err) {}
    });

    // =========================
    // 🟢 SEEN
    // =========================
    socket.on("conversation:seen", async ({ conversationId }) => {
      try {
        const userId = socket.userId;

        await messageModel.updateMany(
          { conversation: conversationId },
          { $addToSet: { seenBy: userId } }
        );

        await conversationModel.findByIdAndUpdate(conversationId, {
          [`unreadCount.${userId}`]: 0,
        });

        ioInstance
          .to(getConversationRoom(conversationId))
          .emit("conversation:seen-update", {
            conversationId,
            userId,
          });

      } catch (err) {}
    });

    // =========================
    // 🔴 DISCONNECT
    // =========================
    socket.on("disconnect", () => {
      const userSockets = onlineUsers.get(userId);

      if (userSockets) {
        userSockets.delete(socket.id);

        if (userSockets.size === 0) {
          onlineUsers.delete(userId);

          // 🔥 only emit offline if no active sockets left
          emitUserOffline(userId);
        }
      }

      console.log("User disconnected:", userId);
    });
  });

  return ioInstance;
};

export const getSocketServer = () => ioInstance;