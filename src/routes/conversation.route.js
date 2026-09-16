import express from 'express';
import {
  createOrGetConversation,
  getMyConversations,
  acceptConversation,
  rejectConversation,
} from '../controllers/conversation.controller.js';

import { authMiddleware } from '../middleware/auth.middleware.js';

const router = express.Router();


// 🔥 create or get conversation
router.post('/', authMiddleware, createOrGetConversation);

// 🔥 get all conversations (inbox + requests)
router.get('/', authMiddleware, getMyConversations);

// 🔥 accept request
router.post('/:id/accept', authMiddleware, acceptConversation);
router.patch('/:id/accept', authMiddleware, acceptConversation);

// 🔥 reject request
router.delete('/:id/reject', authMiddleware, rejectConversation);
router.delete('/:id', authMiddleware, rejectConversation);

export default router;