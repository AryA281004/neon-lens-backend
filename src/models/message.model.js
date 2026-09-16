import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },

    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    // 🔥 message type (text | shared post)
    type: {
      type: String,
      enum: ['text', 'post'],
      default: 'text',
      required: true,
    },

    // 🔥 when type === 'post'
    sharedPost: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      default: null,
    },

    text: {
      type: String,
      required: true,
      trim: true,
    },

    // 🔵 delivery tracking
    deliveredTo: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],

    // 🔵 seen tracking
    seenBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
  },
  { timestamps: true }
);


// 🔥 optimize queries (chat history)
messageSchema.index({ conversation: 1, createdAt: 1 });

const messageModel = mongoose.model('Message', messageSchema);

export default messageModel;