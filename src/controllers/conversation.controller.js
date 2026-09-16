import conversationModel from '../models/conversation.model.js';
import { isMutualFollow } from '../utils/permission.js';


// 🔥 Create or Get Conversation
export const createOrGetConversation = async (req, res) => {
  try {
    const userId = req.user.id;
    const { targetUserId } = req.body;

    if (!targetUserId) {
      return res.status(400).json({ message: 'targetUserId required' });
    }

    if (userId === targetUserId) {
      return res.status(400).json({ message: 'Cannot message yourself' });
    }

    // 🔥 sort participants to prevent duplicates
    const participants = [userId, targetUserId].sort();

    // check if already exists
    let convo = await conversationModel.findOne({
      participants: { $all: participants, $size: 2 },
    });

    if (convo) return res.json(convo);

    // 🔥 check mutual follow
    const isMutual = await isMutualFollow(userId, targetUserId);

    convo = await conversationModel.create({
      participants,
      status: isMutual ? 'active' : 'pending',
      initiatedBy: userId,
      unreadCount: {
        [userId]: 0,
        [targetUserId]: 0,
      },
    });

    res.status(201).json(convo);
  } catch (error) {
    res.status(500).json({
      message: 'Conversation creation failed',
      error: error.message,
    });
  }
};



// 🔥 Get All Conversations (Inbox + Requests)
export const getMyConversations = async (req, res) => {
  try {
    const userId = req.user.id;

    const conversations = await conversationModel.find({
      participants: userId,
    })
      .sort({ lastMessageAt: -1 })
      .populate('participants', 'username profilePic');

    res.json(conversations);
  } catch (error) {
    res.status(500).json({
      message: 'Failed to fetch conversations',
    });
  }
};



// 🔥 Accept Request
export const acceptConversation = async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const convo = await conversationModel.findById(id);

    if (!convo) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    // only receiver can accept
    if (convo.initiatedBy.toString() === userId) {
      return res.status(403).json({
        message: 'You cannot accept your own request',
      });
    }

    convo.status = 'active';
    await convo.save();

    res.json(convo);
  } catch (error) {
    res.status(500).json({
      message: 'Failed to accept request',
    });
  }
};



// 🔥 Reject / Ignore Request (simple delete)
export const rejectConversation = async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const convo = await conversationModel.findById(id);

    if (!convo) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    // only receiver can reject
    if (convo.initiatedBy.toString() === userId) {
      return res.status(403).json({
        message: 'You cannot reject your own request',
      });
    }

    await conversationModel.findByIdAndDelete(id);

    res.json({ message: 'Request rejected' });
  } catch (error) {
    res.status(500).json({
      message: 'Failed to reject request',
    });
  }
};