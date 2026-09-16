// src/models/conversation.model.js

import mongoose from 'mongoose';

const conversationSchema = new mongoose.Schema(
  {
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
    ],

    // 🔥 request system
    status: {
      type: String,
      enum: ['pending', 'active'],
      default: 'pending',
    },

    initiatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    // 🔥 last message preview (for chat list)
    lastMessage: {
      type: String,
      default: '',
    },

    lastMessageSender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },

    lastMessageAt: {
      type: Date,
      default: Date.now,
    },

    // 🔥 unread count per user
    unreadCount: {
      type: Map,
      of: Number,
      default: {},
    },
  },
  { timestamps: true }
);



conversationSchema.index({ 'participants.0': 1, 'participants.1': 1 }, { unique: true, sparse: true });

// Ensure participants are sorted deterministically so the compound index works
conversationSchema.pre('save', function () {
  if (Array.isArray(this.participants) && this.participants.length >= 2) {
    try {
      // convert to strings (ObjectId -> hex) then sort and let mongoose cast back
      this.participants = this.participants.map((p) => String(p)).sort();
    } catch (err) {
      // ignore and continue
    }
  }
  
});

// 🔥 fast sorting for chat list
conversationSchema.index({ lastMessageAt: -1 });

const conversationModel = mongoose.model('Conversation', conversationSchema);

export default conversationModel;