import express from 'express';
import {
  getMessages,
  sendMessage,
  markAsSeen,
} from '../controllers/message.controller.js';

import { authMiddleware } from '../middleware/auth.middleware.js';

const router = express.Router();


// 🔥 get messages for a conversation
router.get('/:conversationId', authMiddleware, getMessages);

// 🔥 send message (API fallback)
router.post('/', authMiddleware, sendMessage);

// 🔥 mark messages as seen
router.post('/seen', authMiddleware, markAsSeen);

export default router;