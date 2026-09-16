import messageModel from '../models/message.model.js';
import conversationModel from '../models/conversation.model.js';


// 🔥 Get Messages (chat history)
export const getMessages = async (req, res) => {
  try {
    const userId = req.user.id;
    const { conversationId } = req.params;

    const convo = await conversationModel.findById(conversationId);

    if (!convo) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    // 🔥 security: user must be part of conversation
    const isParticipant = convo.participants.some(
      (p) => p?.toString?.() === userId?.toString?.()
    );

    if (!isParticipant) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const messages = await messageModel
      .find({
        conversation: conversationId,
      })
      .sort({ createdAt: 1 })
      .populate([
        { path: 'sender', select: 'username profilePic' },
        {
          path: 'sharedPost',
          select: 'image caption author',
          populate: { path: 'author', select: 'username profilePic' },
        },
      ]);

    res.json(messages);
  } catch (error) {
    res.status(500).json({
      message: 'Failed to fetch messages',
    });
  }
};



// 🔥 Send Message (API fallback)
export const sendMessage = async (req, res) => {
  try {
    const userId = req.user.id;
    const { conversationId, text } = req.body;

    if (!text) {
      return res.status(400).json({ message: 'Message text required' });
    }

    const convo = await conversationModel.findById(conversationId);

    if (!convo) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    // 🔥 pending rule
    if (convo.status === 'pending') {
      if (userId !== convo.initiatedBy.toString()) {
        return res.status(403).json({
          message: 'Wait for user to accept request',
        });
      }
    }

    const message = await messageModel.create({
      conversation: conversationId,
      sender: userId,
      text,
      deliveredTo: [userId],
      seenBy: [userId],
    });

    // 🔥 update conversation
    const updatedUnread = new Map(convo.unreadCount);

    convo.participants.forEach((p) => {
      const pid = p.toString();

      if (pid !== userId) {
        updatedUnread.set(pid, (updatedUnread.get(pid) || 0) + 1);
      }
    });

    convo.unreadCount = updatedUnread;
    convo.lastMessage = text;
    convo.lastMessageSender = userId;
    convo.lastMessageAt = new Date();

    await convo.save();

    res.status(201).json(message);
  } catch (error) {
    res.status(500).json({
      message: 'Send message failed',
    });
  }
};



// 🔥 Mark Messages as Seen
export const markAsSeen = async (req, res) => {
  try {
    const userId = req.user.id;
    const { conversationId } = req.body;

    await messageModel.updateMany(
      { conversation: conversationId },
      { $addToSet: { seenBy: userId } }
    );

    const convo = await conversationModel.findById(conversationId);

    if (convo) {
      convo.unreadCount.set(userId, 0);
      await convo.save();
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({
      message: 'Mark seen failed',
    });
  }
};